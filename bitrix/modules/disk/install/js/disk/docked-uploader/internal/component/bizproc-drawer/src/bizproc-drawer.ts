import { Dom, Loc, Runtime, Tag, Text } from 'main.core';
import { Button } from 'ui.buttons';
import { Headline } from 'ui.system.typography';

import {
	type AutoStartParameters,
	type BizProcParameterDescriptor,
	type BizProcTemplate,
	type BizProcValidationError,
} from 'disk.docked-uploader.internal.infrastructure.service.bizproc-service';
import { withLoadTimeout } from 'disk.docked-uploader.internal.lib.load-timeout';
import { lowerBelowWidget, raiseAboveWidget } from 'disk.docked-uploader.internal.lib.z-index';

import './bizproc-drawer.css';

const SLIDER_ID = 'disk-docked-uploader-bizproc-drawer';
const DRAWER_WIDTH = 820;
// Headings through ui.system.typography, the way the widget's other vanilla dialog
// (dismiss-confirm) builds its own: the scale carries the size, the weight and the line
// height, so none of the three is written into the stylesheet by hand.
const DRAWER_TITLE_SIZE = 'lg';
const TEMPLATE_TITLE_SIZE = 'xs';
// Legacy core extension that renders the same field controls as automation
// (bizproc/install/js/bizproc/fieldtype.js). Loaded lazily on the first open.
const FIELD_TYPE_EXTENSION = 'bp_field_type';
// The slider shell. Loaded lazily too, so neither it nor the field renderer weighs on the
// folder-page bundle - the drawer is only ever built when a commit needs parameters.
const SIDEPANEL_EXTENSION = 'ui.sidepanel';
// The controls of one field, by the very selector bp_field_type uses for the same job: the
// name belongs on the control itself, while the `.bizproc-type-control` wrapper may sit on an
// outer div ({@see bizproc/install/js/bizproc/fieldtype.js} `inheritControlLabel`).
const FIELD_CONTROL_SELECTOR = 'input:not([type="hidden"]), select, textarea';

// Error messages are pointed at by id, and a second collection can be built while the first
// is still on screen, so the ids of a drawer carry its own number.
let drawerSequence = 0;

/** Flat collected set keyed by the composite id `bizproc{templateId}_{paramId}` (API-05). */
export type BizProcCollectedParams = Record<string, unknown>;

/**
 * Imperative handle over an open collection drawer. `waitForContinue` resolves the
 * collected flat set when the user continues, or null when the drawer is declined (Back /
 * close / overlay); a fresh promise per call drives the server validate-retry loop.
 */
export type BizProcDrawerHandle = {
	waitForContinue: () => Promise<BizProcCollectedParams | null>;
	showErrors: (errors: BizProcValidationError[]) => void;
	close: () => void;
};

type FieldTypeApi = {
	renderControl: (
		documentType: string,
		property: Record<string, unknown>,
		fieldName: string,
		value: unknown,
		renderMode: string,
	) => HTMLElement;
};

type Field = {
	descriptor: BizProcParameterDescriptor;
	// The BARE `module@entity@type` of the field's template: renderControl splits it on '@'
	// and forwards the same value to the server-side render of the types it has no local
	// renderer for. The signed form of API-05 is not interchangeable here - it carries no
	// '@', so it would parse into a one-element type and cost a non-admin an access refusal.
	documentType: string;
	control: HTMLElement;
	wrapper: HTMLElement;
	error: HTMLElement;
	// Id of that error node, so the control can point at the message with aria-describedby.
	errorId: string;
};

// The slice of the sidepanel slider the drawer uses: closing it, and the overlay it
// registers in the z-index stack of document.body ({@see main/install/js/main/sidepanel}).
type SliderInstance = {
	close: () => void;
	getOverlay: () => HTMLElement | null;
};

type SliderEvent = {
	getSlider: () => SliderInstance | null;
};

type SidePanelInstance = {
	// The manager refuses an open in two ways ({@see main/install/js/main/sidepanel}
	// SliderManager.open / #createSlider): false when it creates no slider at all - a slider
	// with this url is already the top one, or the url is empty - and true while handing back
	// a slider of the same url it already holds, which keeps the options and events of the
	// call that built it, so none of the events of THIS call are registered. Either refusal
	// leaves the drawer with no slider and no events, so it must not go on waiting for a close
	// that can never come.
	open: (id: string, options: Record<string, unknown>) => boolean;
};

type BizProcGlobal = { BX?: { Bizproc?: { FieldType?: FieldTypeApi } } };
type SidePanelGlobal = { BX?: { SidePanel?: { Instance?: SidePanelInstance } } };

// ui.buttons ButtonOptions is Flow-derived with many spuriously-required fields; a plain
// text button needs none of them, so the shape is asserted past that over-strict type
// (same pattern as folder-conflict).
function makeButton(options: { text: string; color: string; testid: string; onclick: () => void }): Button
{
	return new Button({
		text: options.text,
		color: options.color,
		onclick: options.onclick,
		dataset: { testid: options.testid },
	} as unknown as ConstructorParameters<typeof Button>[0]);
}

// The legacy renderer lives on the global BX namespace, not as an ES export, so it is read
// off the window after the extension is loaded (top-window first: the drawer is a slider).
function getFieldTypeApi(): FieldTypeApi | null
{
	const topScope = (window.top ?? window) as unknown as BizProcGlobal;

	return topScope.BX?.Bizproc?.FieldType
		?? (window as unknown as BizProcGlobal).BX?.Bizproc?.FieldType
		?? null;
}

function getSidePanel(): SidePanelInstance | null
{
	const topScope = (window.top ?? window) as unknown as SidePanelGlobal;

	return topScope.BX?.SidePanel?.Instance
		?? (window as unknown as SidePanelGlobal).BX?.SidePanel?.Instance
		?? null;
}

// PascalCase projection FieldType::normalizeProperty expects, rebuilt one-to-one from the
// camelCase API-05 descriptor (Name/Description/Type/Required/Multiple/Default/Options).
function toProperty(descriptor: BizProcParameterDescriptor): Record<string, unknown>
{
	return {
		Name: descriptor.name,
		Description: descriptor.description,
		Type: descriptor.type,
		Required: descriptor.required,
		Multiple: descriptor.multiple,
		Default: descriptor.default,
		Options: descriptor.options,
	};
}

/**
 * Own blocking drawer that collects the required autostart BizProc parameters before the
 * deferred commit (SC-012, macet bizproc.bxml). Field controls are rendered by the same
 * surface automation uses (BX.Bizproc.FieldType) and named by the composite id, so the
 * collected flat set flows unpacked into API-03 / API-01. Validity is the server's verdict
 * (API-03): Continue always submits, and server errors are highlighted in place.
 *
 * The slider shell (ui.sidepanel) is opened by `open()`; the content build, field render
 * and value extraction stay independent of it so they can be exercised without a slider.
 */
export class BizProcDrawer
{
	#descriptors: AutoStartParameters;
	// Values the drawer opens with: empty for a first collection, the set in force for
	// `Change parameters` (AC-078), so the user edits what is applied and not a blank form.
	#values: BizProcCollectedParams;
	#content: HTMLElement;
	#form: HTMLFormElement;
	// Whole-set / transport errors carry no field id, so they light no field; they are
	// shown here, above the fields, instead of leaving the drawer silent (SC-012 fix #3).
	// role="alert" because this slot is the only channel for an error that lights no field: a
	// message that just appears on screen never reaches a screen reader (WCAG 4.1.3).
	#generalError: HTMLElement = Tag.render`
		<div
			class="disk-docked-uploader-bizproc-drawer__general-error"
			data-testid="disk-docked-uploader-drawer-general-error"
			role="alert"
		></div>
	`;

	#fields: Field[] = [];
	#waiter: ((value: BizProcCollectedParams | null) => void) | null = null;
	#declined: boolean = false;
	#fieldTypePromise: Promise<FieldTypeApi | null> | null = null;
	// The slider THIS drawer opened, taken from its own onOpenStart. The id is a constant, so
	// resolving the slider by it would hand one instance the window of another: the manager
	// answers `getSlider(url)` with any open slider of that url, and a second drawer refused
	// by the manager would then close the window of the first while declining itself.
	#slider: SliderInstance | null = null;
	#instanceId: number = ++drawerSequence;

	constructor(descriptors: AutoStartParameters, values: BizProcCollectedParams = {})
	{
		this.#descriptors = descriptors;
		this.#values = values;
		this.#form = Tag.render`<form class="disk-docked-uploader-bizproc-drawer__form"></form>`;
		this.#content = this.#render();
	}

	getContentNode(): HTMLElement
	{
		return this.#content;
	}

	// Opens the slider and kicks off the async field render. Kept thin: everything the
	// tests need (render, collect, submit/decline) works on the content node alone.
	open(): void
	{
		void this.renderFields();
		void this.#openSlider();
	}

	async #openSlider(): Promise<void>
	{
		const sidePanel = await this.#loadSidePanel();
		const opened = sidePanel?.open(SLIDER_ID, {
			width: DRAWER_WIDTH,
			cacheable: false,
			contentCallback: () => this.#content,
			events: {
				// The widget is registered above every slider (AC-069), and this drawer is the
				// one slider it must not cover: its footer sits exactly under the widget, so
				// without the layer Continue and Back are unreachable by mouse. onOpenStart is
				// the first event with the overlay already in the stack - onOpen is fired
				// before the layout of the slider exists at all. It is also where the drawer
				// takes hold of the slider it owns: the event carries the very instance, and
				// it is fired from inside `open()`, so a successful open leaves nothing to race.
				onOpenStart: (event: SliderEvent) => {
					this.#slider = event.getSlider();
					raiseAboveWidget(this.#slider?.getOverlay());
				},
				onClose: () => this.#onSliderClose(),
				// Off screen the drawer gives the layer back, so the widget is the top layer of
				// the page again. Fired while the overlay is still registered: the slider is
				// destroyed after it, and a repeated collection opens a slider of its own.
				onCloseComplete: (event: SliderEvent) => lowerBelowWidget(event.getSlider()?.getOverlay()),
			},
		});

		// A shell that could not be loaded (refused, or never answered within the deadline), an
		// absent ui.sidepanel and both refusals of the manager alike leave nobody to fire onClose,
		// so the collection is reported declined instead of waiting for ever: the gate then puts
		// the queues of this pair in waiting with the button still there (AC-096) rather than
		// letting them stand silently with no error and no way out. The refusal that answers true
		// is told apart by the slider alone: onOpenStart is fired from inside `open()`, so a real
		// open has already handed this instance its window by the time the call returns, while a
		// slider handed back with foreign events registers nothing here.
		if (opened !== true || this.#slider === null)
		{
			this.#onSliderClose();
		}
	}

	// Closes the window of THIS drawer, and only it. An instance that owns none - it never
	// opened one, or the manager refused it one - has nothing to close on the screen and just
	// reports itself declined, leaving the window of whoever owns one alone.
	close(): void
	{
		const slider = this.#slider;
		if (slider !== null)
		{
			slider.close();

			return;
		}

		this.#onSliderClose();
	}

	// A fresh promise per call so the gate can re-await after an invalid verdict; if the
	// drawer was already declined, it resolves null at once (no waiter would ever settle).
	waitForContinue(): Promise<BizProcCollectedParams | null>
	{
		if (this.#declined)
		{
			return Promise.resolve(null);
		}

		return new Promise((resolve) => {
			this.#waiter = resolve;
		});
	}

	// Loads bp_field_type once and renders every field control into its placeholder. A
	// failed load falls back to a plain named input so the set can still be collected.
	async renderFields(): Promise<void>
	{
		const fieldType = await this.#loadFieldType();
		this.#fields.forEach((field) => {
			Dom.clean(field.control);
			Dom.append(this.#renderControl(fieldType, field), field.control);
			this.#nameControls(field);
		});
	}

	// The label of a field is a plain div beside a control the foreign renderer builds, so the
	// two are tied by a name written on the control itself (WCAG 1.3.1, 4.1.2). `aria-label`
	// and not `aria-labelledby`: the clone button of a multiple field carries the name over to
	// the control it adds, and it looks for `aria-label` alone. The visible asterisk of a
	// required field is left out of the name and given as `aria-required` instead - read as a
	// state, it is not a character in the middle of the wording (WCAG 3.3.2).
	#nameControls(field: Field): void
	{
		const { name, required } = field.descriptor;
		if (name === '')
		{
			return;
		}

		field.control.querySelectorAll<HTMLElement>(FIELD_CONTROL_SELECTOR).forEach((control) => {
			Dom.attr(control, 'aria-label', name);
			Dom.attr(control, 'aria-required', required ? 'true' : null);
		});
	}

	// The server verdict on one field, told to a screen reader and not only drawn: the control
	// is marked invalid and points at the message under it (WCAG 3.3.1), so the reason is read
	// out together with the name when the focus lands back on the field.
	#markFieldError(field: Field, invalid: boolean): void
	{
		field.control.querySelectorAll<HTMLElement>(FIELD_CONTROL_SELECTOR).forEach((control) => {
			Dom.attr(control, 'aria-invalid', invalid ? 'true' : null);
			Dom.attr(control, 'aria-describedby', invalid ? field.errorId : null);
		});
	}

	// FormData over the wrapping form, grouped back by composite id. FieldType names a
	// control `{compositeId}` (single) or `{compositeId}[]` (multiple), so both are read.
	collectValues(): BizProcCollectedParams
	{
		const formData = new FormData(this.#form);
		const values: BizProcCollectedParams = {};
		this.#fields.forEach(({ descriptor }) => {
			const collected = [
				...formData.getAll(descriptor.id),
				...formData.getAll(`${descriptor.id}[]`),
			].filter((value): value is string => typeof value === 'string');

			values[descriptor.id] = descriptor.multiple
				? collected.filter((value) => value !== '')
				: (collected[0] ?? '');
		});

		return values;
	}

	// Highlights the server verdict (API-03) in place: matched by composite id, falling
	// back to the raw paramId. Errors that map to no field - a whole-set message or a
	// transport failure of the validate call (empty paramId) - surface in the general slot
	// above the fields instead of being dropped silently (SC-012 fix #3).
	showErrors(errors: BizProcValidationError[]): void
	{
		this.#fields.forEach((field) => {
			Dom.removeClass(field.wrapper, '--error');
			field.error.textContent = '';
			Dom.style(field.error, 'display', 'none');
			this.#markFieldError(field, false);
		});

		const unmatched: BizProcValidationError[] = [];
		const refused = new Set<Field>();
		errors.forEach((error) => {
			const field = this.#fields.find(
				({ descriptor }) => descriptor.id === error.paramId || descriptor.paramId === error.paramId,
			);
			if (field)
			{
				Dom.addClass(field.wrapper, '--error');
				field.error.textContent = error.message;
				Dom.style(field.error, 'display', 'block');
				this.#markFieldError(field, true);
				refused.add(field);
			}
			else
			{
				unmatched.push(error);
			}
		});

		this.#showGeneralError(unmatched);
		// The verdict comes back while the focus still stands on Continue, at the bottom of a
		// form that may be scrolled well past the field at fault. Moving it to the first refused
		// field is what makes the answer reachable without hunting for it (WCAG 3.3.1). The first
		// is taken in the order of the form, not in the order the server listed the errors.
		const first = this.#fields.find((field) => refused.has(field));
		first?.control.querySelector<HTMLElement>(FIELD_CONTROL_SELECTOR)?.focus();
	}

	// Renders the field-less errors above the form, or clears the slot when there are none.
	// A transport failure comes through with no message of its own, so it falls back to a
	// generic "could not validate, try again" line - the drawer stays open for a fresh
	// Continue, and Back still declines it.
	#showGeneralError(errors: BizProcValidationError[]): void
	{
		const fallback = Loc.getMessage('DISK_DOCKED_UPLOADER_BIZPROC_DRAWER_GENERAL_ERROR') ?? '';
		const messages = errors
			.map((error) => (error.message === '' ? fallback : error.message))
			.filter((message) => message !== '');
		if (messages.length === 0)
		{
			this.#generalError.textContent = '';
			Dom.style(this.#generalError, 'display', 'none');

			return;
		}

		// Shown first, then filled: role="alert" speaks for a region that is in the accessibility
		// tree, and a node still `display: none` is not in it.
		Dom.style(this.#generalError, 'display', 'block');
		this.#generalError.textContent = messages.join('\n');
	}

	submit(): void
	{
		this.#settle(this.collectValues());
	}

	// The slider of this drawer is done: it is let go here, so a later close() of the same
	// instance can no longer reach a window - the manager reuses a slider object for a url
	// that is opened again, and that window would already belong to another collection.
	#onSliderClose(): void
	{
		this.#slider = null;
		this.#declined = true;
		this.#settle(null);
	}

	#settle(value: BizProcCollectedParams | null): void
	{
		const waiter = this.#waiter;
		this.#waiter = null;
		waiter?.(value);
	}

	// Under the deadline as well: a load that never answers would leave the fields as empty
	// slots for the rest of the visit, with nothing to type the required values into.
	#loadFieldType(): Promise<FieldTypeApi | null>
	{
		if (this.#fieldTypePromise === null)
		{
			this.#fieldTypePromise = withLoadTimeout(Runtime.loadExtension(FIELD_TYPE_EXTENSION) as Promise<unknown>)
				.then(() => getFieldTypeApi())
				.catch(() => null);
		}

		return this.#fieldTypePromise;
	}

	// Loads the slider shell and reads the manager off the global namespace. A failed load
	// (a network blip, an extension that is not installed) answers null rather than rejecting:
	// `open()` does not await this call, and the caller answers every refusal in one branch.
	// A load that ANSWERS NOTHING is answered the same way: main.core can lose the answer
	// altogether and keep the promise pending for the rest of the visit, so the wait is held
	// under a deadline - without it the collection would never end, the `.finally` of the gate
	// would never run, and every later pick into this pair would join a dead promise.
	#loadSidePanel(): Promise<SidePanelInstance | null>
	{
		return withLoadTimeout(Runtime.loadExtension(SIDEPANEL_EXTENSION) as Promise<unknown>)
			.then(() => getSidePanel())
			.catch(() => null);
	}

	#renderControl(fieldType: FieldTypeApi | null, field: Field): HTMLElement
	{
		const value = this.#valueOf(field.descriptor);
		if (fieldType === null)
		{
			return Tag.render`
				<input
					class="disk-docked-uploader-bizproc-drawer__fallback-input"
					type="text"
					name="${Text.encode(field.descriptor.id)}"
					value="${Text.encode(String(value ?? ''))}"
				/>
			`;
		}

		return fieldType.renderControl(
			field.documentType,
			toProperty(field.descriptor),
			field.descriptor.id,
			value,
			'public',
		);
	}

	// The value a field opens with: what the set in force holds for it, else the template
	// default. An empty string counts as a filled-in value - the user may have cleared it.
	#valueOf(descriptor: BizProcParameterDescriptor): unknown
	{
		return Object.hasOwn(this.#values, descriptor.id) ? this.#values[descriptor.id] : descriptor.default;
	}

	#render(): HTMLElement
	{
		this.#fields = [];
		this.#descriptors.templates.forEach((template) => {
			Dom.append(this.#renderTemplate(template), this.#form);
		});
		Dom.style(this.#generalError, 'display', 'none');

		return Tag.render`
			<div class="disk-docked-uploader-bizproc-drawer" data-testid="disk-docked-uploader-bizproc-drawer">
				<div class="disk-docked-uploader-bizproc-drawer__scroll" data-testid="disk-docked-uploader-drawer-scroll">
					${this.#renderHeader()}
					${this.#renderBreadcrumbs()}
					${this.#generalError}
					<div class="disk-docked-uploader-bizproc-drawer__block-wrap">
						${this.#form}
					</div>
				</div>
				${this.#renderFooter()}
			</div>
		`;
	}

	#renderHeader(): HTMLElement
	{
		const title = Headline.render(Loc.getMessage('DISK_DOCKED_UPLOADER_BIZPROC_DRAWER_TITLE') ?? '', {
			tag: 'div',
			size: DRAWER_TITLE_SIZE,
			className: 'disk-docked-uploader-bizproc-drawer__header-title',
		});
		Dom.attr(title, 'data-testid', 'disk-docked-uploader-drawer-header-title');

		return Tag.render`
			<div class="disk-docked-uploader-bizproc-drawer__header">
				<div class="disk-docked-uploader-bizproc-drawer__header-avatar"></div>
				<div class="disk-docked-uploader-bizproc-drawer__header-text">
					${title}
					<div class="disk-docked-uploader-bizproc-drawer__header-desc">
						${Text.encode(Loc.getMessage('DISK_DOCKED_UPLOADER_BIZPROC_DRAWER_DESC') ?? '')}
					</div>
				</div>
			</div>
		`;
	}

	#renderBreadcrumbs(): HTMLElement
	{
		return Tag.render`
			<div
				class="disk-docked-uploader-bizproc-drawer__breadcrumbs"
				data-testid="disk-docked-uploader-drawer-breadcrumbs"
			>
				${Text.encode(Loc.getMessage('DISK_DOCKED_UPLOADER_BIZPROC_DRAWER_STEP') ?? '')}
			</div>
		`;
	}

	#renderTemplate(template: BizProcTemplate): HTMLElement
	{
		const index = this.#descriptors.templates.indexOf(template);
		const title = Headline.render(template.name, {
			tag: 'div',
			size: TEMPLATE_TITLE_SIZE,
			className: 'disk-docked-uploader-bizproc-drawer__template-title',
		});
		const section = Tag.render`
			<div
				class="disk-docked-uploader-bizproc-drawer__template"
				data-testid="disk-docked-uploader-drawer-template-${index}"
			>
				${title}
			</div>
		`;

		template.parameters.forEach((descriptor) => {
			Dom.append(this.#renderField(descriptor, template.documentType), section);
		});

		return section;
	}

	#renderField(descriptor: BizProcParameterDescriptor, documentType: string): HTMLElement
	{
		const fieldIndex = this.#fields.length;
		const errorId = `disk-docked-uploader-drawer-${this.#instanceId}-field-${fieldIndex}-error`;
		const control = Tag.render`<div class="disk-docked-uploader-bizproc-drawer__control"></div>`;
		const error = Tag.render`<div class="disk-docked-uploader-bizproc-drawer__field-error"></div>`;
		const requiredMark = descriptor.required
			? Tag.render`<span class="disk-docked-uploader-bizproc-drawer__field-required"> *</span>`
			: '';
		const wrapper: HTMLElement = Tag.render`
			<div
				class="disk-docked-uploader-bizproc-drawer__field"
				data-testid="disk-docked-uploader-drawer-const-input-${fieldIndex}"
			>
				<div class="disk-docked-uploader-bizproc-drawer__field-label">
					${Text.encode(descriptor.name)}${requiredMark}
				</div>
				${control}
				${error}
			</div>
		`;
		Dom.attr(error, 'id', errorId);
		Dom.style(error, 'display', 'none');

		this.#fields.push({ descriptor, documentType, control, wrapper, error, errorId });

		return wrapper;
	}

	#renderFooter(): HTMLElement
	{
		const backButton = makeButton({
			text: Loc.getMessage('DISK_DOCKED_UPLOADER_BIZPROC_DRAWER_BACK') ?? '',
			color: Button.Color.LIGHT_BORDER,
			testid: 'disk-docked-uploader-drawer-back-btn',
			onclick: () => this.close(),
		});
		const continueButton = makeButton({
			text: Loc.getMessage('DISK_DOCKED_UPLOADER_BIZPROC_DRAWER_CONTINUE') ?? '',
			color: Button.Color.PRIMARY,
			testid: 'disk-docked-uploader-drawer-continue-btn',
			onclick: () => this.submit(),
		});

		const footer: HTMLElement = Tag.render`
			<div
				class="disk-docked-uploader-bizproc-drawer__footer"
				data-testid="disk-docked-uploader-drawer-footer"
			></div>
		`;
		Dom.append(backButton.render(), footer);
		Dom.append(continueButton.render(), footer);

		return footer;
	}
}

/**
 * Opens the collection drawer and returns the imperative handle the collector uses. The
 * gate drives it: awaits Continue, feeds server errors back through showErrors, and closes
 * it once the set is valid or the user declines. `values` is the set in force, passed by
 * `Change parameters` so the same drawer opens on the current values (AC-078).
 */
export function openBizProcDrawer(
	descriptors: AutoStartParameters,
	values?: BizProcCollectedParams,
): BizProcDrawerHandle
{
	const drawer = new BizProcDrawer(descriptors, values ?? {});
	drawer.open();

	return {
		waitForContinue: () => drawer.waitForContinue(),
		showErrors: (errors) => drawer.showErrors(errors),
		close: () => drawer.close(),
	};
}

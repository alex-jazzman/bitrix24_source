import 'ui.design-tokens';
import 'ui.icon-set.outline';
import 'ui.forms';
import 'ui.system.tooltip';

import './style.css';

import { Tag, Text, Loc, Dom, Event, Runtime, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
// Every name of it is a type: the package is fetched when a control of the dropdown view needs it
// (see loadEntitySelector), and a name imported as a value would put it back among the
// dependencies of the extension.
import {
	type Dialog,
	type DialogOptions,
	type EntityOptions,
	type Item,
	type ItemOptions,
	type TabOptions,
	type TagSelector,
	type TagSelectorOptions,
} from 'ui.entity-selector';
import {
	BaseField,
	FieldRegistry,
	SelectView,
	ValueMode,
	isExpressionValue,
	readSelectView,
	type FieldValueState,
	type Property,
	type RenderedControl,
	type ValueModeValue,
} from 'bizproc.fields';

/** The box holding the control of either view and, under it, the expression row of the core. */
const BOX_CLASS: string = 'bizproc-fields-select';
const LIST_CLASS: string = `${BOX_CLASS}__list`;
const LIST_SELECTOR: string = `.${LIST_CLASS}`;
const OPTION_INPUT_SELECTOR: string = `.${BOX_CLASS}__option`;
const DROPDOWN_CLASS: string = 'bizproc-fields-select-dropdown';
const DROPDOWN_SELECTOR: string = `.${DROPDOWN_CLASS}`;
const DROPDOWN_TRIGGER_SELECTOR: string = `.${DROPDOWN_CLASS}__trigger`;
const DROPDOWN_TEXT_SELECTOR: string = `.${DROPDOWN_CLASS}__text`;

/**
 * The node the core writes the name of the field into (FieldLayout.#renderName). Pointed at and not
 * read: the trigger of the dropdown view names itself through `aria-labelledby`, and the id such a
 * reference needs is not one the core puts there (see #nameDropdownTrigger).
 */
const FIELD_LABEL_SELECTOR: string = '[data-testid="bizproc-field-label"]';

/**
 * Public DOM contract: the control a person operates in the dropdown view carries the name of its
 * field (getFieldName, without `[]`) - the `combobox` toggle of a single field, the add button of the
 * chips widget once it is mounted. The view keeps the key in a hidden input, so the control named by
 * `name` is not the one to mark or focus. Read by `bizproc.a11y` (markInvalidControls) and by the
 * `shared/utils` of `bizprocdesigner.editor.chart`. The list view carries no marker: its radios and
 * checkboxes are found by `name`.
 */
const OPERABLE_ATTRIBUTE: string = 'data-bizproc-field-operable';

/** The dropdown view of a multiple property: the chips of the selection (see #renderChipsControl). */
const CHIPS_CLASS: string = 'bizproc-fields-select-chips';
const CHIPS_VALUES_SELECTOR: string = `.${CHIPS_CLASS}__values`;
const CHIPS_CLEAR_SELECTOR: string = `.${CHIPS_CLASS}__clear`;

/** Marks the caption node as showing the placeholder rather than the option that was picked. */
const PLACEHOLDER_MODIFIER: string = '--placeholder';

/**
 * The one entity of the option dialog. Synthetic: it stands for no family of the portal and has no
 * provider behind it, which is what lets the options be handed over as plain local items
 * (dialog.ts:354). Nothing of it reaches the server - the entity loads and searches nothing
 * (entity.ts:28-29 answer `false` for both by default anyway) and the field passes no recent-items
 * context, so the dialog saves no usages either (dialog.ts:2204).
 */
const OPTION_ENTITY_ID: string = 'bizproc-select-option';

/**
 * The tab the items are put on. An item bound to no tab exists in the dialog and is drawn nowhere
 * (dialog.ts:407-415), and the dropdown of a local list has this one tab.
 */
const OPTION_TAB_ID: string = 'recents';

/** The tab whose empty-result stub the field words for its own options (see #buildDialogOptions). */
const SEARCH_TAB_ID: string = 'search';

/**
 * Under which name the key of an option travels in the custom data of its item. The id of an item
 * is its position instead: `Item` refuses an empty one (item.ts:62-65), and the key of the empty
 * "[Not set]" option is exactly that.
 */
const OPTION_KEY: string = 'key';

/**
 * A single resolved option: `key` is the value stored/returned, `label` is the
 * human-readable caption shown to the user. `group` is the owning group's name,
 * present only when the option comes from a `Settings.Groups` group with a
 * non-empty name (it drives the visual subtitle; untitled groups leave it unset).
 */
type SelectOption = {
	key: string,
	label: string,
	group?: string,
};

/**
 * A raw option entry in the order-preserving form the backend `Select` contract
 * emits: `value` is the stored key, `name` the caption. Mirrors the array shape
 * produced by Select::convertPropertyToView (`[{value, name}]`).
 */
type SelectOptionEntry = {
	value: string,
	name: string,
};

/**
 * One entry of `Settings.Groups`, mirroring the backend `Select` shape
 * `['name' => string, 'items' => [key => label]]`. Items accept the same two
 * forms as `Options` (order-preserving array or legacy flat map).
 */
type SelectGroup = {
	name?: string,
	items?: SelectOptionEntry[] | Record<string, string>,
};

/**
 * The `select` property carries extra fields the framework `Property` type does
 * not declare (they are specific to this field type and owned by the backend
 * `Select` contract). Narrowed locally rather than widened on the shared framework
 * type: `Options` is either the order-preserving array of entries
 * or a legacy flat key->label map, `Settings.ShowEmptyValue` drives the empty
 * option, `Settings.Groups` (when a non-empty array) supersedes `Options` as the
 * option source, `Default` pre-selects an existing key.
 */
type SelectProperty = Property & {
	Options?: SelectOptionEntry[] | Record<string, string>,
	Settings?: { ShowEmptyValue?: unknown, Groups?: SelectGroup[] } & Record<string, unknown>,
	Default?: string | string[] | null,
};

/**
 * An incoming value laid out over the carriers of the field (ALG-01): `selected` are the keys
 * naming an option, `stale` the keys naming none - each drawn as an option of its own, outside
 * the resolved set - and `expression` the one value the companion of the core takes.
 */
type SelectValueSplit = {
	selected: string[],
	stale: string[],
	expression: string,
};

/** The package both controls of the dropdown view are built on, fetched when one of them needs it. */
const ENTITY_SELECTOR_EXTENSION: string = 'ui.entity-selector';

/**
 * How long that fetch is waited for. Bounded because the loader has a wait of its own that ends on
 * nothing but the network: a failure while `navigator.onLine` is false makes it wait for the
 * `online` event and roll the attempt counter back (try-load.ts:16-27), so an offline page leaves
 * the promise pending instead of rejecting it - and a field waiting on that would say nothing about
 * the control it never got.
 */
const ENTITY_SELECTOR_TIMEOUT: number = 20000;

/** What the field takes out of the package, described here because it is imported for types alone. */
type EntitySelectorExports = {
	Dialog: new (options: DialogOptions) => Dialog,
	TagSelector: new (options: TagSelectorOptions) => TagSelector,
};

/**
 * The package of the dropdown view. No cache of the promise here: the loader keeps one of its own -
 * every name it is asked for goes into `extensionsStorage` before the fetch (load-extension.ts:42),
 * which is what deduplicates parallel calls - and a second cache beside it would be a second source
 * of truth about the same load.
 *
 * That storage is a Map nothing ever deletes from, and a batch that failed rejects the promise
 * already in it (process-extensions.ts:97,161). So a press after a load that really failed does
 * call the loader again and is answered by that same rejection: the list stays out of reach until
 * the page is loaded again. A limit of the loader, and not one the field can lift from here.
 */
const loadEntitySelector = async (): Promise<EntitySelectorExports> => {
	let timer: ReturnType<typeof setTimeout> | null = null;

	try
	{
		const loaded = await Promise.race([
			Runtime.loadExtension(ENTITY_SELECTOR_EXTENSION),
			new Promise((resolve, reject) => {
				timer = setTimeout(
					() => reject(new Error(`${ENTITY_SELECTOR_EXTENSION} was not loaded in ${ENTITY_SELECTOR_TIMEOUT} ms`)),
					ENTITY_SELECTOR_TIMEOUT,
				);
			}),
		]) as EntitySelectorExports;

		// A load that resolved says the assets arrived, not that they carry what is asked of them.
		if (!Type.isFunction(loaded?.Dialog) || !Type.isFunction(loaded?.TagSelector))
		{
			throw new TypeError(`${ENTITY_SELECTOR_EXTENSION} is loaded but exports no Dialog or TagSelector`);
		}

		return loaded;
	}
	finally
	{
		if (!Type.isNull(timer))
		{
			clearTimeout(timer);
		}
	}
};

/**
 * Concrete "list" (select) field type, drawn in one of the two views the property asks for
 * (see readSelectView).
 *
 * The list view renders the options as native controls built on ui.forms design-system markup
 * (`ui-ctl ui-ctl-radio|ui-ctl-checkbox`, `ui-ctl-element`, `ui-ctl-label-text`): `single` ->
 * `<input type="radio">`, `multiple` -> `<input type="checkbox">` - ONE control in both modes
 * (not the framework's N-row multiple machinery). The value is the option key(s).
 *
 * That view is a group of controls whatever the `Multiple` property says, so the type declares
 * rendersGroup(): the core then names the group with a `<fieldset>`/`<legend>`, puts its control
 * id on no single option, and leaves its N-row machinery off - here multiplicity is one list of
 * checkboxes. Its declared value node is the box around the card, holding no value of its own;
 * getValue()/applyValue() work over the `:checked` state of the whole group instead, because that
 * is where the value lives - the inputs are resolved from the DOM on every read (see #getInputs).
 *
 * The dropdown view is one trigger instead - a select-only combobox showing the caption of the
 * option that was picked and opening the option dialog of `ui.entity-selector` over itself; the key
 * it stands for travels in a hidden input beside it (see #renderDropdownControl). A multiple
 * property asking for that view gets the chips of the same package instead - one `TagSelector`
 * holding the whole selection, with a hidden input per chip under the name of the field (see
 * #renderChipsControl).
 * One control is no group, so the type declares none in either case and the core names, describes
 * and marks that control itself.
 *
 * Neither control can show an expression, so the field is filled two ways - by the control or by
 * the expression row the core draws below it - and the type declares that pair in both views
 * (see supportsExpressionMode). The companion input of that row is the expression node.
 *
 * The value invariant matches backend `Select` in every view: the outward value is the option
 * key(s) - single -> key or `''` ("not set"), multiple -> array of keys in option
 * order. A key naming no option (one the property stopped offering) is no expression and stays in
 * the value: the list view draws an option of its own for it, the dropdown view keeps it under the
 * field name (see #splitIncomingValue).
 *
 * Option keys and labels are arbitrary user strings (legacy), therefore treated
 * as untrusted: Text.encode/Tag.render everywhere (name/value/label/aria/testid),
 * values only via `.value`/`.textContent`/`.checked`, never innerHTML. The captions handed to the
 * option dialog are data and not markup: the component renders every title of an item itself.
 */
class SelectField extends BaseField
{
	/**
	 * The option dialog of the dropdown view, built on the first open and reused afterwards. Kept
	 * so its selection can be put back on the value of the field before every open, and let go of
	 * on release(): the popup lives in PopupManager and would outlive the trigger it was bound to.
	 */
	#dialog: Dialog | null = null;

	/**
	 * The key the single dropdown stands on, kept beside its hidden input: the core empties that
	 * input when the expression tab is picked and keeps what it held to itself, and the key has to
	 * stay readable there all the same (see #applyDropdownSubmitState).
	 */
	#dropdownKey: string = '';

	/**
	 * The chips widget of the current render - the owner of the selection a multiple dropdown
	 * shows, and the node the hidden inputs under the field name are written from. Let go of on
	 * release() together with the dialog it built, for the same reason as #dialog.
	 */
	#tagSelector: TagSelector | null = null;

	/**
	 * The options the chips of the current render stand for: the resolved ones first, the keys
	 * naming none behind them, exactly as the list view draws the same pair. The place of an option
	 * here is the id of its item and of the chip made from it, so this is what a chip is read back
	 * through - and it has to be the list of the render the chips belong to, not a fresh read of
	 * the property (see #getChipsValue).
	 */
	#chipOptions: SelectOption[] = [];

	/**
	 * The node the chips widget of the current render is to be built into. Kept as the anchor of
	 * that render: the package arrives after the control has been handed over (see #mountChips), and
	 * a field drawn again in the meantime must get no widget from the render that asked for it.
	 */
	#chipsHost: HTMLElement | null = null;

	/**
	 * The selection of the current render while no widget owns it - before the package arrives and
	 * if it never does. Written in option order, the order the widget answers in, so the field
	 * stands on one and the same list whichever of the two is asked (see #getChipsValue).
	 */
	#chipKeys: string[] = [];

	/**
	 * Raised while the type moves the chips itself - a write from a caller, a sweep of the clear
	 * button - so that the per-chip handler stays out of it and the value is written, and announced,
	 * once (see #handleChipsChange).
	 */
	#suppressChipsChange: boolean = false;

	/**
	 * A radio/checkbox list is a group of controls even when the field is not multiple:
	 * naming one option would not name the list. The dropdown view is one control, and a
	 * `<fieldset>` around a single input would announce a group that is not there.
	 */
	rendersGroup(): boolean
	{
		return !this.#showsDropdown();
	}

	/**
	 * Both views hold the whole selection in controls of their own, so the core lays out no rows
	 * for a multiple field. Declared apart from rendersGroup() because the dropdown view answers
	 * no there and would otherwise be spread over N rows the type reads no value from.
	 */
	rendersOwnMultiple(): boolean
	{
		return true;
	}

	/**
	 * Neither view can show an expression inside its own control: a group of radios and checkboxes
	 * holds option keys, and the dropdown shows the caption of the option that was picked. So the
	 * field is filled either by the control or by the companion beside it, and the core puts its
	 * checkbox in front of the companion.
	 *
	 * Answered for every render mode: the permission is not this method's to invent. The core
	 * pairs this declaration with the effective permission to insert anything, and in the live
	 * document an AllowSelection left unsaid reads as "no" there - so a field that may insert
	 * nothing gets neither the checkbox nor the row, exactly as the backend draws it
	 * (Base::renderControlSingle draws the companion strictly under $allowSelection).
	 *
	 * Multiplicity says nothing here either: this type draws its multiple case itself
	 * (rendersOwnMultiple), so the core lays out no rows and the one companion of the field comes
	 * the ordinary way - through renderExpressionControl, never as the shared row it builds beside
	 * rows of its own (see BaseField.hasSharedExpressionRow).
	 */
	supportsExpressionMode(): boolean
	{
		return true;
	}

	/**
	 * A picked mode reaches the type here: the carriers of both grouped views are nodes of the type's
	 * own markup, so taking the one going quiet out of a submit is the type's to do
	 * (see #applySubmitState).
	 */
	protected onValueModeChanged(): void
	{
		this.#applySubmitState();
	}

	/**
	 * The other way the mode is settled - a restored state (setValueState), a render that found a
	 * lone expression (BaseField#adoptRenderedValueMode). Together with onValueModeChanged this
	 * covers every point the core changes the mode at.
	 */
	protected setValueMode(mode: ValueModeValue): void
	{
		super.setValueMode(mode);
		this.#applySubmitState();
	}

	/**
	 * Leaves the submit holding the one carrier the mode names (TPL-13).
	 *
	 * The core empties the value node it was handed, and in both grouped views that node is the box
	 * around the control: emptying its `.value` writes a property no form reads, while the carriers
	 * inside it stay filled - the options `checked`, the chips keyed in their hidden inputs. The
	 * `inert` and the faded class the core puts on the named node cancel no submit either, so a
	 * native submit would take both carriers to the server, where `Base::extractValueMultiple`
	 * appends the expression to the picked keys and `Base::extractValueSingle` reads `{name}_text`
	 * only past an empty value - the pick winning over the expression the user typed.
	 *
	 * The single dropdown is the other way round: its value node is the hidden input itself, and
	 * that one the core does empty. So the key is written back and the input leaves the submit as
	 * an option of the list does (see #applyDropdownSubmitState).
	 *
	 * The mode is read off the field rather than taken as an argument, so that the rows of the card
	 * ask the one question when they are born as well (see #optionsDisabled). Both callers have
	 * stored it by then: the core writes #valueMode ahead of the hook (BaseField.#selectValueMode),
	 * and setValueMode above goes through super first.
	 */
	#applySubmitState(): void
	{
		if (!this.#showsDropdown())
		{
			const disabled = this.#optionsDisabled();

			this.#getInputs().forEach((input) => input.toggleAttribute('disabled', disabled));

			return;
		}

		if (this.isMultiple())
		{
			this.#applyChipsSubmitState();

			return;
		}

		this.#applyDropdownSubmitState();
	}

	/**
	 * Lets go of the option dialog of the previous render: it writes itself into a module-level map
	 * of `ui.entity-selector` and leaves it in destroy() alone (dialog.ts:294), so a redraw without
	 * this would keep one dialog per render alive together with the node it was bound to. The chips
	 * widget builds one of its own, and neither it nor the dialog destroys the other.
	 *
	 * The widget is silenced before its dialog goes: the dialog listens to it, and a chip taken off
	 * announces its end only after its animation (tag-selector.ts:367-369) - a call that would land
	 * on the destroyed dialog once the field is gone.
	 */
	protected release(): void
	{
		this.#dialog?.destroy();
		this.#dialog = null;

		this.#tagSelector?.unsubscribeAll();
		this.#tagSelector?.getDialog()?.destroy();
		this.#tagSelector = null;
		this.#chipOptions = [];
		// Emptied last of the chips state: a mount still on its way reads this to tell whether the
		// render that asked for it is still the one on screen (see #mountChips).
		this.#chipsHost = null;
		this.#chipKeys = [];
	}

	/**
	 * A package that did not arrive leaves the field readable and submittable - the value stays in
	 * the carriers the render wrote - and is reported here: neither view of the dropdown has a place
	 * of its own to show it, and a rejection left unhandled would go by in silence.
	 */
	static #reportSelectorFailure(error: unknown): void
	{
		console.error(`[bizproc.fields.select] ${ENTITY_SELECTOR_EXTENSION} is not available`, error);
	}

	/**
	 * The named node of the chips is a `group`, and ARIA 1.2 allows `aria-required` on the input
	 * family of roles alone - on that one it is dropped by the accessibility tree, so the flag is
	 * left off rather than written where it says nothing (the same answer `user` gives for the
	 * `group` it names). That view owes the user the requirement by other means, and the accessible
	 * name is that means (see #namedNodeAccessibleName).
	 * The trigger of a single dropdown is a `combobox`, which is of that family, so there the flag
	 * of the core carries the requirement as it does on any ordinary control.
	 * The list view is a group of controls and is never asked: there the requirement goes on the
	 * option inputs themselves (see getGroupRequiredNodes).
	 */
	protected namedNodeCarriesRequired(): boolean
	{
		return !(this.#showsDropdown() && this.isMultiple());
	}

	/**
	 * The requirement of the list is carried by every option input: a radio and a checkbox are
	 * valid holders of `aria-required`, the group element around them is not. Read off the
	 * rendered markup rather than collected while rendering, for the same reason as #getInputs.
	 */
	protected getGroupRequiredNodes(root: HTMLElement): HTMLElement[]
	{
		return [...root.querySelectorAll<HTMLInputElement>(OPTION_INPUT_SELECTOR)];
	}

	/**
	 * Overridable option source, always returning a flat ordered array.
	 *
	 * Static synchronous fast-path over the property, mirroring the backend `Select`
	 * render rule: when `Settings.Groups` is a non-empty array, options come ONLY
	 * from the groups - in group order, then item order inside each group - and
	 * plain `Options` is ignored; otherwise `property.Options` is used. Group
	 * entries that are not objects are skipped. An option carries its group name
	 * in `group` only when the group name is non-empty (an untitled group renders
	 * its items without a subtitle).
	 *
	 * Both sources accept the canonical order-preserving array `[{value, name}]`
	 * (the shape the backend emits for mobile via Select::convertPropertyToView,
	 * RENDER_MODE_JN_MOBILE - it keeps the author's option order across the JSON
	 * boundary) and the legacy flat `key => label` map as a fallback (order-safe
	 * for non-numeric keys only, see #normalizeOptions).
	 * This is the single extension point for future backend-loaded options
	 * (`OptionsLoader`, `internalselect`): the method is designed to later return
	 * options resolved asynchronously, but here it is synchronous so the list renders
	 * without a placeholder.
	 */
	resolveOptions(): SelectOption[]
	{
		const property = this.getProperty() as SelectProperty;
		const groups = property.Settings?.Groups;

		if (Type.isArrayFilled<SelectGroup>(groups))
		{
			const result: SelectOption[] = [];

			groups.forEach((group) =>
			{
				if (!Type.isObjectLike(group) || Type.isArray(group))
				{
					return;
				}

				const name = Type.isNil(group.name) ? '' : String(group.name);

				result.push(...SelectField.#normalizeOptions(group.items, name === '' ? undefined : name));
			});

			return result;
		}

		return SelectField.#normalizeOptions(property.Options);
	}

	/**
	 * Normalizes a raw option source into resolved options, tagging each with the
	 * group name when given.
	 *
	 * Order-preserving array form `[{value, name}]`: options render exactly in the
	 * authored order. This is the shape order-sensitive data must use. Entries are
	 * validated defensively - a malformed element (not an object, or without a
	 * `value`) is skipped, and a missing `name` falls back to the value - so a
	 * partial entry never renders the literal string "undefined".
	 *
	 * Legacy flat `key -> label` map: a plain object cannot preserve declaration
	 * order for purely numeric keys - the JS engine iterates integer-like keys in
	 * ascending numeric order - so this path is order-safe only for non-numeric
	 * keys. Order-sensitive data must arrive as the array form above.
	 */
	static #normalizeOptions(
		options: SelectOptionEntry[] | Record<string, string> | null | undefined,
		group?: string,
	): SelectOption[]
	{
		if (!Type.isObjectLike(options))
		{
			return [];
		}

		const makeOption = (key: string, label: string): SelectOption => (
			Type.isUndefined(group) ? { key, label } : { key, label, group }
		);

		if (Type.isArray<SelectOptionEntry>(options))
		{
			return options
				.filter((option) => !Type.isNil(option) && !Type.isNil(option.value))
				.map((option) => makeOption(String(option.value), String(option.name ?? option.value)));
		}

		return Object.entries(options).map(([key, label]) => makeOption(String(key), String(label)));
	}

	/**
	 * Whether the empty "[Not set]" option is shown, following the legacy backend
	 * `Select` rule: shown when `Settings.ShowEmptyValue` is truthy, or when it is
	 * not set at all and the field is not multiple. For multiple without an explicit
	 * truthy value, deselecting everything already means "empty", so no empty option.
	 */
	showEmptyOption(): boolean
	{
		const setting = (this.getProperty() as SelectProperty).Settings?.ShowEmptyValue;

		// Type.isNil matches both `null` and `undefined`: an unset or
		// explicitly-null ShowEmptyValue on a single field still shows the empty option.
		if (Type.isNil(setting))
		{
			return !this.isMultiple();
		}

		// Normalize like the backend CBPHelper::getBool: a legacy feeder may send the
		// flag as `'Y'`/`'1'`/`1` rather than a strict boolean `true`.
		return SelectField.#toBool(setting);
	}

	/**
	 * Mirrors CBPHelper::getBool blacklist semantics: false for the PHP-empty
	 * shapes (null/undefined/false/0/''/'0'/empty array), the string 'false' and
	 * the case-insensitive flag 'N'; anything else is Boolean(value) - so legacy
	 * truthy shapes like `2`, `'yes'` or `'y'` count as true.
	 */
	static #toBool(value: unknown): boolean
	{
		if (
			Type.isNil(value)
			|| value === false
			|| value === 0
			|| value === ''
			|| value === '0'
			|| value === 'false'
			|| (Type.isString(value) && value.toUpperCase() === 'N')
			|| (Type.isArray(value) && value.length === 0)
		)
		{
			return false;
		}

		return Boolean(value);
	}

	/**
	 * Extended: the trigger of a single dropdown is named once the field stands assembled. The name
	 * block of the core is drawn around the control and does not exist while renderControl() runs,
	 * so the reference to it cannot be written where the trigger is built.
	 */
	render(): HTMLElement
	{
		const root = super.render();

		this.#nameDropdownTrigger(root);

		return root;
	}

	/**
	 * Names the trigger by pointing at the node the core wrote the name of the field into, and gives
	 * that node the id such a reference needs - the core writes none.
	 *
	 * Pointed at rather than left to the `<label for>` the core wired: `combobox` is not the role a
	 * button carries natively, and the name a host-language label gives an element whose role was
	 * overridden is not to be relied on. The label node holds the name alone - the asterisk beside it
	 * is aria-hidden - so the caption inside the trigger stays what the role reads as its value.
	 *
	 * A field drawn with its labels off has no such node, and then the name goes onto the trigger
	 * itself. The requirement is no part of it either way: on this role the flag of the core says it
	 * (see namedNodeCarriesRequired).
	 */
	#nameDropdownTrigger(root: HTMLElement): void
	{
		if (!this.#showsDropdown() || this.isMultiple())
		{
			return;
		}

		const trigger = this.#getDropdownTrigger();

		if (Type.isNull(trigger))
		{
			return;
		}

		const label = root.querySelector<HTMLElement>(FIELD_LABEL_SELECTOR);

		if (Type.isNull(label))
		{
			Dom.attr(trigger, 'aria-label', this.accessibleName());

			return;
		}

		const labelId = `${this.getControlId()}-label`;

		Dom.attr(label, 'id', labelId);
		Dom.attr(trigger, 'aria-labelledby', labelId);
	}

	/**
	 * The control of the view the property asks for. The views are alternatives, not layers: a field
	 * is either a list of options or a dropdown, and nothing in the branches below is shared markup.
	 * Multiplicity splits the dropdown in two the way it splits the list into radios and checkboxes:
	 * one value is picked in a trigger, several are held as chips.
	 */
	renderControl(value: string | string[] | null): RenderedControl
	{
		if (!this.#showsDropdown())
		{
			return this.#renderListControl(value);
		}

		return this.isMultiple() ? this.#renderChipsControl(value) : this.#renderDropdownControl(value);
	}

	/**
	 * Builds the option list as one grouped control.
	 *
	 * The empty option (value `''`) is prepended per showEmptyOption(), before any
	 * group subtitle. Selection is derived from `value ?? property.Default`; a
	 * Default that matches no option key simply pre-selects nothing - unlike an
	 * incoming key of the same kind, which is kept (see below).
	 *
	 * Options that carry a group name (see resolveOptions) are preceded by a purely
	 * visual subtitle row (an optgroup analogue): it is not an option, so the flat
	 * sequential testid indexing over the options is unaffected.
	 *
	 * Grouping semantics, the accessible name and the ARIA of the group come from the core:
	 * because the type declares rendersGroup(), the core wraps this control in the naming
	 * `<fieldset>`/`<legend>`, wires `aria-describedby` on that same element and puts
	 * `aria-required` on the option inputs it asks the type for (getGroupRequiredNodes).
	 * The type states what it renders and leaves the announcing to the core.
	 *
	 * A key the property stopped offering is drawn as an option of its own behind the resolved ones,
	 * checked and captioned by the key itself (ALG-01): it is no expression, so the companion is no
	 * place for it, and dropping it would erase the field on a save the user never made.
	 *
	 * The expression row of the core stands below the card - so the `...` button lands in that row
	 * rather than inside an option label.
	 */
	#renderListControl(value: string | string[] | null): RenderedControl
	{
		const readOnly = this.isReadOnly();
		const fieldName = this.getFieldName();
		const options = this.#optionsWithEmpty();
		const incoming = this.#splitIncomingValue(value);
		const expression = this.renderExpressionControl({ value: incoming.expression, writeOver: true });
		const split = Type.isNull(expression) ? SelectField.#withoutCompanion(incoming) : incoming;
		const selected = new Set(split.selected);

		const list: HTMLElement = Tag.render`
			<div
				class="${LIST_CLASS}"
				data-testid="${Text.encode(`bizproc-field-list-${fieldName}`)}"
			></div>
		`;

		let currentGroup: string | undefined;

		options.forEach((option, index) =>
		{
			// Visual group subtitle (optgroup analogue): purely presentational, never
			// an option. The group name is an untrusted user string - Text.encode only.
			if (!Type.isUndefined(option.group) && option.group !== currentGroup)
			{
				const groupTitle: HTMLElement = Tag.render`
					<div class="bizproc-fields-select__group-title">${Text.encode(option.group)}</div>
				`;

				Dom.append(groupTitle, list);
			}

			currentGroup = option.group;

			Dom.append(this.#renderOptionRow(option, index, selected.has(option.key)), list);
		});

		split.stale.forEach((key, index) => {
			Dom.append(this.#renderOptionRow({ key, label: key }, options.length + index, true), list);
		});

		// One listener on the list for every row, those appended later included (see #applyListValue).
		// Both gestures bubble from the row to the list before they reach the tooltip manager on the
		// document, so the mark is in place by the time the manager looks for it.
		Event.bind(list, 'pointerover', this.#markTruncatedOption);
		Event.bind(list, 'focusin', this.#markTruncatedOption);

		if (!this.isMultiple())
		{
			// Single mode only: picking an option replaces the value whole, so a key standing
			// outside the resolved set is superseded by it and its row goes. Multiple mode is
			// additive - a toggle replaces nothing - so there the row stays until it is unchecked.
			// The listener sits on the list rather than on each input, so rows appended later
			// (see #applyListValue) are heard by the same one.
			Event.bind(list, 'change', this.#dropStaleOptions);
		}

		// No option and no stale key to draw: show a muted placeholder instead of a blank list.
		// getValue() still returns ''/[] correctly since the list holds no input.
		if (options.length === 0 && split.stale.length === 0)
		{
			const emptyNode: HTMLElement = Tag.render`
				<div
					class="bizproc-fields-select__empty"
					data-testid="${Text.encode(`bizproc-field-empty-${fieldName}`)}"
				>
					${Text.encode(Loc.getMessage('BIZPROC_FIELDS_SELECT_EMPTY') ?? '')}
				</div>
			`;

			Dom.append(emptyNode, list);
		}

		const box: HTMLElement = Tag.render`
			<div class="${BOX_CLASS}${readOnly ? ` ${BOX_CLASS}--readonly` : ''}">
				${list}
			</div>
		`;

		if (!Type.isNull(expression))
		{
			Dom.append(expression.node, box);
		}

		// The box is the value node and the card inside it the named one: the value of this control
		// is the `:checked` state of a whole group and no node's `.value`, so the node the core
		// empties while the companion carries the field has to be one holding nothing to lose - and
		// the node it dims and takes out of reach has to be the card, not one option of it.
		// Emptying the box cancels no submit, so the options leave it themselves (#applySubmitState).
		return {
			root: box,
			valueNode: box,
			namedNode: list,
			expressionNode: expression?.input,
		};
	}

	/**
	 * One option of the card: the control carrying the key and the caption beside it. Used for the
	 * resolved options and for the keys standing outside them alike - a stale key differs only in
	 * being captioned by itself.
	 *
	 * The key and the caption are untrusted user strings, so both go through Text.encode.
	 */
	#renderOptionRow(option: SelectOption, index: number, checked: boolean): HTMLElement
	{
		const multiple = this.isMultiple();

		const input: HTMLInputElement = Tag.render`
			<input
				type="${multiple ? 'checkbox' : 'radio'}"
				class="ui-ctl-element bizproc-fields-select__option"
				name="${Text.encode(this.getControlName())}"
				value="${Text.encode(option.key)}"
				data-testid="${Text.encode(`bizproc-field-control-${this.getFieldName()}-${index}`)}"
			/>
		`;

		if (checked)
		{
			// The selection goes into the attribute, not into the `.checked` property: a node
			// copied by cloneNode carries its attributes over, not its properties. `disabled`
			// below needs no such treatment - that property does reflect to its attribute.
			Dom.attr(input, 'checked', 'checked');
		}

		if (this.#optionsDisabled())
		{
			input.disabled = true;
		}

		return Tag.render`
			<label class="ui-ctl ${multiple ? 'ui-ctl-checkbox' : 'ui-ctl-radio'}">
				${input}
				<div class="ui-ctl-label-text">${Text.encode(option.label)}</div>
			</label>
		`;
	}

	/**
	 * A caption cut by the ellipsis of its row gets the whole of itself as a tooltip of ui.system.tooltip;
	 * one that fits gets none. Read at the gesture rather than at render: the width of the row is known
	 * only once the field is in the document, and it changes with the width of the form.
	 * The mark goes on the input as well: the manager opens a tooltip for the focus only on an element
	 * that matches :focus-visible, and that is the input, never the label around it.
	 */
	#markTruncatedOption = (event: UIEvent): void => {
		const row = (event.target as HTMLElement).closest?.<HTMLElement>('.ui-ctl');
		const caption = row?.querySelector<HTMLElement>('.ui-ctl-label-text');

		if (Type.isNil(row) || Type.isNil(caption))
		{
			return;
		}

		const tooltip = caption.scrollWidth > caption.clientWidth ? caption.textContent : null;
		[row, row.querySelector('input')].forEach((node) => {
			if (node)
			{
				Dom.attr(node, 'data-ui-tooltip', tooltip);
			}
		});
	};

	/**
	 * Single mode only: a pick replaces the value whole, so a key standing outside the resolved
	 * options is superseded by it and the row drawn for it goes. Only an unchecked one - the row
	 * the user has just picked is the value now, and the radios of one card are mutually exclusive,
	 * so a real pick leaves the stale one unchecked by itself.
	 */
	#dropStaleOptions = (): void => {
		const known = new Set(this.#optionsWithEmpty().map((option) => option.key));

		this.#getInputs()
			.filter((input) => !input.checked && !known.has(input.value))
			.forEach((input) => Dom.remove(input.closest('label') ?? input));
	};

	/**
	 * Overridden: the value is the state of the control and not any node's `.value` - the
	 * `:checked` options of the card, or the hidden input the dropdown keeps its key in. A key
	 * standing outside the resolved options is a checked option like any other, so nothing has to
	 * be folded back in here for a save to keep it.
	 *
	 * Nothing at all while the companion carries the field: exactly one of the two is filled at a
	 * time (TPL-13), and this control still shows where it stands without holding a value while it
	 * does - the very rule the core states for a carrier its mode sent quiet. Without it the
	 * options left checked behind the expression would travel to the server beside it, and for a
	 * multiple field Base::extractValueMultiple appends the companion to them whenever it looks
	 * like an expression.
	 *
	 * The empty "[Not set]" option is a checked control standing for no value, and `''` is exactly
	 * what it answers with - the not-set value a fresh single field pre-selects.
	 */
	getValue(): string | string[]
	{
		if (!this.#controlCarriesValue())
		{
			return this.isMultiple() ? [] : '';
		}

		if (this.#showsDropdown())
		{
			return this.isMultiple() ? this.#getChipsValue() : this.#getDropdownValue();
		}

		const checked = this.#getInputs().filter((input) => input.checked).map((input) => input.value);

		return this.isMultiple() ? checked : (checked[0] ?? '');
	}

	/**
	 * Overridden: a write is laid out by the rule a render lays a value out by (ALG-01) and not by
	 * the list rule of the core, so the two entry points of the field never disagree about one
	 * list. The core keeps the values of a mixed list and drops the expression standing beside
	 * them, and it hands applyValue() what is left over: a write of `['a', '{=Document:FIELD}']`
	 * would reach the carriers already short of the expression a render of the same list keeps as
	 * an option of its own.
	 *
	 * Handed over as a state, which is where that translation already lives (see setValueState):
	 * the value travels whole, so the type splits the list once - here as everywhere else - and
	 * the mode is settled by that same split. The mode named here is the one a write of a value
	 * settles on; a value that IS an expression takes the field to the other one on the way
	 * through.
	 */
	setValue(value: string | string[]): void
	{
		this.setValueState({ value, expression: '', mode: ValueMode.Value });
	}

	/**
	 * Overridden: the value is the state of the control, so super.applyValue() - which writes into
	 * the value node's `.value` - is deliberately not called.
	 *
	 * The write is laid out by the same rule a render lays a value out by (ALG-01), so the two
	 * entry points never disagree about one string. The expression part is the core's to place: it
	 * owns the companion and moves the value between the carriers itself. A render that drew no
	 * companion leaves no expression part to place (see #withoutCompanion).
	 */
	protected applyValue(value: string | string[]): void
	{
		const incoming = this.#splitIncomingValue(value);
		const split = this.getExpressionNodes().length > 0 ? incoming : SelectField.#withoutCompanion(incoming);

		if (!this.#showsDropdown())
		{
			this.#applyListValue(split);

			return;
		}

		if (this.isMultiple())
		{
			this.#applyChipsValue(split);

			return;
		}

		this.#applyDropdownValue(split);
	}

	/**
	 * Extended: the expression travels in the carrier the field about to be drawn has for it, and
	 * the two carriers are told apart here because only the type knows how it holds its own value.
	 *
	 * A lone expression held by the value carrier travels as the expression of the state. The core
	 * restores the companion from `state.expression` alone, so the render would lay such an
	 * expression into the companion (ALG-01) and the restore after it would empty it there.
	 *
	 * The other way round for a field that stopped offering the pair (see offersExpressionMode): the
	 * companion goes away with the next render, and the core drops the expression of the state
	 * rather than put it where nothing holds it. So the expression the field stands filled by is
	 * folded into the value carrier here, as an option of its own - the very place a render of such
	 * a field folds one into (see #withoutCompanion). The value it joins is empty by construction in
	 * that mode (see getValue), so the expression is the whole of what the field carries over. Text
	 * that is no expression stays behind with the companion: it stands in for no value (ERR-01), and
	 * folded in it would be saved as a key of its own. The mode is left to the core, which takes
	 * none for a field offering no pair.
	 */
	setValueState(state: FieldValueState): void
	{
		// What carriesExpression() says of a field standing now, asked of the snapshot instead: the
		// second restore of a rebuild is handed the same snapshot, by when the field itself has
		// already been moved off the companion.
		const filledByCompanion = state.mode === ValueMode.Expression && isExpressionValue(state.expression);

		if (filledByCompanion && !this.offersExpressionMode())
		{
			const value = this.isMultiple() ? [state.expression] : state.expression;

			super.setValueState({ ...state, value, expression: '' });

			return;
		}

		const { expression } = this.#splitIncomingValue(state.value);

		super.setValueState(expression === '' ? state : { ...state, expression, mode: ValueMode.Expression });
	}

	/**
	 * Checks the options the value names and clears the rest. A key naming none of the rendered
	 * options gets a row of its own appended to the card: a write is data like a render, and
	 * without a control to stand in the key would be lost until the next render put it back.
	 * A write replaces the value of a single field whole, as a pick does, so the row of the key it
	 * superseded goes the same way.
	 */
	#applyListValue(split: SelectValueSplit): void
	{
		const wanted = new Set([...split.selected, ...split.stale]);
		const inputs = this.#getInputs();

		for (const input of inputs)
		{
			input.checked = wanted.has(input.value);
		}

		const list = this.#getList();

		if (Type.isNull(list))
		{
			return;
		}

		const rendered = new Set(inputs.map((input) => input.value));

		split.stale
			.filter((key) => !rendered.has(key))
			.forEach((key, index) => {
				Dom.append(this.#renderOptionRow({ key, label: key }, inputs.length + index, true), list);
			});

		if (!this.isMultiple())
		{
			this.#dropStaleOptions();
		}
	}

	/**
	 * The card of options of the current render, `null` where the field draws none (the dropdown
	 * view, a field released before anything was rendered).
	 *
	 * Reached through the node the core tracks rather than captured while rendering: the value node
	 * of this control is the box around the card, and a captured card would be the one of the
	 * previous render as soon as the field is drawn again.
	 */
	#getList(): HTMLElement | null
	{
		const [valueNode] = this.getValueNodes();

		return Type.isUndefined(valueNode) ? null : valueNode.querySelector<HTMLElement>(LIST_SELECTOR);
	}

	/**
	 * The live option controls of the card, in render order - the resolved options first, the keys
	 * standing outside them behind. An empty result means "nothing to read the value from" (no
	 * option and no stale key at all), which is exactly what getValue() falls back on.
	 */
	#getInputs(): HTMLInputElement[]
	{
		const list = this.#getList();

		return Type.isNull(list) ? [] : [...list.querySelectorAll<HTMLInputElement>(OPTION_INPUT_SELECTOR)];
	}

	/**
	 * Whether the control of the field is the carrier of its value now, as opposed to the companion
	 * beside it. A field offering no expression mode at all stands in the value mode and always
	 * answers yes.
	 */
	#controlCarriesValue(): boolean
	{
		return this.getValueMode() === ValueMode.Value;
	}

	/**
	 * Whether the option controls of the card stand `disabled`: a read-only field takes no pick, and
	 * behind an expression the card is the carrier the mode sent quiet, which no submit may take
	 * (see #applySubmitState). Asked wherever a row is born, so a row appended later
	 * (see #applyListValue) comes up in the state the field stands in.
	 */
	#optionsDisabled(): boolean
	{
		return this.isReadOnly() || !this.#controlCarriesValue();
	}

	/**
	 * ALG-01: lays an incoming value out over the carriers of the field.
	 *
	 * `selected` are the keys naming an option and come checked. `stale` are the keys naming none
	 * and being no expression either - a key the property stopped offering - and each gets an
	 * option of its own, captioned by the key: the companion is no place for them, because they
	 * would be marked as no expression (ERR-01) and lost on the next save.
	 *
	 * `expression` is what the companion takes, and it takes it only where the expression IS the
	 * whole value of the field. Exactly one carrier is filled at a time (TPL-13): a companion left
	 * standing beside a value is emptied into the stash by the core the moment the field is
	 * restored around a rebuild, and for a multiple field the server would meanwhile have appended
	 * it to the values it stands beside (Base::extractValueMultiple). So an expression arriving
	 * together with anything else lives in the value carrier as an option of its own - the same
	 * place the second of two expressions goes, the companion being one input per field, and the
	 * same value the field hands back today.
	 *
	 * A `null` value is a field being drawn for the first time, and then the property preselects:
	 * a Default is no value of the field, so one naming no option is dropped rather than turned
	 * into a stale key.
	 *
	 * The empty string is the "not set" sentinel and never an expression: it matches the empty
	 * option where that one is drawn and enters no carrier where it is not.
	 */
	#splitIncomingValue(value: string | string[] | null): SelectValueSplit
	{
		const known = new Set(this.#optionsWithEmpty().map((option) => option.key));

		if (Type.isNull(value))
		{
			return { selected: this.#preselectedKeys(known), stale: [], expression: '' };
		}

		const selected: string[] = [];
		const stale: string[] = [];
		const expressions: string[] = [];

		this.#normalizeToKeys(value).forEach((key) => {
			if (known.has(key))
			{
				selected.push(key);
			}
			else if (isExpressionValue(key))
			{
				expressions.push(key);
			}
			else if (key !== '')
			{
				stale.push(key);
			}
		});

		const carriedAlone = selected.length === 0 && stale.length === 0 && expressions.length === 1;

		return {
			selected,
			stale: carriedAlone ? stale : [...stale, ...expressions],
			expression: carriedAlone ? expressions[0]! : '',
		};
	}

	/**
	 * The layout of a field that draws no companion - one offering no expression mode. The value
	 * carrier is the only one there, so a lone expression goes into it as an option of its own, the
	 * way a second one does; left for the companion, it would reach no carrier and be lost on a save.
	 */
	static #withoutCompanion(split: SelectValueSplit): SelectValueSplit
	{
		if (split.expression === '')
		{
			return split;
		}

		return { ...split, stale: [...split.stale, split.expression], expression: '' };
	}

	/** What the property preselects: its Default, minus whatever names no option. */
	#preselectedKeys(known: Set<string>): string[]
	{
		const property = this.getProperty() as SelectProperty;

		return this.#normalizeToKeys(property.Default ?? null).filter((key) => known.has(key));
	}

	/**
	 * Normalizes a raw value into the keys it names, in the order it names them.
	 * Multiple -> an array (or a single scalar) of keys; single -> the one key
	 * (first element of an array), where `''` means the empty option - which is why a single field
	 * with nothing preselected still names that option, and stands on it where it is drawn.
	 */
	#normalizeToKeys(value: string | string[] | null): string[]
	{
		if (this.isMultiple())
		{
			const list = Type.isArray<string>(value)
				? value
				: (Type.isStringFilled(value) ? [value] : []);

			return list.map((item) => String(item));
		}

		const single = Type.isArray<string>(value) ? (value[0] ?? '') : (value ?? '');

		return [String(single)];
	}

	/**
	 * Whether the field is drawn in the dropdown view. Multiplicity says nothing here: it chooses
	 * which control the view is drawn with (see renderControl), the chips of a multiple field
	 * carrying the whole selection the way the group of the list view does. The dropdown is the
	 * default; only a property asking for `'checkbox'` is drawn as the list.
	 */
	#showsDropdown(): boolean
	{
		return readSelectView(this.getProperty()) === SelectView.Dropdown;
	}

	/** The options as they are drawn: the empty "[Not set]" one first, per showEmptyOption(). */
	#optionsWithEmpty(): SelectOption[]
	{
		const options = this.resolveOptions();

		// A new array and not an unshift into the one resolveOptions() handed over: that method is
		// the extension point for backend-loaded options and may later answer from a cache or a
		// preloaded list, which an unshift would grow by one empty option per call.
		return this.showEmptyOption()
			? [{ key: '', label: SelectField.#emptyOptionLabel() }, ...options]
			: options;
	}

	/** The caption of the empty option - the one standing for no value, drawn per showEmptyOption(). */
	static #emptyOptionLabel(): string
	{
		return Loc.getMessage('BIZPROC_FIELDS_SELECT_NOT_SET') ?? '';
	}

	/**
	 * The dropdown view (DDN-01): a trigger button showing the caption of the chosen option and
	 * opening the option dialog over itself, and a hidden input carrying what the field submits.
	 *
	 * The trigger is a select-only combobox (WAI-ARIA APG): a role that has a value, so the caption
	 * it shows is announced as the option the field stands on. A `button` has no value, and there
	 * the caption reached a screen reader through nothing at all (WCAG 4.1.2). The role is written
	 * over a native `<button>` and not over a box: the keyboard, the focus ring and the click of a
	 * button are exactly what the trigger needs, and the element stays labelable and disableable.
	 *
	 * The trigger is the named node, so the core gives it the id of the control, describes it and
	 * marks it required; the name itself is pointed at once the field is assembled (see
	 * #nameDropdownTrigger). The value node is the hidden input instead: the trigger shows a caption
	 * and holds no value, and the node the mode empties behind an expression has to be the one the
	 * key lives in.
	 *
	 * Nothing is typed here: an expression belongs to the companion of the expression row below
	 * (see supportsExpressionMode) - so the `...` button lands in that row.
	 *
	 * The popup, its keyboard and its search come from `ui.entity-selector`; the trigger only says
	 * that it opens one, whether it is open and - while one stands - which layer that is
	 * (`aria-haspopup`/`aria-expanded`/`aria-controls`, see #toggleDialog).
	 */
	#renderDropdownControl(value: string | string[] | null): RenderedControl
	{
		const readOnly = this.isReadOnly();
		const fieldName = this.getFieldName();
		const options = this.#optionsWithEmpty();
		const incoming = this.#splitIncomingValue(value);
		const expression = this.renderExpressionControl({ value: incoming.expression, writeOver: true });
		const split = Type.isNull(expression) ? SelectField.#withoutCompanion(incoming) : incoming;

		// A key naming no option is data like any other and goes under the field name as it came:
		// emptied here it would disappear on a save the user never made. A lone expression is the
		// other case - it travels in the companion of the core wherever the field draws one.
		const stored = split.selected[0] ?? split.stale[0] ?? '';

		this.#dropdownKey = stored;

		const trigger: HTMLButtonElement = Tag.render`
			<button
				type="button"
				class="${DROPDOWN_CLASS}__trigger"
				role="combobox"
				aria-haspopup="dialog"
				aria-expanded="false"
				data-testid="${Text.encode(`bizproc-field-dropdown-toggle-${fieldName}`)}"
			>
				<span
					class="${DROPDOWN_CLASS}__text"
					data-testid="${Text.encode(`bizproc-field-dropdown-caption-${fieldName}`)}"
				></span>
				<div class="ui-icon-set --chevron-down-m" aria-hidden="true"></div>
			</button>
		`;

		const hidden: HTMLInputElement = Tag.render`
			<input
				type="hidden"
				class="${DROPDOWN_CLASS}__value"
				name="${Text.encode(this.getControlName())}"
				value="${Text.encode(stored)}"
				data-testid="${Text.encode(`bizproc-field-control-${fieldName}`)}"
			/>
		`;

		// Asked at birth as a row of the list asks it: a field drawn again keeps the mode it stands
		// in, and nothing past this render writes the state of the submit again (see #applySubmitState).
		hidden.disabled = !this.#controlCarriesValue();

		const dropdown: HTMLElement = Tag.render`
			<div
				class="${DROPDOWN_CLASS}"
				data-testid="${Text.encode(`bizproc-field-dropdown-${fieldName}`)}"
			>
				${trigger}
				${hidden}
			</div>
		`;

		Dom.attr(trigger, OPERABLE_ATTRIBUTE, fieldName);
		SelectField.#showCaption(trigger, SelectField.#visibleText(options, stored), this.getPlaceholder());

		if (readOnly)
		{
			// A read-only field opens nothing, and a disabled button says so and leaves the tab
			// order while staying readable - the same lock the options of the list view take.
			trigger.disabled = true;
		}
		else
		{
			Event.bind(trigger, 'click', () => {
				this.#toggleDialog(trigger).catch(SelectField.#reportSelectorFailure);
			});
		}

		// The box is the root and not the dropdown itself: a single field keeps its name block above
		// the control, so the core places no expression row for it - the row has to stand inside the
		// node the type hands back, and it belongs below the control rather than beside it.
		const box: HTMLElement = Tag.render`<div class="${BOX_CLASS}">${dropdown}</div>`;

		if (!Type.isNull(expression))
		{
			Dom.append(expression.node, box);
		}

		return {
			root: box,
			valueNode: hidden,
			namedNode: trigger,
			expressionNode: expression?.input,
		};
	}

	/**
	 * What the trigger reads: the caption of the option the field stands on, or the placeholder
	 * where it stands on none. Written as text and not as markup - an option caption is an
	 * arbitrary user string.
	 *
	 * The caption also goes into a `title` of its own: one line ending in an ellipsis is all the room
	 * the trigger gives it, and a caption cut short is otherwise readable nowhere. It is put on the
	 * caption node and not on the trigger - the trigger is the combobox, and there a `title` would
	 * become the accessible description of a field that was given none, announcing the option twice.
	 */
	static #showCaption(trigger: HTMLElement, caption: string, placeholder: string): void
	{
		const text = trigger.querySelector<HTMLElement>(DROPDOWN_TEXT_SELECTOR);

		if (Type.isNull(text))
		{
			return;
		}

		text.textContent = caption === '' ? placeholder : caption;
		// The placeholder stands for no option and is worded to fit: nothing to read back there.
		Dom.attr(text, 'title', caption === '' ? null : caption);

		if (caption === '')
		{
			Dom.addClass(text, PLACEHOLDER_MODIFIER);

			return;
		}

		Dom.removeClass(text, PLACEHOLDER_MODIFIER);
	}

	/**
	 * Opens the option dialog over the trigger, or closes the one already open. The mouse and the
	 * keyboard arrive here alike: the trigger is a native button, so Enter and Space reach it as a
	 * click of their own.
	 *
	 * The first open waits for the package of the list (see #getDialog); a close never does - the
	 * dialog to close is one that was built already.
	 */
	async #toggleDialog(trigger: HTMLElement): Promise<void>
	{
		const open = this.#dialog;

		if (!Type.isNull(open) && open.isOpen())
		{
			open.hide();
			SelectField.#announceDialogClosed(trigger);

			return;
		}

		const dialog = await this.#getDialog(trigger);

		if (Type.isNull(dialog))
		{
			return;
		}

		// The dialog outlives one open and the value may have moved since the last one - written by
		// a consumer, or taken away by the tab of the expression - so what it shows as chosen is put
		// back on the value of the field every time.
		this.#syncDialogSelection(dialog);
		dialog.show();

		// Written here and not only from the events of the dialog: `onShow` is announced once the
		// popup has finished animating, and until then the trigger would say it opened nothing.
		Dom.attr(trigger, 'aria-expanded', 'true');

		// The layer the combobox controls is the popup of the dialog, built with the first open and
		// carrying the id `main.popup` gave it (popup.ts:397-407). Written while it stands and taken
		// away with it: the dialog builds the popup lazily and destroys it with itself, and a
		// reference left behind would name a node that is no longer there.
		Dom.attr(trigger, 'aria-controls', dialog.getPopup().getId());
	}

	/** The trigger over a closed list: it opens one, and controls none while none stands. */
	static #announceDialogClosed(trigger: HTMLElement): void
	{
		Dom.attr(trigger, 'aria-expanded', 'false');
		Dom.attr(trigger, 'aria-controls', null);
	}

	/**
	 * The option dialog of this render, built on the first open. Built then and not while rendering:
	 * a form draws many fields and only the one whose trigger was clicked needs a popup at all - and
	 * the package it is built on is fetched on that same press.
	 *
	 * Nothing is built for a press whose trigger is no longer the one of the field: the package takes
	 * a moment to arrive, and a render can happen inside it. A second press while it was on its way
	 * takes the dialog the first one built, for the same reason a second open takes it.
	 */
	async #getDialog(trigger: HTMLElement): Promise<Dialog | null>
	{
		const dialog = this.#dialog;

		if (!Type.isNull(dialog))
		{
			return dialog;
		}

		const { Dialog: DialogClass } = await loadEntitySelector();

		if (trigger !== this.#getDropdownTrigger())
		{
			return null;
		}

		const raced = this.#dialog;

		if (!Type.isNull(raced))
		{
			return raced;
		}

		const built = new DialogClass(this.#buildDialogOptions(trigger));

		this.#dialog = built;

		return built;
	}

	/**
	 * TPL-01, the configuration of the dropdown: the synthetic entity of the field, every option of
	 * the property as a local item of the one tab, and the search of the component filtering what is
	 * already there. Avatars are off - the options of a property are settings of a form, not
	 * entities of the portal, and there is nothing to draw a face for.
	 */
	#buildDialogOptions(trigger: HTMLElement): DialogOptions
	{
		return {
			targetNode: trigger,
			multiple: false,
			dropdownMode: true,
			enableSearch: true,
			showAvatars: false,
			entities: [SelectField.#optionEntity()],
			items: this.#buildDialogItems(),
			searchTabOptions: SelectField.#searchTabOptions(),
			events: {
				'Item:onSelect': (event: BaseEvent): void => {
					this.#pickDropdownItem((event.getData() as { item: Item }).item);
				},
				// The trigger is not the only way out of the list: a pick closes it, and so do the
				// Escape key and a click beside it.
				onHide: (): void => {
					SelectField.#announceDialogClosed(trigger);
				},
			},
		};
	}

	/**
	 * The one entity both views build their list on. No recent-items context is passed with it
	 * either: with one the picks of the user would travel to the usage storage on the server, and
	 * the options of a property belong to the form they were typed into.
	 */
	static #optionEntity(): EntityOptions
	{
		return {
			id: OPTION_ENTITY_ID,
			dynamicLoad: false,
			dynamicSearch: false,
			fillRecentItems: false,
		};
	}

	/**
	 * The search tab of either view, its empty-result stub worded by the field. The stub is replaced
	 * whole - both the title and the subtitle: the tab merges the options it is given over its
	 * defaults one level deep (search-tab.ts:53), so a stub passed with a title alone would silently
	 * lose the subtitle.
	 */
	static #searchTabOptions(): TabOptions
	{
		return {
			id: SEARCH_TAB_ID,
			stubOptions: {
				title: Loc.getMessage('BIZPROC_FIELDS_SELECT_SEARCH_EMPTY_TITLE') ?? '',
				subtitle: Loc.getMessage('BIZPROC_FIELDS_SELECT_SEARCH_EMPTY_SUBTITLE') ?? '',
			},
		};
	}

	/**
	 * The options as items of the dialog, in the order they are drawn.
	 *
	 * The id of an item is its position and its key travels in the custom data: `Item` refuses an
	 * empty id (item.ts:62-65), and the key of the empty "[Not set]" option is exactly that. The
	 * item the field stands on comes selected, and none of them is deselectable - a single field
	 * always names one option, and the way back to "not set" is that option itself.
	 */
	#buildDialogItems(): ItemOptions[]
	{
		const hidden = this.#getDropdownValueInput();
		const current = Type.isNull(hidden) ? '' : hidden.value;

		return this.#optionsWithEmpty().map((option, index): ItemOptions => ({
			id: index,
			entityId: OPTION_ENTITY_ID,
			title: option.label,
			tabs: OPTION_TAB_ID,
			selected: option.key === current,
			deselectable: false,
			customData: { [OPTION_KEY]: option.key },
		}));
	}

	/** Puts the item the dialog shows as chosen back on the value the field carries. */
	#syncDialogSelection(dialog: Dialog): void
	{
		const hidden = this.#getDropdownValueInput();
		const current = Type.isNull(hidden) ? '' : hidden.value;
		const index = this.#optionsWithEmpty().findIndex((option) => option.key === current);
		const item = index < 0 ? null : dialog.getItem([OPTION_ENTITY_ID, index]);

		if (Type.isNull(item))
		{
			// A key the options no longer offer, or the value of a field that stands on none: the
			// trigger keeps showing it, and the dialog puts a mark against nothing.
			dialog.deselectAll();

			return;
		}

		// Selecting one deselects the rest by itself: the dialog is not multiple (dialog.ts:2348).
		item.select({ emitEvents: false });
	}

	/** The caption goes into the trigger the user reads, the key into the input the form submits. */
	#pickDropdownItem(item: Item): void
	{
		const trigger = this.#getDropdownTrigger();
		const hidden = this.#getDropdownValueInput();

		if (Type.isNull(trigger) || Type.isNull(hidden))
		{
			return;
		}

		const key = String(item.getCustomData().get(OPTION_KEY) ?? '');

		this.#dropdownKey = key;
		hidden.value = key;
		SelectField.#showCaption(
			trigger,
			SelectField.#visibleText(this.#optionsWithEmpty(), key),
			this.getPlaceholder(),
		);

		// A pick fills the field, so whatever ERR-01 was showing about the text it replaces goes.
		this.checkExpressionCarrier();

		// The hidden input is written programmatically, and that fires no native event: announced from
		// the input itself, the pick reaches a listener bound to it by name as well as one above the field.
		hidden.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
	}

	/**
	 * What the dropdown holds: the hidden input under the field name. One value, this being the
	 * control of a single property - a multiple one is drawn as chips and read off them instead.
	 */
	#getDropdownValue(): string
	{
		const hidden = this.#getDropdownValueInput();

		return Type.isNull(hidden) ? '' : hidden.value;
	}

	#applyDropdownValue(split: SelectValueSplit): void
	{
		const trigger = this.#getDropdownTrigger();
		const hidden = this.#getDropdownValueInput();

		if (Type.isNull(trigger) || Type.isNull(hidden))
		{
			return;
		}

		// A write is data like the value a render is given, so a key the options no longer hold is
		// kept rather than emptied; a lone expression belongs to the companion of the core, if drawn.
		const key = split.selected[0] ?? split.stale[0] ?? '';

		this.#dropdownKey = key;
		hidden.value = key;
		SelectField.#showCaption(
			trigger,
			SelectField.#visibleText(this.#optionsWithEmpty(), key),
			this.getPlaceholder(),
		);
	}

	/**
	 * Keeps the key of the single dropdown under the name of the field in either mode and takes it
	 * out of a submit while the companion carries the field - the state the options of the list are
	 * left in (TPL-13). A renderer reads the field off the form by that name, and the input the core
	 * emptied behind the expression would tell it the field went back to "not set".
	 *
	 * The key is put back from the copy of the type rather than from the stash of the core: the
	 * stash is private, and it is also older than a write that reached the field behind the
	 * expression - the key such a write left is the one the value tab has to show, as the list does.
	 */
	#applyDropdownSubmitState(): void
	{
		const hidden = this.#getDropdownValueInput();

		if (Type.isNull(hidden))
		{
			return;
		}

		hidden.value = this.#dropdownKey;
		hidden.disabled = !this.#controlCarriesValue();
	}

	/**
	 * The hidden input of the dropdown - the value node of the pair, which the core keeps pointing
	 * at the live copy of the current render.
	 */
	#getDropdownValueInput(): HTMLInputElement | null
	{
		const [valueNode] = this.getValueNodes();

		return Type.isUndefined(valueNode) ? null : (valueNode as HTMLInputElement);
	}

	/** The trigger beside it, found through the control root rather than captured. */
	#getDropdownTrigger(): HTMLElement | null
	{
		const hidden = this.#getDropdownValueInput();
		const root = Type.isNull(hidden) ? null : hidden.closest(DROPDOWN_SELECTOR);

		return Type.isNull(root) ? null : root.querySelector<HTMLElement>(DROPDOWN_TRIGGER_SELECTOR);
	}

	static #visibleText(options: SelectOption[], key: string): string
	{
		const option = options.find((item) => item.key === key);

		return Type.isUndefined(option) ? key : option.label;
	}

	/**
	 * The dropdown view of a multiple property (TPL-02): the chips of `ui.entity-selector` holding
	 * the whole selection, and one hidden input per chip under the name of the field.
	 *
	 * The widget owns the selection and the inputs are read off it, rewritten whole on every add and
	 * every removal (see #writeChipsValue) - a value spread over N nodes cannot be kept in step by
	 * editing one of them, and the chips are the only place the order and the membership are known
	 * at once. Nothing of the value is typed: an expression belongs to the companion of the
	 * expression row below, as in the other two views.
	 *
	 * The widget itself comes later: the package it is built on is fetched on demand and a render is
	 * synchronous. So the control is laid out whole here - the group, the clear button and the
	 * inputs of the incoming value - and the widget takes the selection over once it arrives
	 * (see #mountChips). Until then, and if it never arrives, the field stands on the keys of the
	 * render: it reads them back, submits them and takes the writes of a caller, only without chips
	 * to show for it. The one press of its own waits for the widget too - the clear button sweeps the
	 * chips, and there are none to sweep before that (see #writeChipsValue).
	 *
	 * The box around the chips is the value node and the chips are the named one: the value of this
	 * control is a set of hidden inputs and no node's `.value`, so the node the mode empties while
	 * the companion carries the field has to be one holding nothing to lose - and the node it dims
	 * and takes out of reach has to hold the widget, the clear button and the inputs together.
	 *
	 * Emptying that box cancels no submit, so the inputs stand in a `<fieldset>` of their own: that
	 * is what leaves the submit behind the expression (see #applyChipsSubmitState).
	 *
	 * The keys naming no option stand behind the resolved ones, chips like any other and captioned
	 * by themselves - the same place and the same caption the list view gives them (ALG-01).
	 */
	#renderChipsControl(value: string | string[] | null): RenderedControl
	{
		const readOnly = this.isReadOnly();
		const incoming = this.#splitIncomingValue(value);
		const expression = this.renderExpressionControl({ value: incoming.expression, writeOver: true });
		const split = Type.isNull(expression) ? SelectField.#withoutCompanion(incoming) : incoming;

		this.#chipOptions = [
			...this.#optionsWithEmpty(),
			...split.stale.map((key): SelectOption => ({ key, label: key })),
		];

		const fieldName = this.getFieldName();

		const host: HTMLElement = Tag.render`<div class="${CHIPS_CLASS}__selector"></div>`;
		const values: HTMLElement = Tag.render`
			<fieldset
				class="${CHIPS_CLASS}__values"
				data-testid="${Text.encode(`bizproc-field-chips-values-${fieldName}`)}"
			></fieldset>
		`;

		const chips: HTMLElement = Tag.render`
			<div
				class="${CHIPS_CLASS}${readOnly ? ` ${CHIPS_CLASS}--readonly` : ''}"
				data-testid="${Text.encode(`bizproc-field-chips-${fieldName}`)}"
			>
				${host}
				${values}
			</div>
		`;

		if (!readOnly)
		{
			// Between the widget and the inputs, so it reads right after the chips it clears and
			// stands beside the add button of the widget rather than after the value of the field.
			Dom.insertBefore(this.#renderClearButton(), values);
		}

		this.#chipsHost = host;
		this.#chipKeys = SelectField.#chipKeysOf(this.#chipOptions, split);

		this.#applyChipsAccessibility(chips);
		this.#writeChipsValue(values);
		// A re-rendered field keeps the mode it stands in, and a render settles it only for a lone
		// expression - past this point, through setValueMode (BaseField#adoptRenderedValueMode).
		this.#applyChipsSubmitState(values);

		// Last of the render: the control is laid out whole by now, so the widget arriving mid-way
		// through it is one state fewer to answer for.
		this.#mountChips(host).catch(SelectField.#reportSelectorFailure);

		const box: HTMLElement = Tag.render`<div class="${BOX_CLASS}">${chips}</div>`;

		if (!Type.isNull(expression))
		{
			Dom.append(expression.node, box);
		}

		return {
			root: box,
			valueNode: box,
			namedNode: chips,
			expressionNode: expression?.input,
		};
	}

	/**
	 * Hands the selection of the current render over to the chips widget, once the package it comes
	 * from is there. Built on the keys the field stands on at that moment and not on the ones the
	 * render started with: a write may have reached the field while the package was on its way, and
	 * the widget has to come up showing what the hidden inputs already carry.
	 *
	 * A render that is no longer the current one gets no widget: the host is the anchor of its own
	 * render, and release() lets go of it together with the nodes it belonged to.
	 */
	async #mountChips(host: HTMLElement): Promise<void>
	{
		const { TagSelector: TagSelectorClass } = await loadEntitySelector();

		if (host !== this.#chipsHost)
		{
			return;
		}

		const selector = new TagSelectorClass(
			this.#buildTagSelectorOptions(host, new Set(this.#chipKeys)),
		);

		this.#tagSelector = selector;
		selector.renderTo(host);
		Dom.attr(selector.getAddButtonLink(), OPERABLE_ATTRIBUTE, this.getFieldName());

		if (this.isReadOnly())
		{
			// setReadonly and not setLocked: locking puts `inert` on the widget and takes the chips
			// out of the accessibility tree, while a read-only field still has to be readable. The
			// add button is hidden apart from it: the readonly container hides it by the CSS of the
			// package (tag-selector.css:331-333), and the explicit call writes that state onto the
			// button, where the markup answers for it instead of a loaded stylesheet.
			selector.setReadonly(true);
			selector.hideAddButton();
		}

		// The widget owns the selection from here on, so the inputs are written off it - the same
		// keys, now from the carrier the rest of the field reads.
		this.#writeChipsValue();
	}

	/**
	 * The keys of a selection in the order the options are drawn - the order the widget answers in,
	 * and the one the backend stores. Every key of the pair names an option of the render by then:
	 * the resolved ones name their own, and the ones naming none got an option of their own made for
	 * them (see #renderChipsControl, #applyChipsValue).
	 */
	static #chipKeysOf(options: SelectOption[], split: SelectValueSplit): string[]
	{
		const wanted = new Set([...split.selected, ...split.stale]);

		return options.filter((option) => wanted.has(option.key)).map((option) => option.key);
	}

	/**
	 * Makes the node the core names an object of the accessibility tree. Left a bare `<div>` it has
	 * the role `generic`, which is announced as nothing: the `<label for>` of the core cannot name a
	 * div, and the `aria-describedby` it points at the caption would go nowhere. The role is `group`
	 * and not one of the input family - the node holds the chips, the search field and the buttons
	 * of the widget, a composite container and not a control (the same answer `user` gives).
	 */
	#applyChipsAccessibility(chips: HTMLElement): void
	{
		Dom.attr(chips, 'role', 'group');
		// Dom.attr wraps setAttribute (a DOM API, not an HTML sink): no Text.encode, or the screen
		// reader would read literal entities.
		Dom.attr(chips, 'aria-label', this.#namedNodeAccessibleName());

		if (this.isReadOnly())
		{
			// A native `disabled` has no effect on a <div> and `aria-readonly` is not allowed on a
			// group; aria-disabled is global and holds whatever the role is.
			Dom.attr(chips, 'aria-disabled', 'true');
		}
	}

	/**
	 * What a screen reader calls the chips group of a multiple dropdown. The requirement is part of
	 * the name (WCAG H90) because no ARIA state can carry it on the role `group` - see
	 * namedNodeCarriesRequired - and the asterisk the core draws beside the name is aria-hidden.
	 *
	 * Written here rather than into accessibleName(): the core builds that name into the phrases of
	 * the mode checkbox and of the companion as well, and a field announcing the requirement there
	 * would say it about the checkbox.
	 */
	#namedNodeAccessibleName(): string
	{
		const name = this.accessibleName();

		if (!this.isRequired())
		{
			return name;
		}

		// A phrase that was never loaded comes back as an empty string, not as null
		// (core.js:4167-4172), so `??` would leave the only carrier of the requirement empty.
		const required = Loc.getMessage('BIZPROC_FIELDS_SELECT_REQUIRED_LABEL', { '#NAME#': name });

		return Type.isStringFilled(required) ? required : name;
	}

	/**
	 * TPL-02, the configuration of the chips: the multiple widget over a dialog of the same shape the
	 * single view opens, every option of the render as a local item of the one tab, and the chips of
	 * the saved value coming from the items marked selected - the dialog makes a chip of each as it
	 * takes it in (dialog.ts:2358-2363), so the two never start out disagreeing.
	 *
	 * The search is the text box of the widget: with a tag selector of its own the dialog builds no
	 * inner one (dialog.ts:161-166) and searches through this box instead, which the add button
	 * reveals and focuses (tag-selector.ts:987-993). Chips are deselectable by default and stay so -
	 * taking one off is how a value is dropped here.
	 *
	 * The list opens over the node the widget was rendered into - the same place it would bind to
	 * on its own (dialog.ts:1187-1190), spelled out because the option is not one a caller may omit.
	 */
	#buildTagSelectorOptions(host: HTMLElement, selected: Set<string>): TagSelectorOptions
	{
		return {
			multiple: true,
			showAddButton: true,
			events: {
				onTagAdd: this.#handleChipsChange,
				onTagRemove: this.#handleChipsChange,
			},
			dialogOptions: {
				targetNode: host,
				multiple: true,
				dropdownMode: true,
				showAvatars: false,
				entities: [SelectField.#optionEntity()],
				items: this.#chipOptions.map(
					(option, index): ItemOptions => SelectField.#buildChipItem(option, index, selected.has(option.key)),
				),
				searchTabOptions: SelectField.#searchTabOptions(),
			},
		};
	}

	/**
	 * One option as an item of the chips dialog. The id is its place in #chipOptions and no key of
	 * its own: `Item` refuses an empty id (item.ts:62-65), the key of the empty "[Not set]" option
	 * is exactly that, and a chip carries the id of its item back but none of its custom data
	 * (item.ts:968-987) - so the place is what a chip is read through.
	 */
	static #buildChipItem(option: SelectOption, index: number, selected: boolean): ItemOptions
	{
		return {
			id: index,
			entityId: OPTION_ENTITY_ID,
			title: option.label,
			tabs: OPTION_TAB_ID,
			selected,
		};
	}

	/**
	 * The keys the chips stand for, in the order the options are drawn rather than the order they
	 * were picked in - the order every other view answers in, and the one the backend stores.
	 *
	 * While no widget owns the selection the keys of the render answer instead (see #chipKeys): a
	 * field whose package has not arrived yet still holds the value it was drawn with, and reading
	 * an empty list off it would take that value out of the form.
	 */
	#getChipsValue(): string[]
	{
		const selector = this.#tagSelector;

		if (Type.isNull(selector))
		{
			return [...this.#chipKeys];
		}

		const picked = new Set(selector.getTags().map((tag) => Number(tag.getId())));

		return this.#chipOptions.filter((_option, index) => picked.has(index)).map((option) => option.key);
	}

	/**
	 * Puts the hidden inputs back on the chips: one input per key, in option order, the lot rewritten
	 * rather than edited in place. Also settles the clear button: it has nothing to clear while the
	 * field stands on no chip at all, and nothing to clear through until the widget it sweeps is
	 * there (see #clearChips).
	 *
	 * The container is taken as an argument where the render has it already: the value node of the
	 * control is not tracked by the core until renderControl() has returned.
	 */
	#writeChipsValue(container?: HTMLElement): void
	{
		const values = container ?? this.#getChipsValuesNode();

		if (Type.isNull(values))
		{
			return;
		}

		const keys = this.#getChipsValue();

		Dom.clean(values);
		keys.forEach((key, index) => {
			Dom.append(this.#renderChipsValueNode(key, index), values);
		});

		SelectField.#toggleClearButton(values, keys.length > 0 && !Type.isNull(this.#tagSelector));
	}

	/**
	 * Takes the hidden inputs of the chips out of a submit while the companion carries the field, and
	 * hands them back to it with the value tab (see #applySubmitState).
	 *
	 * A `disabled` <fieldset> around them and not a flag per input: the inputs are rewritten whole on
	 * every add and every removal (see #writeChipsValue), and the container holds the state across
	 * those rewrites - the same reason the `file` type keeps its own hidden inputs in one.
	 *
	 * The container is taken as an argument where the render has it already, for the reason given in
	 * #writeChipsValue.
	 */
	#applyChipsSubmitState(container?: HTMLElement): void
	{
		const values = container ?? this.#getChipsValuesNode();

		if (Type.isNull(values))
		{
			return;
		}

		values.toggleAttribute('disabled', !this.#controlCarriesValue());
	}

	#renderChipsValueNode(key: string, index: number): HTMLInputElement
	{
		return Tag.render`
			<input
				type="hidden"
				class="${CHIPS_CLASS}__value"
				name="${Text.encode(this.getControlName())}"
				value="${Text.encode(key)}"
				data-testid="${Text.encode(`bizproc-field-control-${this.getFieldName()}-${index}`)}"
			/>
		`;
	}

	/** The inputs of the current render, reached through the node the core tracks (see #getList). */
	#getChipsValuesNode(): HTMLElement | null
	{
		const [valueNode] = this.getValueNodes();

		return Type.isUndefined(valueNode) ? null : valueNode.querySelector<HTMLElement>(CHIPS_VALUES_SELECTOR);
	}

	/**
	 * The clear button (AC-008): one press takes the whole selection off, where taking the chips off
	 * one by one is what the field otherwise asks for. Not drawn at all for a read-only field, and
	 * out of the accessibility tree while there is nothing to clear or nothing to clear it with.
	 */
	#renderClearButton(): HTMLElement
	{
		const button: HTMLElement = Tag.render`
			<button
				type="button"
				class="${CHIPS_CLASS}__clear"
				hidden
				aria-label="${Text.encode(this.#clearButtonLabel())}"
				data-testid="${Text.encode(`bizproc-field-clear-${this.getFieldName()}`)}"
			>${Text.encode(Loc.getMessage('BIZPROC_FIELDS_SELECT_CLEAR_ALL') ?? '')}</button>
		`;

		Event.bind(button, 'click', this.#clearChips);

		return button;
	}

	/**
	 * What a screen reader calls that button. The caption alone reads the same on every list field of
	 * a form (WCAG 4.1.2), so the name of the field goes into the phrase - and the caption stays
	 * inside it, which is what keeps the name a person can speak (WCAG 2.5.3).
	 */
	#clearButtonLabel(): string
	{
		const label = Loc.getMessage('BIZPROC_FIELDS_SELECT_CLEAR_ALL_LABEL', {
			'#NAME#': this.accessibleName(),
		});

		return Type.isStringFilled(label) ? label : (Loc.getMessage('BIZPROC_FIELDS_SELECT_CLEAR_ALL') ?? '');
	}

	/**
	 * Nothing to clear, nothing to press: the button goes with the last chip and comes back with it.
	 * Found from the inputs beside it rather than from the node the core tracks, because the first
	 * write happens while the control is still being built and the core knows nothing of it yet.
	 * A read-only field draws no such button, and then there is nothing to find.
	 */
	static #toggleClearButton(values: HTMLElement, shown: boolean): void
	{
		const button = values.parentElement?.querySelector<HTMLElement>(CHIPS_CLEAR_SELECTOR) ?? null;

		if (!Type.isNull(button))
		{
			button.hidden = !shown;
		}
	}

	/**
	 * Takes every chip off at once. removeTags() drops them one by one through removeTag()
	 * (tag-selector.ts:383), and each of those announces itself (tag-selector.ts:354), so the
	 * per-chip handler is held back for the whole sweep: without it one press would rewrite the
	 * inputs N times and announce N changes of one value.
	 *
	 * What is left is read off the chips rather than assumed to be nothing: a removal is refusable
	 * through `onBeforeTagRemove`, so the chips - and not the press - are what the value follows.
	 */
	#clearChips = (): void => {
		const selector = this.#tagSelector;

		if (Type.isNull(selector))
		{
			return;
		}

		this.#suppressChipsChange = true;

		try
		{
			selector.removeTags();
		}
		finally
		{
			// A throw from the widget must not leave the flag raised: the field would then stay
			// silent about every change the user makes afterwards.
			this.#suppressChipsChange = false;
		}

		this.#writeChipsValue();
		this.emitChange();
	};

	/**
	 * A chip added or taken off is a change of the value, and the widget writes nothing into the
	 * inputs itself. Held back while the type moves the chips on its own: a write from a caller is
	 * not a change of the user's making, and a sweep of the clear button announces itself once.
	 */
	#handleChipsChange = (): void => {
		if (this.#suppressChipsChange)
		{
			return;
		}

		this.#writeChipsValue();
		this.emitChange();
	};

	/**
	 * Brings the chips onto the value the field was handed. Written through the items of the dialog
	 * and not through the chips: selecting an item makes a chip of it and deselecting one takes it
	 * off (dialog.ts:2358-2363,2374-2381), while a chip added beside the dialog would leave the list
	 * showing nothing chosen for it.
	 *
	 * A key naming no option gets an item of its own appended behind the resolved ones - a write is
	 * data like a render, and without an item to stand in the key would be lost until the next
	 * render put it back.
	 *
	 * A write that arrives before the widget does is taken all the same, onto the carriers the render
	 * laid out (see #adoptChipKeys). Dropping it would leave the field standing on the value the
	 * caller replaced.
	 */
	#applyChipsValue(split: SelectValueSplit): void
	{
		const selector = this.#tagSelector;
		const dialog = selector?.getDialog() ?? null;

		if (Type.isNull(dialog))
		{
			this.#adoptChipKeys(split);

			return;
		}

		const wanted = new Set([...split.selected, ...split.stale]);

		this.#suppressChipsChange = true;

		try
		{
			this.#chipOptions.forEach((option, index) => {
				const item = dialog.getItem([OPTION_ENTITY_ID, index]);

				if (Type.isNull(item))
				{
					return;
				}

				if (wanted.has(option.key))
				{
					item.select({ emitEvents: false, animate: false });

					return;
				}

				item.deselect({ emitEvents: false, animate: false });
			});

			split.stale
				.filter((key) => !this.#chipOptions.some((option) => option.key === key))
				.forEach((key) => {
					const option: SelectOption = { key, label: key };
					const index = this.#chipOptions.length;

					this.#chipOptions.push(option);
					dialog.addItem(SelectField.#buildChipItem(option, index, true));
				});
		}
		finally
		{
			this.#suppressChipsChange = false;
		}

		this.#writeChipsValue();
	}

	/**
	 * The same write onto the carriers of a render whose widget is not there yet: the keys naming no
	 * option get an option of their own, the selection is laid out in option order and the inputs
	 * follow it - so the field submits the write and the widget is built on it (see #mountChips).
	 * A field that is drawn nowhere has no carriers to write into, and its next render lays the
	 * value out from scratch anyway.
	 */
	#adoptChipKeys(split: SelectValueSplit): void
	{
		if (Type.isNull(this.#chipsHost))
		{
			return;
		}

		split.stale
			.filter((key) => !this.#chipOptions.some((option) => option.key === key))
			.forEach((key) => {
				this.#chipOptions.push({ key, label: key });
			});

		this.#chipKeys = SelectField.#chipKeysOf(this.#chipOptions, split);
		this.#writeChipsValue();
	}
}

FieldRegistry.register('select', SelectField);

export { SelectField };

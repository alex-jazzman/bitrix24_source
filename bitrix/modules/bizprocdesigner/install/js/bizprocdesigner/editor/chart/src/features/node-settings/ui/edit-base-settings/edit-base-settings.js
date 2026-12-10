import { markRaw } from 'ui.vue3';
import { useHistory } from 'bizprocdesigner.block-diagram';
import { mapActions, mapState } from 'ui.vue3.pinia';
import { Dom, Event, Tag, Type, ajax } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

import { FeatureCode } from 'bizprocdesigner.feature';

import { diagramStore } from '../../../../entities/blocks';
import {
	useNodeSettingsStore,
	EVENT_NAMES,
	getConnectedBlocksContextForConstruction,
	resolveRuleCollection,
	settingsFormRequestCache,
	toPropertyMapContext,
	TEMPLATE_DATA_FIELD_NAMES,
} from '../../../../entities/node-settings';
import { BLOCK_TYPES } from '../../../../shared/constants';
import { useFeature, useLoc, usePropertyDialog } from '../../../../shared/composables';
import { Loader, renderFieldHint, type BrokenLinksNoticeItem } from '../../../../shared/ui';
import {
	CustomControlMounts,
	baseSettingsFieldsMemory,
	clearOperableInvalid,
	createUniqueId,
	deepEqual,
	hasVisibleFieldLabel,
	isFieldEvent,
	isRequiredField,
	locateFieldBox,
	locateOperableControl,
	markOperableInvalid,
	moveFieldErrorToDrawnControl,
	prepareSettingsControls,
	settingsControlsMemory,
	startSettingsControlsRenderAsync,
	type AfterFormRenderContext,
} from '../../../../shared/utils';
import { BxControl } from '../../../../shared/directives';
import {
	ConstructionFormBrokenLinks,
	takeLegacyBrokenLinkItems,
} from '../construction-form-broken-links/construction-form-broken-links';
import { FormInputTracker } from '../../directives/form-input-tracker';
import { handleBpSelectorButtonClick, isBpSelectorButtonTarget } from '../../utils/bp-selector-button';
import {
	closeExpressionBuilder,
	createSourcesProvider,
	mountExpressionBuilders,
} from '../../utils/expression-builder-mount';
import { ValueSelectorProvider } from '../../utils/value-selector-provider';
import { mountInputShortcuts } from '../../../template-blocks/declare-input.ts';
import { brokenLinkFormMethods } from '../../utils/broken-link-form-methods';
import { DeletedProjectFieldStateMixin } from '../../utils/deleted-project-field-state-mixin';
import { unmountFormVeneers } from '../../utils/readable-expressions-veneer';

import './style.css';

/**
 * EditBaseSettings — generic scaffold for the BASE_SETTINGS block (UX 935-82879).
 *
 * Renders: chip label + hint + a slot/container for node-specific fields.
 * Concrete fields (e.g. notification MVP) are provided by the owning node scenario
 * via the property-dialog controls mechanism (same as EditExtendedAction).
 *
 * Variant A invariant: base-settings is host-merged, so this component reuses
 * the same getNodeSettingsControls / renderPropertyDialog pipeline as action blocks.
 * The activityData.Properties are written back via changeRuleExpression.
 */

/**
 * Whether a value of the form says anything. What an untouched control submits - an empty string, an
 * empty list, a map of empty values - says nothing, and a value nested inside a multiple field has to
 * be looked for down the nesting.
 */
function hasFilledFormValue(value: mixed): boolean
{
	if (Type.isArray(value))
	{
		return value.some((item) => hasFilledFormValue(item));
	}

	if (Type.isPlainObject(value))
	{
		return Object.values(value).some((item) => hasFilledFormValue(item));
	}

	if (Type.isString(value))
	{
		return value.trim() !== '';
	}

	return value !== null && value !== undefined && value !== false;
}

const Status = Object.freeze({
	Loading: 'loading',
	Loaded: 'loaded',
	Error: 'error',
	Empty: 'empty',
});

/**
 * Contract of the ordinary settings panel that activity renderers subscribe to: the base-settings block hosts
 * the very same legacy form, so it raises the event as well and the renderer of the node keeps working here.
 */
const NODE_SETTINGS_SAVING_EVENT = 'Bizproc.NodeSettings:nodeSettingsSaving';

/**
 * Field of the legacy payload this form no longer carries. The title of the node is edited on the General
 * tab, so the form is now built without it (`hideTitle`), while a node saved by an earlier build still
 * holds the value it used to submit. Left out of the comparison, so opening such a node reads as unchanged.
 */
const DROPPED_LEGACY_FIELD_NAMES = ['title'];

// The wrapper the field framework stands in place of a field whose type has not arrived yet, and the
// state of it while the field waits.
const LAZY_PLACEHOLDER_CLASS = 'bizproc-fields-lazy-placeholder';
const PENDING_FIELD_SELECTOR = `.${LAZY_PLACEHOLDER_CLASS}[aria-busy]`;

const VIEW_SERVICE_FIELD_NAMES = new Set(['title', 'activity_editor_comment']);

/**
 * The view takes nothing but the node from the client, so the title and the comment the form is asked
 * without (options.hideTitle, options.hideEditorComment) come with the controls of the node and are left
 * out here: they are shown on the General tab.
 */
export function withoutViewServiceControls(settingControls: ?Object, viewTemplateId: ?number): ?Object
{
	if ((viewTemplateId ?? 0) <= 0 || !Type.isArray(settingControls?.controls))
	{
		return settingControls;
	}

	return {
		...settingControls,
		controls: settingControls.controls.filter(
			(control: Object) => !VIEW_SERVICE_FIELD_NAMES.has(control?.property?.FieldName),
		),
	};
}

/**
 * The data of the template changes while the form stands on screen - a parameter added in another
 * panel - so it is left out of the comparison that decides whether the form was touched, and kept in
 * the one that decides whether the committed state is current.
 */
function withoutTemplateData(formData: Object): Object
{
	const comparable = { ...formData };
	TEMPLATE_DATA_FIELD_NAMES.forEach((fieldName) => {
		delete comparable[fieldName];
	});

	return comparable;
}

let baseSettingsIdCounter = 0;

// @vue/component
export const EditBaseSettings = {
	name: 'EditBaseSettings',
	components: { BIcon, ConstructionFormBrokenLinks, Loader },
	directives: { FormInputTracker, BxControl },
	mixins: [DeletedProjectFieldStateMixin],
	/**
	 * The whole of what this form knows about the approach to a broken reference (TPL-01): it reports
	 * itself while it stands on the screen and reports a loading that failed. The form is mounted
	 * outside the panel as well, and there the two answer with nothing.
	 */
	inject: {
		registerConstructionForm: { default: null },
		reportConstructionFormFailed: { default: null },
	},
	props: {
		/** @type Construction with type === 'base-settings' */
		construction: {
			type: Object,
			required: true,
		},
		documentType: {
			type: Array,
			required: true,
		},
		/** @type DiagramTemplate | null */
		template: {
			type: [Object, null],
			required: true,
		},
		/** @type TRuleCard - the head card this construction belongs to; keys its source context. */
		ruleCard: {
			type: Object,
			required: true,
		},
		/**
		 * @type Port | PortlessRule
		 * Rule of the section this form belongs to. Without it the form works on the single rule the
		 * panel shows: only the all-rules mode has no single one, and there every section names its own.
		 */
		rulePort: {
			type: [Object, null],
			default: null,
		},
	},
	setup(): {
		iconSet: typeof Outline;
		store: Object;
		getMessage: () => string;
		fieldIdPrefix: string;
		makeSnapshot: () => Promise<void>;
		}
	{
		const store = diagramStore();
		const { getMessage } = useLoc();
		const { makeSnapshot } = useHistory();
		baseSettingsIdCounter++;

		return {
			iconSet: Outline,
			store,
			getMessage,
			fieldIdPrefix: `editor-chart-edit-base-settings-${baseSettingsIdCounter}`,
			makeSnapshot,
		};
	},
	data(): {
		status: string,
		settingsForm: HTMLFormElement | null,
		nodeControls: Array | null,
		renderedControlsMap: Object | null,
		rendererInstance: Object | null,
		customControlMounts: CustomControlMounts,
		releaseControlsRender: ?Function,
		controlsRenderAbort: ?AbortController,
		whenControlsFieldsReady: ?Promise<void>,
		controlsRenderContext: ?AfterFormRenderContext,
		lastRenderRequestId: number,
		settingsControlsRequest: ?(XMLHttpRequest | AbortController),
		pristineFormData: Object | null,
		hasUserInput: boolean,
		projectFieldStateObservers: Array<MutationObserver>,
		legacyBrokenLinks: Array<BrokenLinksNoticeItem>,
		requiredErrorClears: Array<Function>,
		debounceTimer: number | undefined,
		}
	{
		return {
			status: Status.Empty,
			settingsForm: null,
			nodeControls: null,
			renderedControlsMap: null,
			rendererInstance: null,
			customControlMounts: markRaw(new CustomControlMounts()),
			releaseControlsRender: null,
			controlsRenderAbort: null,
			// The fields of the current render some field of which still waits for its type: a commit
			// before the save waits for them (subscribeOnBeforeSubmit). `null` once nothing waits.
			whenControlsFieldsReady: null,
			controlsRenderContext: null,
			lastRenderRequestId: 0,
			settingsControlsRequest: null,
			pristineFormData: null,
			// An input or change of the person since the render: until then the pristine state follows the
			// changes the code makes to the form (see refreshPristineFormData).
			hasUserInput: false,
			projectFieldStateObservers: [],
			legacyBrokenLinks: [],
			requiredErrorClears: [],
			debounceTimer: undefined,
		};
	},
	computed: {
		...mapState(useNodeSettingsStore, ['block', 'currentRule', 'nodeSettings']),
		/**
		 * Fields of the form a person fills in. Everything else the server describes is service: the id
		 * of the activity, the bookkeeping of the panel, the identity of the node and the defaults of
		 * the property map - all of it hidden, and all of it there whether anything is set up or not.
		 */
		shownFields(): Array<Object>
		{
			return (this.nodeControls ?? []).filter(
				(field) => !field.property?.Hidden && Type.isStringFilled(field.fieldName),
			);
		},
		fieldHintNodes(): { [fieldName: string]: HTMLElement }
		{
			const nodes = {};
			(this.nodeControls ?? []).forEach((field) => {
				const node = this.shouldShowFieldLabel(field) ? renderFieldHint(field) : null;
				if (node)
				{
					nodes[field.fieldName] = markRaw(node);
				}
			});

			return nodes;
		},
		fieldDescribedByMap(): { [fieldName: string]: string | null }
		{
			const map = {};
			(this.nodeControls ?? []).forEach((field) => {
				const ids = [
					field.property?.Description ? `${this.fieldIdPrefix}-description-${field.fieldName}` : null,
					field.property?.Warning ? `${this.fieldIdPrefix}-warning-${field.fieldName}` : null,
				].filter(Boolean);
				map[field.fieldName] = ids.length > 0 ? ids.join(' ') : null;
			});

			return map;
		},
		/** True once the controls are known and none of them is a field to fill in. */
		hasNoFillableFields(): boolean
		{
			return Type.isArray(this.nodeControls) && this.shownFields.length === 0;
		},
		Status: () => Status,
		/** Rule this form works on: the one of its own section, or the single rule the panel shows. */
		targetRulePort(): Object | null
		{
			return this.rulePort ?? this.currentRule;
		},
		/** Id of that rule, as the context builder and the expression builder take it. */
		targetRulePortId(): string | null
		{
			return this.targetRulePort?.id ?? null;
		},
		/** Rules collection the target rule lives in - relation rules are the ones kept apart. */
		targetSettingsItems(): Map | null
		{
			return resolveRuleCollection(this.nodeSettings, this.targetRulePort);
		},
		/**
		 * Sources the fields of this form may read: the packages of the ancestors of the node first of
		 * all. Read through the very context builder the action, the condition and the filter of the
		 * same node use, so a base setting is offered what the rest of the node is offered instead of
		 * the bare ancestor walk the value selector falls back to on its own.
		 * The own package of the node is not among them by construction: it is published in execute(),
		 * after the base settings are already computed, so isOwnReturnPropertiesSource() answers for
		 * the action block only.
		 */
		connectedBlocksContext(): Object
		{
			if (!this.block || !this.targetRulePort)
			{
				return { allBlocks: [], sourceContext: { ancestors: [], localBlocks: [] } };
			}

			return getConnectedBlocksContextForConstruction(
				this.block,
				this.targetRulePortId,
				this.ruleCard,
				this.construction,
				this.targetSettingsItems,
			);
		},
		connectedBlocks(): Array<Object>
		{
			return this.connectedBlocksContext.allBlocks;
		},
		/** Resolved document type for property-dialog rendering (uses fixed or diagram type). */
		propertiesDialogDocumentType(): Array<string>
		{
			const fixed = this.nodeSettings?.fixedDocumentType;
			if (Array.isArray(fixed) && fixed.length === 3)
			{
				return fixed;
			}

			return this.documentType;
		},
		isDocumentTypeReady(): boolean
		{
			return this.propertiesDialogDocumentType.length === 3;
		},
		activityData(): Object | null
		{
			return this.construction.expression?.activityData ?? null;
		},
		/**
		 * The node action this construction is bound to. The binding is read here alone, so the type the
		 * form renders (resolveBackingActivityType) and the properties it starts from
		 * (buildFallbackActivity) cannot part on what counts as bound.
		 */
		boundActionId(): string | null
		{
			return this.construction.expression?.actionId ?? null;
		},
		/**
		 * Whether the construction edits the host node itself instead of one of its actions: only then are
		 * the properties of the host the context of this form. A binding filled with an empty string is no
		 * binding, and the fallback chain of resolveBackingActivityType keeps answering with it, so such a
		 * construction gets no backing type at all rather than the fields of the host.
		 */
		isHostMerged(): boolean
		{
			return !Type.isStringFilled(this.boundActionId);
		},
	},
	watch: {
		propertiesDialogDocumentType(newVal: Array, oldVal: Array): void
		{
			if (!deepEqual(newVal, oldVal))
			{
				void this.init();
			}
		},
	},
	mounted(): void
	{
		this.registerBaseSettingsFormFlush(this.flushPendingChange);
		void this.init();
	},
	unmounted(): void
	{
		this.lastRenderRequestId++;
		this.settingsControlsRequest?.abort();
		this.settingsControlsRequest = null;
		// Unregistered before the flush, so the store never reaches a form that is being torn down.
		// The flush reads the form directly and runs while cleanupFormResources still keeps it.
		this.unregisterBaseSettingsFormFlush(this.flushPendingChange);
		this.unsubscribe();
		try
		{
			// The last edits of the form reach the store instead of dying with the pending debounce.
			this.flushPendingChange();
		}
		catch (error)
		{
			// The teardown below has to run anyway: a failed last commit degrades like a failed flush
			// on the store side.
			console.error(error);
		}
		this.cleanupFormResources();
		this.cancelDebouncedOnChange();
	},
	methods: {
		...brokenLinkFormMethods,
		...mapActions(useNodeSettingsStore, [
			'changeRuleExpression',
			'ensureConditionDocumentType',
			'registerBaseSettingsFormFlush',
			'unregisterBaseSettingsFormFlush',
			'setBaseSettingsFormCheck',
			'reportRequiredFieldsBlock',
		]),

		/**
		 * Tells the store whether anything a person filled in is on screen: the row of the short form
		 * asks that, and only this form can answer it. The fields the server describes as hidden carry
		 * the identity of the node and the defaults of the map - the class of a trigger, the message
		 * type of a notification, the bookkeeping of the panel - so an untouched form is full of values
		 * and none of them is an answer. Only the shown fields are read, and a form whose controls the
		 * server did not describe (the legacy property dialog) reports nothing at all: it knows of no
		 * field of its own, and the row falls back to reading the data.
		 *
		 * A caller that has just read the form hands that read over: serializing the whole form again
		 * here would cost a second pass over it per committed edit, and the debounce of the input is
		 * what commits. Called without an argument the form is read here, for the paths that have no
		 * read of their own (the first answer after a render).
		 */
		reportFilledState(alreadyReadFormData?: Object | null): void
		{
			if (!Type.isArray(this.nodeControls))
			{
				return;
			}

			const shownFields = this.shownFields;
			// Remembered for the whole page: the fields of an activity come from its property map, so a
			// row of the short form can answer for a node whose form it never built (see
			// baseSettingsFieldsMemory).
			baseSettingsFieldsMemory.remember(
				this.resolveBackingActivityType(),
				this.propertiesDialogDocumentType,
				shownFields.length > 0,
			);

			const formData = alreadyReadFormData === undefined
				? this.getFormData()
				: alreadyReadFormData
			;

			this.setBaseSettingsFormCheck(this.construction.id, {
				hasFillableFields: shownFields.length > 0,
				isFilled: formData !== null
					&& shownFields.some((field) => hasFilledFormValue(formData[field.fieldName])),
			});
		},

		isRenderCancelled(requestId: number): boolean
		{
			return this.lastRenderRequestId !== requestId;
		},

		/**
		 * Resolves the backing activity type whose property-dialog the base-settings form renders.
		 * Priority: the construction's node-action binding (actionId) → the persisted
		 * activityData.Type → the owning node's own type. actionId wins so a node-action-backed
		 * base-settings renders that action's fields deterministically instead of the node's.
		 */
		resolveBackingActivityType(): string | null
		{
			return this.boundActionId
				?? this.activityData?.Type
				?? this.block?.activity?.Type
				?? null
			;
		},

		async init(): Promise<void>
		{
			// Own generation of the render before any decision: an early return leaves the request of the
			// previous document type in the air, and only a bumped id keeps its answer off the panel.
			this.lastRenderRequestId++;

			if (!this.isDocumentTypeReady)
			{
				this.status = Status.Empty;
				this.clearForm();
				// Immediate commit: document type not ready means no form data to persist.
				this.commitOnChange();

				return;
			}

			// Determine the backing activity type for the form.
			const backingActivityType = this.resolveBackingActivityType();

			if (!backingActivityType)
			{
				// No backing activity type yet: show empty scaffold without controls.
				this.status = Status.Empty;

				return;
			}

			try
			{
				await this.loadForm(backingActivityType);
				this.subscribeOnBeforeSubmit();
			}
			catch (error)
			{
				this.status = Status.Error;
				console.error(error);
			}
		},

		subscribeOnBeforeSubmit(): void
		{
			this.unsubscribe();
			// The same flush every other reader of the form goes through: what the user never filled
			// is never committed, so the save of the node is not refused over an empty form.
			// The returned flag blocks the save of the node, as for every other subscribed form.
			this.onChangeCallback = async (): Promise<boolean> => {
				// The renderer of the activity adds to what is committed, and it runs only once no field
				// waits for its type.
				if (this.whenControlsFieldsReady)
				{
					await this.whenControlsFieldsReady;
				}

				this.flushPendingChange();
				// Only a form with controls described by the server knows the sign of a field.
				if (Type.isArray(this.nodeControls) && this.blockOnEmptyRequiredFields())
				{
					return true;
				}

				// The one place on the whole path of the form where the channel of the condition document is
				// awaited. Everywhere else the wait belongs to the block of conditions and would only make an
				// edit slower; here the node is about to be assembled into a payload, and the answer that has
				// not landed yet is the one that takes the conditions of the previous entity out of it. The
				// save pays for a round trip of its own anyway, and the event it raises is awaited
				// (EventEmitter.emitAsync), so the wait holds the payload back instead of the typing.
				await this.ensureConditionDocumentType();

				return this.hasActivityFormError();
			};
			EventEmitter.subscribe(EVENT_NAMES.BEFORE_SUBMIT_EVENT, this.onChangeCallback);
		},

		unsubscribe(): void
		{
			if (this.onChangeCallback)
			{
				EventEmitter.unsubscribe(EVENT_NAMES.BEFORE_SUBMIT_EVENT, this.onChangeCallback);
			}
		},

		/**
		 * Client-side checks the activity owns itself, run through the event the ordinary settings panel
		 * raises before it saves (the CRM field-changed trigger checks its tracked fields there). A renderer
		 * refuses the save by raising, and it flags the offending control on its own, so the raise is turned
		 * into the flag this panel blocks a save with and no message box is raised on top of it. The values
		 * are already committed to the store, so the object handed out is a read of the form, not the payload
		 * of the save.
		 */
		hasActivityFormError(): boolean
		{
			const formData = this.getFormData();
			if (formData === null)
			{
				return false;
			}

			try
			{
				EventEmitter.emit(NODE_SETTINGS_SAVING_EVENT, { formData });
			}
			catch
			{
				return true;
			}

			return false;
		},

		/**
		 * The requirement the property map signs a field with (`ValidateRequired`): `Required` is carried by
		 * the fields of every activity and blocks nothing. An untouched form is saved as it was, and a
		 * disabled node is saved with empty fields, as the old dialog saves it. A blocked form tells the
		 * panel which row to lead the user back to.
		 */
		blockOnEmptyRequiredFields(): boolean
		{
			// Every press starts without the frames of the previous one.
			this.clearRequiredFieldErrors();
			const formData = this.getFormData();
			if (formData === null || this.isUntouchedForm(formData) || this.block?.activity?.Activated === 'N')
			{
				return false;
			}

			const emptyFields = this.nodeControls.filter(
				(field) => field.property?.ValidateRequired === true && !hasFilledFormValue(formData[field.fieldName]),
			);
			if (emptyFields.length === 0)
			{
				return false;
			}

			emptyFields.forEach((field) => this.showRequiredFieldError(field));
			this.reportRequiredFieldsBlock({
				constructionId: this.construction.id,
				actionTitle: this.nodeSettings?.title ?? '',
				rulePort: this.targetRulePort ?? null,
			});

			return true;
		},

		/**
		 * The frame and the hint of an empty required field, as the "Create" form shows them
		 * (EditExtendedAction.showRequiredFieldError): the frame is on screen, the hint is there for a screen
		 * reader. A list the field framework draws as radios is one control, so the frame goes on the group.
		 * A list drawn as a dropdown or as chips is framed on its box, and the hint is tied to the control
		 * the person operates in it.
		 */
		showRequiredFieldError(field: Object): void
		{
			const fieldName = CSS.escape(field.fieldName);
			const box = locateFieldBox(this.settingsForm, field.fieldName);
			// A field waiting for its type has nothing but hidden inputs: its wrapper stands on screen instead.
			const target = box
				?? this.settingsForm.querySelector(`[data-testid="bizproc-field-list-${fieldName}"]`)
				?? this.settingsForm.querySelector(
					`[name="${fieldName}"]:not([type="hidden"]), [name="${fieldName}[]"]:not([type="hidden"])`,
				)
				?? this.settingsForm.querySelector(`${PENDING_FIELD_SELECTOR}[data-field-name="${fieldName}"]`)
			;
			if (!target)
			{
				return;
			}

			const alertId = `${this.fieldIdPrefix}-required-error-${this.requiredErrorClears.length}`;
			const alert = Tag.render`
				<div class="node-settings-alert-text" data-role="required-field-error" role="alert" aria-live="assertive"></div>
			`;
			alert.id = alertId;
			alert.textContent = this.getMessage('BIZPROCDESIGNER_EDITOR_REQUIRED_FIELD_ERROR', {
				'#FIELD#': field.property.Name,
			});

			Dom.addClass(target, 'has-error');
			target.after(alert);

			if (box)
			{
				const form = this.settingsForm;
				const control = locateOperableControl(box, field.fieldName);
				if (control)
				{
					markOperableInvalid(control, alertId);
				}

				// The field announces a pick on its hidden input or on its root, so the form hears it and keeps
				// the events of this field only.
				const clearBox = (event: ?Event = null) => {
					if (event && !isFieldEvent(event, box, field.fieldName))
					{
						return;
					}

					Dom.removeClass(box, 'has-error');
					Dom.remove(alert);
					if (control)
					{
						clearOperableInvalid(control);
					}
					Event.unbind(form, 'input', clearBox);
					Event.unbind(form, 'change', clearBox);
				};
				Event.bind(form, 'input', clearBox);
				Event.bind(form, 'change', clearBox);
				this.requiredErrorClears.push(clearBox);

				return;
			}

			// The wrapper of a waiting field holds no control yet: the input of the field drawn into it later
			// reaches the wrapper itself.
			const controls = target.matches('input, select, textarea') || Dom.hasClass(target, LAZY_PLACEHOLDER_CLASS)
				? [target]
				: [...target.querySelectorAll('input, select, textarea')]
			;
			const clear = () => {
				Dom.removeClass(target, 'has-error');
				Dom.remove(alert);
				controls.forEach((control) => {
					Dom.attr(control, { 'aria-invalid': null, 'aria-describedby': null });
					Event.unbind(control, 'input', clear);
					Event.unbind(control, 'change', clear);
				});
				// A field drawn into the waiting wrapper holds the aria of the error by now (onControlsFieldsDrawn).
				target.querySelectorAll(`[aria-describedby="${CSS.escape(alertId)}"]`).forEach((node) => {
					Dom.attr(node, { 'aria-invalid': null, 'aria-describedby': null });
				});
			};
			controls.forEach((control) => {
				Dom.attr(control, { 'aria-invalid': 'true', 'aria-describedby': alertId });
				Event.bind(control, 'input', clear);
				Event.bind(control, 'change', clear);
			});
			this.requiredErrorClears.push(clear);
		},

		clearRequiredFieldErrors(): void
		{
			this.requiredErrorClears.forEach((clear) => clear());
			this.requiredErrorClears = [];
		},

		/**
		 * Cancels any pending debounced onChange invocation.
		 * Called on unmount and before immediate flush.
		 */
		cancelDebouncedOnChange(): void
		{
			if (this.debounceTimer !== undefined)
			{
				clearTimeout(this.debounceTimer);
				this.debounceTimer = undefined;
			}
		},

		/**
		 * Commits the uncommitted edits of the form right away. Registered in the store so that a
		 * reader of the committed values (an action being added inherits them) sees what is on screen,
		 * and used on unmount for the same reason.
		 *
		 * "Uncommitted" is decided by the form content, not by a pending debounce: a legacy BP control
		 * writing into its hidden field programmatically raises no input/change event, so it never
		 * schedules one, and the edit would stay uncommitted for as long as no tracked control is
		 * touched. A pending debounce still commits on its own, as a known edit whose values the
		 * comparison may not tell apart. Committing unconditionally instead would write a fresh
		 * rawActivityData on every read and cost one normalization request per read: the store keys the
		 * normalization by that very object.
		 *
		 * A form left as it was rendered commits nothing at all (isUntouchedForm), so a node whose base
		 * settings the user never opened up stays as unfilled on the server as it looks on screen.
		 */
		flushPendingChange(): void
		{
			const formData = this.getFormData();
			if (formData === null)
			{
				// No form on screen (still loading, or none for this document type): nothing to read
				// from, and the state committed by the form of this construction has to stay.
				return;
			}

			const hasPendingChange = this.debounceTimer !== undefined;
			this.cancelDebouncedOnChange();

			if (this.isUntouchedForm(formData))
			{
				return;
			}

			if (hasPendingChange || !this.isCommittedFormData(formData))
			{
				this.changeRuleExpression(this.construction, { rawActivityData: formData });
			}

			// Not awaited: this flush runs before the node is saved as well, and a wait for the network
			// there would make saving any node slower.
			void this.ensureConditionDocumentType();
			// Reported whether anything was committed or not: the row answers for what is on screen, and
			// a form leaving unchanged still leaves the row its last answer.
			this.reportFilledState(formData);
		},

		/** Whether the form data is already the committed state of the construction. */
		isCommittedFormData(formData: Object): boolean
		{
			const committed = this.construction.expression?.rawActivityData;

			return Type.isPlainObject(committed) && this.isSameFormData(formData, committed);
		},

		/**
		 * Whether the form still shows what the render put on screen and nothing of it has been
		 * committed yet: the settings were opened and left alone, so there is nothing to write. A form
		 * committed anyway hands the server the raw state of an empty activity, and the validation of
		 * that activity refuses to save the node over settings the user never filled.
		 *
		 * The data of the template is left out of this comparison alone: it is none of what the form
		 * shows, so a parameter added in another panel while the form stands open would otherwise make
		 * an untouched form read as edited.
		 */
		isUntouchedForm(formData: Object): boolean
		{
			return (
				!Type.isPlainObject(this.construction.expression?.rawActivityData)
				&& Type.isPlainObject(this.pristineFormData)
				&& this.isSameFormData(withoutTemplateData(formData), withoutTemplateData(this.pristineFormData))
			);
		},

		/**
		 * `id` is left out of the comparison: it falls back to a fresh unique id whenever the form
		 * carries no activity_id, so it would differ on every read, while its meaningful source,
		 * activity_id, is part of the compared form data itself. The dropped legacy fields are left out
		 * for the opposite reason: only the state saved by an earlier build still carries them, and a
		 * node would otherwise read as edited the moment its settings were opened.
		 */
		isSameFormData(formData: Object, other: Object): boolean
		{
			return deepEqual(this.comparableFormData(formData), this.comparableFormData(other));
		},

		comparableFormData(formData: Object): Object
		{
			const comparable = { ...formData, id: null };
			DROPPED_LEGACY_FIELD_NAMES.forEach((fieldName) => {
				delete comparable[fieldName];
			});

			return comparable;
		},

		/**
		 * Synchronously commits form data to the store.
		 * Used both as the direct flush path (BEFORE_SUBMIT) and the debounce target.
		 */
		commitOnChange(): void
		{
			const formData = this.getFormData();

			this.changeRuleExpression(this.construction, { rawActivityData: formData });
			// The document of the condition follows the committed values of this very form (ALG-03), and
			// the wait belongs to the block of conditions, not to the edit being committed here.
			void this.ensureConditionDocumentType();
			this.reportFilledState(formData);
		},

		/**
		 * Scheme the fields of the form are built against: the activity of the form itself plus the sources
		 * of the node, the very set the action form of the same node passes (`EditExtendedAction`). A field
		 * may need to know the nodes that run before this one - a node to restore anonymized data by is such
		 * a field - and the activity alone answers it with nothing.
		 */
		buildCompatibleTemplate(activity: Object): Array<Object>
		{
			return [{
				Type: 'NodeWorkflowActivity',
				Children: [
					activity,
					...this.connectedBlocks.map((block) => block.activity).filter(Boolean),
				],
				Name: 'Template',
			}];
		},

		// A trigger is upgraded server-side against its own node, so its response is not a function of
		// the action type and keeps out of the memory under a null key. The memory answers at all only
		// while the legacy dialog behind an empty response is available, so a hit can never leave the
		// user without a form.
		// Past the memory the ask goes through the cache of the open node: the base settings are
		// re-mounted with every move between the overview and a single rule, and the answer to an
		// identical ask is identical.
		async fetchSettingsControls(activity: Object, compatibleTemplate: Array<Object>): Promise<Object>
		{
			const templateContext = {
				templateId: this.store.templateId ?? 0,
				draftId: this.store.draftId ?? 0,
				...(this.store.documentType ? { authoringDocumentType: this.store.documentType } : {}),
			};
			const memorableType = this.block?.type === BLOCK_TYPES.TRIGGER ? null : activity.Type;
			const remembered = Type.isUndefined(window.rootActivity)
				? null
				: settingsControlsMemory.get(memorableType, this.propertiesDialogDocumentType, templateContext)
			;

			if (remembered)
			{
				return remembered;
			}

			let request = null;
			let settingControls = null;
			try
			{
				settingControls = await settingsFormRequestCache.getNodeSettingsControls(
					{
						documentType: this.propertiesDialogDocumentType,
						activity,
						workflow: {
							workflowParameters: JSON.stringify(this.template?.PARAMETERS ?? {}),
							workflowVariables: JSON.stringify(this.template?.VARIABLES ?? {}),
							workflowTemplate: JSON.stringify(compatibleTemplate),
							workflowConstants: JSON.stringify(this.template?.CONSTANTS ?? {}),
						},
						options: {
							...templateContext,
							hideTitle: true,
							hideEditorComment: true,
						},
					},
					{
						onRequestStart: (xhr) => {
							request = markRaw(xhr);
							this.settingsControlsRequest = request;
						},
					},
					this.store.viewTemplateId,
				);
			}
			finally
			{
				if (this.settingsControlsRequest === request)
				{
					this.settingsControlsRequest = null;
				}
			}
			settingsControlsMemory.remember(
				memorableType,
				this.propertiesDialogDocumentType,
				settingControls,
				templateContext,
			);

			return settingControls;
		},

		/**
		 * The activity the form is built against while the construction has none saved yet.
		 *
		 * A host-merged construction edits the properties of the host node itself, so it starts from
		 * them: the property map of an activity is built against its own properties as the context
		 * (the CRM field-changed trigger hides its Document field by the document the node carries,
		 * and the trigger type is upgraded by the very same key server-side), and an empty context
		 * would offer a choice the node has already made. What of those properties is a state of the
		 * form and what is metadata of the node is answered by toPropertyMapContext alone.
		 * A node-action-backed construction (actionId) renders the fields of that action instead, so
		 * the properties of the host are none of its business.
		 */
		buildFallbackActivity(backingActivityType: string): Object
		{
			// The view of a system template builds a form from the stored node it names, and a
			// host-merged form is the form of the host node itself.
			const isStoredHostForm = this.isHostMerged && (this.store?.viewTemplateId ?? 0) > 0;

			return {
				Name: isStoredHostForm ? this.block.activity.Name : createUniqueId(),
				Type: backingActivityType,
				Activated: 'Y',
				Properties: this.isHostMerged ? toPropertyMapContext(this.block?.activity?.Properties) : {},
			};
		},

		async loadForm(backingActivityType: string): Promise<void>
		{
			const requestId = ++this.lastRenderRequestId;
			// The id is bumped before the abort, so the rejection of the superseded request is dropped
			// by isRenderCancelled instead of being reported to the user as a failure.
			this.settingsControlsRequest?.abort();
			this.settingsControlsRequest = null;
			this.clearForm();
			this.status = Status.Loading;

			try
			{
				const activity = this.activityData ?? this.buildFallbackActivity(backingActivityType);
				const compatibleTemplate = this.buildCompatibleTemplate(activity);
				const settingControls = withoutViewServiceControls(
					await this.fetchSettingsControls(activity, compatibleTemplate),
					this.store?.viewTemplateId,
				);

				if (this.isRenderCancelled(requestId))
				{
					return;
				}

				if (Type.isArray(settingControls?.controls))
				{
					await this.renderNodeControls(settingControls.controls, requestId, activity);
				}
				else
				{
					const { createFormData } = usePropertyDialog();
					const formData = createFormData({
						id: activity.Name,
						documentType: this.propertiesDialogDocumentType,
						activity: backingActivityType,
						workflow: {
							parameters: this.template?.PARAMETERS ?? [],
							variables: this.template?.VARIABLES ?? [],
							template: compatibleTemplate,
							constants: this.template?.CONSTANTS ?? [],
						},
						viewTemplateId: this.store.viewTemplateId,
						options: {
							templateId: this.store.templateId ?? 0,
							draftId: this.store.draftId ?? 0,
							authoringDocumentType: this.store.documentType,
							complexActivityName: this.boundActionId ? this.block?.activity?.Name : undefined,
						},
					});
					formData.append('options[hideTitle]', 'Y');
					formData.append('options[hideEditorComment]', 'Y');
					formData.append('options[isUnifiedEditor]', 'Y');
					await this.renderPropertyDialog(formData, requestId);
				}

				if (this.isRenderCancelled(requestId))
				{
					return;
				}

				this.status = Status.Loaded;
			}
			catch (e)
			{
				if (!this.isRenderCancelled(requestId))
				{
					this.status = Status.Error;
					// Before the throw: an approach waiting for this form has to be let go of, and the
					// throw leaves the method.
					this.reportConstructionFormFailed?.(this.construction.id);
					throw e;
				}
			}
		},

		async renderNodeControls(controls: Array, requestId: number, activity: Object): Promise<void>
		{
			this.nodeControls = prepareSettingsControls(controls, {
				// A form seeded with the properties of the host (buildFallbackActivity) shows a saved state
				// and not a new one, so a value the user left empty stays empty instead of being filled
				// with the default of the map and written back on the host. Only a form with nothing to
				// show at all - no saved activityData and nothing inherited - starts from the defaults.
				shouldSeedDefaults: () => {
					return !this.activityData && Object.keys(activity.Properties ?? {}).length === 0;
				},
			});

			// The release of the previous render belongs to that render and is spent before the next one
			// starts.
			this.releaseControlsRender?.();
			this.releaseControlsRender = null;
			this.controlsRenderContext = null;

			// Nothing for the engine to draw: a set that is hidden through and through is submitted by
			// the hidden inputs of the template, an empty one has nothing to submit at all, and the entry
			// of the slice waits for the lazy load of the framework before anything else - the panel would
			// stand under its loading indicator for the length of that load, for zero controls. The empty
			// map is what the slice answers for an empty collection too (`{}` - "nothing to fill in", as
			// against `null` of a cancelled render), so the guard of the template reads it the same way,
			// and there is no render to release.
			// The slice also builds the renderer of the activity, so skipping it leaves `rendererInstance`
			// null: neither the `afterFormRender()` hook of the renderer nor the `onBlocksReady`
			// announcement that follows it runs, and a hidden `custom` field gets no node of its own
			// either. A node with nothing to fill in leaves the renderer nothing to draw over.
			// With the feature off there is nothing to wait out - the loader answers without loading the
			// framework at all - so the panel hands the empty set over the way it always has.
			if (
				this.nodeControls.every((field) => field.property?.Hidden)
				&& useFeature().isFeatureAvailable(FeatureCode.fieldsFramework)
			)
			{
				this.renderedControlsMap = {};

				await this.$nextTick();

				if (!this.isRenderCancelled(requestId))
				{
					this.onControlsRenderFinished();
				}

				return;
			}

			// One context for both points of insertion of a field: the value constructor collects its
			// sources over it, and the old value selector opens over it.
			const getNodeContext = () => this.buildNodeContext();

			// With nothing to wait out the slice comes to its tick before the map below is assigned, and a
			// tick taken then flushes without the `<form v-if>` that the tail reads. The tail waits for the
			// assignment instead: the assignment queues the flush of the template ahead of the tail.
			let isMapAssigned = false;
			let resolveMapAssigned = () => {};
			const whenMapAssigned = new Promise((resolve) => {
				resolveMapAssigned = resolve;
			});

			const controlsRenderAbort = markRaw(new AbortController());
			this.controlsRenderAbort = controlsRenderAbort;
			this.hasUserInput = false;

			const render = await startSettingsControlsRenderAsync({
				documentType: this.propertiesDialogDocumentType,
				fields: this.nodeControls,
				sourcesProvider: createSourcesProvider(getNodeContext),
				selectionProvider: new ValueSelectorProvider(getNodeContext),
				// A hidden control is kept among the fields and submitted by an `<input type="hidden">` of
				// the template (MessageType=4 and its like travel back that way), so the engine is not
				// asked for an async control that would never be shown.
				skipHiddenControls: true,
				isRenderCancelled: () => this.isRenderCancelled(requestId),
				signal: controlsRenderAbort.signal,
				resolveRendererType: () => this.resolveBackingActivityType(),
				renderCustomControl: (field: Object, customRenderers: Object) => {
					return this.customControlMounts.render(field, customRenderers);
				},
				onRendererCreated: (instance: Object) => {
					this.rendererInstance = instance;
				},
				guardForeignEvent: true,
				awaitRendererControls: true,
				awaitNextTick: () => {
					if (isMapAssigned)
					{
						return this.$nextTick();
					}

					return whenMapAssigned;
				},
				onRenderFinished: () => this.onControlsRenderFinished(),
				onFieldsDrawn: (nodes: Array<HTMLElement>) => this.onControlsFieldsDrawn(nodes),
				onFieldsReady: () => this.onControlsFieldsReady(),
				resolveOnRelease: false,
			});

			this.releaseControlsRender = render.release;
			this.whenControlsFieldsReady = render.whenFieldsReady;
			void render.whenFieldsReady.then(() => {
				if (this.whenControlsFieldsReady === render.whenFieldsReady)
				{
					this.whenControlsFieldsReady = null;
				}
			});
			// Raw: the renderer gets the very context of the render, not a reactive proxy over it.
			this.controlsRenderContext = render.renderContext ? markRaw(render.renderContext) : null;
			// Including null of a cancelled render: the guard of the template on the map has to stay closed.
			this.renderedControlsMap = render.controls;
			isMapAssigned = true;
			resolveMapAssigned();

			await render.whenFinished;
			// The store of the setup: past the await there is no component to resolve a store through.
			const diagram = this.store;
			// Only a node inside a template block declares its inputs; a canvas without blocks has no such node.
			const definitionId = diagram.nodeDefinitionIdOf?.(this.block?.id) ?? null;
			if (definitionId && !this.isRenderCancelled(requestId) && !diagram.isWriteLocked)
			{
				const unmount = mountInputShortcuts(
					this.nodeControls,
					render,
					definitionId,
					() => !this.isRenderCancelled(requestId) && !diagram.isWriteLocked,
					this.makeSnapshot,
					{ activityName: this.block?.activity?.Name },
				);
				this.releaseControlsRender = () => {
					unmount();
					render.release();
				};
			}
		},

		/**
		 * The tail of a render: what runs once the render is known not to be superseded. The slice decides
		 * when it runs, the form decides what it is.
		 */
		onControlsRenderFinished(): void
		{
			// Mounted before the form is read: the inputs of a component are part of its pristine state.
			this.customControlMounts.mount();
			// A field still waiting for its type holds the renderer back until nothing waits
			// (onControlsFieldsReady), and the form opens without it.
			this.isRendererDeferred = Boolean(this.$refs.settingsForm?.querySelector(PENDING_FIELD_SELECTOR));
			if (!this.isRendererDeferred)
			{
				this.runAfterFormRender();
			}
			this.setRenderedForm(this.$refs.settingsForm);
			// The first answer of the form: a node whose settings are still empty is read as empty before
			// anything is touched, and a saved one as filled.
			this.reportFilledState();
		},

		/**
		 * The fields of one wave drawn after the opening: the same pass over them the opening made over
		 * the form, and the pristine state takes them in.
		 */
		onControlsFieldsDrawn(nodes: Array<HTMLElement>): void
		{
			const nodeContext = this.buildNodeContext();
			nodes.forEach((node: HTMLElement) => {
				mountExpressionBuilders(node, nodeContext);
				// The error of an empty required field put on the wrapper while the field waited.
				moveFieldErrorToDrawnControl(node);
			});
			this.refreshPristineFormData();
		},

		/**
		 * No field of the form waits for its type any more: the renderer the tail held back reads them all.
		 */
		onControlsFieldsReady(): void
		{
			if (!this.isRendererDeferred)
			{
				return;
			}

			this.isRendererDeferred = false;
			// The form is open and may already be edited: what the renderer itself raises is not an edit.
			this.isRunningAfterFormRender = true;
			try
			{
				this.runAfterFormRender();
			}
			finally
			{
				this.isRunningAfterFormRender = false;
			}
			this.refreshPristineFormData();
			this.reportFilledState();
		},

		/**
		 * The code of the form changes it after the opening - a field drawn late, the answer of the server
		 * for it, the renderer of the activity - and an untouched form stays untouched over that.
		 */
		refreshPristineFormData(): void
		{
			if (this.settingsForm && !this.hasUserInput)
			{
				this.pristineFormData = this.getFormData();
			}
		},

		shouldShowRequiredMark(field: Object): boolean
		{
			return (
				isRequiredField(field)
				&& !field?.property?.Hidden
				&& this.shouldShowFieldLabel(field)
			);
		},

		shouldShowFieldLabel(field: Object): boolean
		{
			return hasVisibleFieldLabel(field);
		},

		getFieldLabelId(field: Object): ?string
		{
			return this.shouldShowFieldLabel(field) ? `${this.fieldIdPrefix}-label-${field.fieldName}` : null;
		},

		// Name for the group of a field whose visible label is withheld (`ShowFieldLabel: false`, a control
		// signing itself). The heading such a control prints belongs to a foreign extension and carries no
		// id, so `aria-labelledby` has nothing to point at - the name is taken from the very `property.Name`
		// that heading is built from. Mutually exclusive with `getFieldLabelId()`.
		getFieldGroupLabel(field: Object): ?string
		{
			return !this.shouldShowFieldLabel(field) && Type.isStringFilled(field?.property?.Name)
				? field.property.Name
				: null
			;
		},

		async renderPropertyDialog(formData: FormData, requestId: number): Promise<void>
		{
			const { renderPropertyDialog } = usePropertyDialog();
			const request = markRaw(new AbortController());
			this.settingsControlsRequest = request;
			let form = null;
			try
			{
				form = await renderPropertyDialog(
					this.$refs.contentContainer,
					formData,
					this.store.isWriteLocked,
					request.signal,
					this.store.isReadOnlySurface,
				);
			}
			finally
			{
				if (this.settingsControlsRequest === request)
				{
					this.settingsControlsRequest = null;
				}
			}

			if (form && !this.isRenderCancelled(requestId))
			{
				// The warning the dialog sent gives its references away and goes: the template draws the
				// warning of the panel over the markup of the dialog, where the same ones are pressable.
				this.legacyBrokenLinks = takeLegacyBrokenLinkItems(form);
				this.setRenderedForm(form);
			}
		},

		/**
		 * Hands the rendered form to the renderer of the activity, together with the controls it was built
		 * from: a renderer reads the settings of a field there (the required-value message of the CRM
		 * field-changed trigger among them), so the map is passed exactly as the ordinary settings panel
		 * passes it. The service controls of the panel - title and comment - are not among them: the form
		 * is requested without them.
		 *
		 * Once the hook is done the blocks of the diagram are announced on the global bus, the very contract
		 * of the ordinary settings panel: the forms of the storage nodes and the storage selector build
		 * their own blocks inside `afterFormRender` and subscribe to that event to read the nodes of the
		 * canvas. The announcement is not awaited - readiness of the form does not wait on subscribers.
		 */
		runAfterFormRender(): void
		{
			if (!this.rendererInstance?.afterFormRender)
			{
				return;
			}

			const activityFields = {};
			(this.nodeControls ?? []).forEach((field) => {
				if (field.fieldName)
				{
					activityFields[field.fieldName] = field;
				}
			});

			// The context goes as the third argument on the framework branch only: the legacy branch keeps
			// the call of two arguments it always had.
			const contextArgs = this.controlsRenderContext ? [this.controlsRenderContext] : [];
			const afterFormRender = this.rendererInstance.afterFormRender(
				this.$refs.settingsForm,
				activityFields,
				...contextArgs,
			);

			Promise.resolve(afterFormRender)
				.then(() => {
					// Emitted for a superseded render too: its one-shot subscription is already registered and
					// only gets spent here, on the blocks of its own form, instead of on the next node.
					EventEmitter.emit('BX.Bizproc.CommonNodeSettings:onBlocksReady', {
						blocks: this.store.blocks,
					});
				})
				.catch((error) => {
					console.error(error);
				});
		},

		/**
		 * Single entry point for every branch that puts a form on screen: the passes below are DOM
		 * post-processing over the rendered controls, so there is nothing to run them on earlier.
		 */
		setRenderedForm(form: HTMLFormElement | null): void
		{
			this.settingsForm = form;
			this.mountFormExpressionBuilders();
			this.syncDeletedProjectFields();
			this.pristineFormData = this.getFormData();
			this.registerBrokenLinkForm();
		},

		/**
		 * The node context both entry points of a field read: the value-insert button of the legacy
		 * control (onFormClick) and the expression builder mounted next to it. One reader for the two,
		 * so the sources they offer cannot drift apart.
		 */
		buildNodeContext(): Object
		{
			return {
				block: this.block,
				portId: this.targetRulePortId,
				connectedBlocks: this.connectedBlocks,
				sourceContext: this.connectedBlocksContext.sourceContext,
			};
		},

		mountFormExpressionBuilders(): void
		{
			mountExpressionBuilders(this.settingsForm, this.buildNodeContext());
		},

		clearForm(): void
		{
			this.cleanupFormResources();
			this.renderedControlsMap = null;
			this.nodeControls = null;
			// The references belong to the markup that is going away. Emptied here and not on a closing:
			// a warning closed by the user comes back with the references of the next load, and that is
			// what tells the two apart.
			this.legacyBrokenLinks = [];

			if (this.$refs.contentContainer)
			{
				this.$refs.contentContainer.innerHTML = '';
			}
		},

		cleanupFormResources(): void
		{
			// The single point both ways out of a form go through: the reload of clearForm and the
			// teardown of unmounted.
			this.unregisterBrokenLinkForm?.();
			this.unregisterBrokenLinkForm = null;
			closeExpressionBuilder();
			unmountFormVeneers(this.$refs.contentContainer);
			this.controlsRenderAbort?.abort();
			this.controlsRenderAbort = null;
			this.releaseControlsRender?.();
			this.releaseControlsRender = null;
			this.controlsRenderContext = null;
			this.customControlMounts.unmount();
			this.disconnectProjectFieldStateObservers();
			this.clearRequiredFieldErrors();
			if (this.rendererInstance && Type.isFunction(this.rendererInstance.destroy))
			{
				this.rendererInstance.destroy();
			}

			this.rendererInstance = null;
			this.settingsForm = null;
		},

		getFormData(): Object | null
		{
			return this.extractFormData(this.settingsForm);
		},

		/**
		 * Debounced handler for form input/change events (300 ms).
		 * Prevents a full form scan + Pinia write on every keystroke.
		 * Before submit, BEFORE_SUBMIT_EVENT flushes via commitOnChange() synchronously.
		 */
		onChange(): void
		{
			if (this.isRunningAfterFormRender)
			{
				return;
			}

			this.hasUserInput = true;
			this.cancelDebouncedOnChange();
			this.debounceTimer = setTimeout(() => {
				this.debounceTimer = undefined;
				this.commitOnChange();
			}, 300);
		},

		extractFormData(form: HTMLFormElement | null): Object | null
		{
			if (!form)
			{
				return null;
			}

			const formData = ajax.prepareForm(form).data;

			return {
				...formData,
				// The class of the node is not chosen here: the editor sends back the one the node carries,
				// and the server replaces it only by the upgrade the owner module declares for it.
				activityType: this.resolveBackingActivityType() ?? '',
				templateId: this.store?.templateId ?? 0,
				draftId: this.store?.draftId ?? 0,
				authoringDocumentType: this.store?.documentType,
				documentType: this.propertiesDialogDocumentType,
				id: Type.isStringFilled(formData.activity_id) ? formData.activity_id : createUniqueId(),
				// The sources the legacy dialog of the activity resolves its values against, in the very
				// shape the ordinary settings panel submits them (CommonNodeSettingsForm.submitForm).
				arWorkflowParameters: JSON.stringify(this.template?.PARAMETERS ?? {}),
				arWorkflowVariables: JSON.stringify(this.template?.VARIABLES ?? {}),
				arWorkflowConstants: JSON.stringify(this.template?.CONSTANTS ?? {}),
			};
		},

		onFormClick(event: MouseEvent): void
		{
			// The handler sits on the whole form, and the context of the node walks its ancestors and the
			// constructions of the rule card: build it for a selector click only.
			if (!isBpSelectorButtonTarget(event.target))
			{
				return;
			}

			handleBpSelectorButtonClick(event, {
				...this.buildNodeContext(),
				form: this.settingsForm,
				store: this.store,
				onChange: () => this.onChange(),
			});
		},
	},
	template: `
		<div
			class="editor-chart-node-settings-edit-base-settings"
			:data-test-id="$testId('complexNodeRuleSettingsBaseSettings')"
		>
			<div class="editor-chart-node-settings-edit-base-settings__content node-settings-panel">
				<!-- Live region: announces loading/error status changes to screen readers -->
				<div
					class="editor-chart-node-settings-edit-base-settings__status"
					:class="{ '--loading': status === Status.Loading, '--with-form': renderedControlsMap }"
					aria-live="polite"
				>
					<Loader v-if="status === Status.Loading" />
					<div
						v-if="status === Status.Error"
						class="editor-chart-node-settings-edit-base-settings__error"
						:data-test-id="$testId('complexNodeRuleSettingsBaseSettingsError')"
					>
						{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_BASE_SETTINGS_LOAD_ERROR') }}
					</div>
				</div>
				<form
					v-if="renderedControlsMap"
					id="form-settings-base-settings"
					ref="settingsForm"
					:data-test-id="$testId('complexNodeRuleSettingsBaseSettingsForm')"
					@click.capture="onFormClick"
					v-form-input-tracker="onChange"
				>
					<!-- A node the panel serves may carry nothing but service properties: the form then holds
					only their hidden inputs, which the save still round-trips, and says out loud that there
					is nothing to fill in instead of showing an area with no fields in it -->
					<div
						v-if="hasNoFillableFields"
						class="editor-chart-node-settings-edit-base-settings__no-fields"
						:data-test-id="$testId('complexNodeRuleSettingsBaseSettingsNoFields')"
					>
						{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_BASE_SETTINGS_NO_FIELDS') }}
					</div>
					<template v-for="field in nodeControls" :key="field.fieldName">
						<!-- Hidden fields: submit their default/current value but render no visible control -->
						<input
							v-if="field.property.Hidden"
							type="hidden"
							:name="field.fieldName"
							:value="field.value ?? ''"
						/>
						<!-- Visible fields: label + async BP control + optional caption below (mockup 935:29673).
							The legacy control renders asynchronously, so the row is exposed as a named
							group instead of a direct label/control link. -->
						<div
							v-else
							class="node-settings-edit-box"
							:id="'row_' + field.fieldName"
							role="group"
							:aria-labelledby="getFieldLabelId(field)"
							:aria-label="getFieldGroupLabel(field)"
							:aria-describedby="fieldDescribedByMap[field.fieldName]"
						>
							<div
								v-if="shouldShowFieldLabel(field)"
								class="edit-action-expression-form__label editor-chart-node-settings-edit-base-settings__field-label"
								:class="{
									'--required': shouldShowRequiredMark(field) && !isDeletedProjectSelected(field),
									'--project-deleted': isDeletedProjectSelected(field),
									'--with-hint': Boolean(fieldHintNodes[field.fieldName]),
								}"
								:id="fieldIdPrefix + '-label-' + field.fieldName"
								data-role="project-field-caption"
							>
								<span>{{ field.property.Name }}</span>
								<span
									v-if="isDeletedProjectSelected(field) && shouldShowRequiredMark(field)"
									class="node-settings-edit-caption-required"
								>*</span>
								<span
									v-if="isDeletedProjectSelected(field)"
									class="node-settings-project-warning"
									:title="getProjectDeletedHint()"
									:aria-label="getProjectDeletedHint()"
									role="img"
									data-test-id="bizproc-node-settings-project-deleted-warning"
								>
									<BIcon
										:name="iconSet.ALERT_ACCENT"
										:size="16"
										color="var(--ui-color-accent-main-warning)"
									/>
								</span>
							</div>
							<span
								v-if="fieldHintNodes[field.fieldName]"
								class="editor-chart-node-settings-edit-base-settings__field-hint"
								v-bx-control="fieldHintNodes[field.fieldName]"
							></span>
							<div class="field-row" v-bx-control="renderedControlsMap[field.controlId]"></div>
							<div
								v-if="field.property.Description"
								class="editor-chart-node-settings-edit-base-settings__field-description"
								:id="fieldIdPrefix + '-description-' + field.fieldName"
							>
								{{ field.property.Description }}
							</div>
							<div
								v-if="field.property.Warning"
								class="editor-chart-node-settings-edit-base-settings__field-warning"
								:id="fieldIdPrefix + '-warning-' + field.fieldName"
								data-test-id="bizproc-node-settings-field-warning"
							>
								<BIcon
									:name="iconSet.ALERT_ACCENT"
									:size="16"
									color="var(--ui-color-accent-main-warning)"
									aria-hidden="true"
								/>
								<span>{{ field.property.Warning }}</span>
							</div>
						</div>
					</template>
				</form>
				<!-- Rendered together with the Loader (as in edit-extended-action): the legacy
					fallback of loadForm() writes into contentContainer while status is Loading,
					so the ref must exist during the whole load. The warning stands over the markup
					of the dialog and not inside it: the old one stood first in it anyway. -->
				<template v-else>
					<ConstructionFormBrokenLinks
						:constructionId="construction.id"
						:items="legacyBrokenLinks"
					/>
					<div
						@click.capture="onFormClick"
						v-form-input-tracker="onChange"
						ref="contentContainer"
					></div>
				</template>
			</div>
		</div>
	`,
};

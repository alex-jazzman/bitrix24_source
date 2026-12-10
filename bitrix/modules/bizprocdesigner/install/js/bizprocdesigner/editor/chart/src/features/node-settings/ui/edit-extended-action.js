import { Type, ajax, Event, Loc, Dom, Tag, Text, Runtime } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { ref, inject, markRaw } from 'ui.vue3';
import { useHistory } from 'bizprocdesigner.block-diagram';
import { mapActions, mapState } from 'ui.vue3.pinia';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

import { diagramStore } from '../../../entities/blocks';
import {
	useNodeSettingsStore,
	getConnectedBlocksContextForConstruction,
	resolveRuleCollection,
	evaluateActionExpressionDocumentType,
	settingsFormRequestCache,
	type ActionDictEntry,
} from '../../../entities/node-settings';
import { CONSTRUCTION_TYPES, EVENT_NAMES } from '../../../entities/node-settings/constants/index';
import {
	CorrectDocumentTypeLength,
	resolvePropertyDialogDocumentType,
} from '../../../entities/node-settings/utils/property-dialog-document-type';
import {
	complexNodeApi,
	PORTLESS_RULES_KEY,
	type RelationPackageEntry,
	type RelationSource,
} from '../../../entities/node-settings/api';
import {
	TITLE_FIELD_NAME,
	PROPERTY_TYPES,
	EVALUATION_STAGE,
	RELATION_PACKAGE_SETTINGS_KEY,
	RELATION_PACKAGE_ROLES,
} from '../../../shared/constants';
import { usePropertyDialog } from '../../../shared/composables';
import { type ActivityData, type Block, type SettingsControls } from '../../../shared/types';
import { Loader, type BrokenLinksNoticeItem } from '../../../shared/ui';
import {
	clearOperableInvalid,
	createUniqueId,
	deepEqual,
	hasVisibleFieldLabel,
	isFieldEvent,
	isOperableControl,
	isRequiredField,
	locateFieldBox,
	locateOperableControl,
	markOperableInvalid,
	moveFieldErrorToDrawnControl,
	prepareSettingsControls,
	settingsControlsMemory,
	startSettingsControlsRenderAsync,
} from '../../../shared/utils';
import { BxControl } from '../../../shared/directives';
import { TestRunNodeSection } from '../../test-run';
import {
	ConstructionFormBrokenLinks,
	takeLegacyBrokenLinkItems,
} from './construction-form-broken-links/construction-form-broken-links';
import { FormInputTracker } from '../directives/form-input-tracker';
import { mountInputShortcuts } from '../../template-blocks/declare-input.ts';
import { handleBpSelectorButtonClick } from '../utils/bp-selector-button';
import {
	closeExpressionBuilder,
	createSourcesProvider,
	mountExpressionBuilders,
} from '../utils/expression-builder-mount';
import { ValueSelectorProvider } from '../utils/value-selector-provider';
import { brokenLinkFormMethods } from '../utils/broken-link-form-methods';
import { DeletedProjectFieldStateMixin } from '../utils/deleted-project-field-state-mixin';
import { unmountFormVeneers } from '../utils/readable-expressions-veneer';
import {
	fillEmptyFields,
	snapshotValues,
	isFieldEmpty,
	setFieldValue,
	locateField,
	locateValueTarget,
} from '../utils/autofill-form';

import './edit-extended-action.css';

type StatusType = $Values<Status>;
const Status: { [string]: StatusType } = Object.freeze({
	Loading: 'loading',
	Loaded: 'loaded',
	Error: 'error',
});

type NodeControlProperty = {
	Name: string,
	Type: string,
	Required?: boolean,
	Hidden?: boolean,
	FieldName?: string,
	Default?: any,
	CustomType?: string,
	Options?: Object,
	Settings?: Object,
};

type RawNodeControl = {
	property: NodeControlProperty,
	value: any,
};

type NodeControl = {
	property: NodeControlProperty,
	value: any,
	fieldName: string | null,
	controlId: string | null,
};

type RenderedControlsMap = { [controlId: string]: HTMLElement };

type CustomRenderers = { [customType: string]: (field: NodeControl) => HTMLElement };

type RendererInstance = {
	getControlRenderers?: () => CustomRenderers,
	afterFormRender?: (form: HTMLFormElement) => void,
	destroy?: () => void,
};

type ExtractedFormData = {
	activityType: string,
	documentType: Array<string>,
	id: string,
	[key: string]: any,
};

// Diagram edits can arrive in bursts (multi-edge changes); recompute autofill once per burst.
const RELATION_RECOMPUTE_DEBOUNCE_MS = 300;

/**
 * The descriptions of the fields the form draws, by field name: the emptiness of a "list" field depends on
 * them (isFieldEmpty). Null for a form with no controls metadata (the legacy dialog).
 */
function getAutofillFieldProperties(nodeControls: ?Array<NodeControl>): ?Object
{
	if (!nodeControls)
	{
		return null;
	}

	return Object.fromEntries(
		nodeControls
			.filter(({ fieldName }) => Type.isStringFilled(fieldName))
			.map(({ fieldName, property }) => [fieldName, property]),
	);
}

// The wrapper the field framework stands in place of a field whose type has not arrived yet, while the
// field waits: it holds nothing but the hidden inputs of the value.
const PENDING_FIELD_SELECTOR = '.bizproc-fields-lazy-placeholder[aria-busy]';

function restoreAutofillSnapshotValues(context: Object, snapshot: Object): void
{
	fillEmptyFields(
		context.settingsForm,
		snapshot.values,
		null,
		context.writeFieldValue,
		getAutofillFieldProperties(context.nodeControls),
	);
	const restoredAuto = snapshot.auto ?? [];
	context.store.setAutoFilledFields(context.block.id, context.construction.id, restoredAuto);
	context.rememberAutoFilledValues(restoredAuto);
}

// Stands in the record (autoFilledValues) for a field the user has typed in: it can never equal what
// the control carries, so a field left with the very expression autofill wrote still counts as edited
// by hand (AC-04). A value autofill owns is always a string, so the two never collide.
const MANUAL_EDIT = Symbol('manual edit');

// Identity of an inline error: the field it flags plus everything its message is built from. Two
// errors sharing a key render the same alert, which is what lets a pass keep the one already shown.
const requiredFieldErrorKey = (
	{ fieldCode, name, conflictCode }: { fieldCode: string, name: string, conflictCode: ?string },
): string => {
	return JSON.stringify([fieldCode, name, conflictCode ?? null]);
};

// The message of a conflict names no field: the hint stands beside the control it is about and is tied
// to it by aria-describedby, while a "Create" form of the legacy property dialog publishes no title to
// name the field by at all - the code of the field is all that would be left, and it says nothing.
const CONFLICT_MESSAGE_KEYS = {
	ambiguous_source: 'BIZPROCDESIGNER_EDITOR_AUTOFILL_CONFLICT_AMBIGUOUS_SOURCE',
	target_not_empty: 'BIZPROCDESIGNER_EDITOR_AUTOFILL_CONFLICT_TARGET_NOT_EMPTY',
};

/**
 * The test id of an inline alert: what the message is about and the field it flags. A conflict of the
 * autofill and an empty required field share the alert node, so an e2e scenario tells them apart by
 * this id instead of by the text of the message.
 */
const requiredFieldAlertTestId = (
	{ fieldCode, conflictCode }: { fieldCode: string, conflictCode: ?string },
): string => {
	const kind = conflictCode
		? `autofill-conflict-${conflictCode.replaceAll('_', '-')}`
		: 'required-field-error'
	;

	return `bizprocdesigner-${kind}-${fieldCode}`;
};

/**
 * The control an inline error is put next to: a conflict flags the control that carries the expression
 * autofill writes into, an empty required field flags the field itself. A field the form renders no
 * control for has none — the save stays blocked and the row announces it, but there is nowhere in the
 * form to show the message. A list field drawn as a dropdown or as chips is flagged on its box: the
 * dropdown keeps its value in a hidden input, and empty chips have no named control at all. A conflict
 * at chips without an expression control is flagged on the box of the chips too, whatever they hold:
 * the hidden inputs of the picked values come and go with every pick.
 */
const locateErrorInput = (
	form: ?HTMLFormElement,
	{ fieldCode, conflictCode }: { fieldCode: string, conflictCode: ?string },
): HTMLElement | null => {
	if (!form)
	{
		return null;
	}

	const name = CSS.escape(fieldCode);
	const input = conflictCode
		? (
			form.querySelector(`[name="${name}_text"]`)
			?? form.querySelector(`[data-testid="bizproc-field-chips-${name}"]`)
			?? locateField(form, fieldCode)
		)
		: (locateFieldBox(form, fieldCode) ?? locateField(form, fieldCode))
	;

	// The hidden input of a waiting field has no box: the wrapper stands on screen in place of the field.
	return input?.closest(PENDING_FIELD_SELECTOR) ?? input ?? null;
};

/**
 * The control an inline error is announced on and focused. A field of bizproc.fields may keep its value
 * in a hidden input (the user selector does), which is outside the accessibility tree and takes no focus;
 * the error then goes to the first displayed control inside the node the framework marks as the one the
 * person operates. The display is read off the node itself rather than off its layout, so a form hidden
 * together with its collapsed row still picks the same control. A list field marks that control with the
 * sign of bizproc.fields; the box of empty chips has none until the widget mounts its add button.
 */
const locateOperatedControl = (form: HTMLFormElement, fieldCode: string, input: HTMLElement): HTMLElement | null => {
	const isBox = input === locateFieldBox(form, fieldCode);
	if (!isBox && input.type !== 'hidden')
	{
		return input;
	}

	const operable = locateOperableControl(form, fieldCode);
	if (operable || isBox)
	{
		return operable;
	}

	const controls = form.querySelectorAll(
		`[data-testid="bizproc-field-control-${CSS.escape(fieldCode)}"] :is(input:not([type="hidden"]), textarea, select, button)`,
	);

	return [...controls].find((control) => getComputedStyle(control).display !== 'none') ?? input;
};

const unmarkOperatedControl = (control: ?HTMLElement): void => {
	if (isOperableControl(control))
	{
		clearOperableInvalid(control);
	}
	else if (control)
	{
		Dom.attr(control, { 'aria-invalid': null, 'aria-describedby': null });
	}
};

/**
 * The title a message names a field by — the one its control was rendered with. A field the form
 * renders no control for keeps its code: there is nothing else to name it by.
 */
const resolveFieldName = (controls: ?Array<Object>, fieldCode: string): string => {
	const control = (controls ?? []).find((field) => field.fieldName === fieldCode);

	return Type.isStringFilled(control?.property?.Name) ? control.property.Name : fieldCode;
};

type RelationPackageMarker = {
	role?: string,
	fieldId?: string,
	targetDocumentType?: Array<string>,
	required?: boolean,
};

const getRelationPackageMarker = (property: Object): ?RelationPackageMarker => {
	const marker = property?.Settings?.[RELATION_PACKAGE_SETTINGS_KEY];

	return Type.isPlainObject(marker) ? marker : null;
};

const isDocumentRelationProperty = (property: Object): boolean => {
	return property.Type === PROPERTY_TYPES.DOCUMENT && Type.isArrayFilled(property.Default);
};

const isSourceDocumentRelationProperty = (property: Object): boolean => {
	return isDocumentRelationProperty(property)
		&& getRelationPackageMarker(property)?.role === RELATION_PACKAGE_ROLES.SOURCE_DOCUMENT
	;
};

const collectRelationPackage = (returnProperties: Array<Object>): Array<RelationPackageEntry> => {
	const packageEntries: Array<RelationPackageEntry> = [];

	returnProperties.forEach((property: Object) => {
		const marker = getRelationPackageMarker(property);
		if (marker?.role !== RELATION_PACKAGE_ROLES.TARGET_FIELD)
		{
			return;
		}

		packageEntries.push({
			id: property.Id,
			fieldId: marker.fieldId,
			targetDocumentType: marker.targetDocumentType,
			...(Type.isBoolean(marker.required) ? { required: marker.required } : {}),
		});
	});

	return packageEntries;
};

/** The renderer of the activity over the rendered form, with the controls it was built from. */
function callAfterFormRender(form: Object): void
{
	if (!form.rendererInstance?.afterFormRender)
	{
		return;
	}

	const activityFields = {};
	(form.nodeControls ?? []).forEach((field) => {
		if (field.fieldName)
		{
			activityFields[field.fieldName] = field;
		}
	});
	form.rendererInstance.afterFormRender(form.$refs.settingsForm, activityFields);
}

function buildCompatibleTemplate(context: Object, activity: ActivityData): Array<Object>
{
	const template = [{ Type: 'NodeWorkflowActivity', Children: [], Name: 'Template' }];
	if (context.block?.activity)
	{
		template[0].Children.push({ ...context.block.activity, Children: [] });
	}
	template[0].Children.push(activity, ...context.connectedBlocks.map((block) => block.activity));

	return template;
}

function getActivityForForm(context: Object): ActivityData
{
	let activity: ActivityData = context.activityData;
	if (context.actionId?.toLowerCase() === 'crmcreatedynamicactivity')
	{
		activity = context.getCurrentDynamicActivity();
	}

	if (!activity)
	{
		const defaultProps = Type.isPlainObject(context.action?.properties)
			? { ...context.action.properties }
			: {}
		;

		activity = {
			Name: createUniqueId(),
			Type: context.actionId,
			Activated: 'Y',
			Properties: {
				Title: context.action?.title ?? '',
				...defaultProps,
			},
		};
	}

	return activity;
}

// @vue/component
export const EditExtendedAction = {
	name: 'edit-extended-action',
	components: { BIcon, ConstructionFormBrokenLinks, Loader, TestRunNodeSection },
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
		/** @type Construction */
		construction: {
			type: Object,
			required: true,
		},
		actionId: {
			type: String,
			required: true,
		},
		actionMeta: {
			type: [Object, null],
			required: false,
			default: null,
		},
		/** @type DiagramTemplate | null */
		template: {
			type: [Object, null],
			required: true,
		},
		documentType: {
			type: Array,
			required: true,
		},
		/** @type ActivityData | null */
		activityData: {
			type: [Object, null],
			required: false,
			default: null,
		},
		selectedDocument: {
			type: [String, null],
			required: false,
			default: null,
		},
		ruleCard: {
			type: [Object, null],
			required: false,
			default: null,
		},
		/**
		 * @type Port | PortlessRule
		 * Rule of the row this action form belongs to. Without it the form works on the single rule the
		 * panel shows: only the all-rules mode has no single one, and there every row names its own.
		 */
		rulePort: {
			type: [Object, null],
			default: null,
		},
		/**
		 * Whether this form is the structural block of the general settings of its input and not an
		 * action the user added: such a block comes with the input itself, so the form is on screen
		 * before anybody asked for it and stays as its record has it until a real edit.
		 */
		isBaseSettings: {
			type: Boolean,
			default: false,
		},
	},
	setup(): {
		iconSet: typeof Outline;
		store: diagramStore;
		isActionFormLoading: { value: boolean };
		isActionFormSubmitReady: { value: boolean };
		makeSnapshot: () => Promise<void>;
		}
	{
		const store: diagramStore = diagramStore();
		const isActionFormLoading = inject('isActionFormLoading', ref(false));
		// Tells the row of the action whether this form answers the pre-save check of the required
		// fields: it does so from the subscription on, and the row answers for it until then.
		const isActionFormSubmitReady = inject('isActionFormSubmitReady', ref(false));

		const { makeSnapshot } = useHistory();

		return { iconSet: Outline, store, isActionFormLoading, isActionFormSubmitReady, makeSnapshot };
	},
	data(): {
		status: StatusType,
		settingsForm: HTMLFormElement | null,
		nodeControls: NodeControl[] | null,
		renderedControlsMap: RenderedControlsMap | null,
		rendererInstance: RendererInstance | null,
		releaseControlsRender: ?Function,
		controlsRenderAbort: ?AbortController,
		whenControlsFieldsReady: ?Promise<void>,
		writeFieldValue: ?Function,
		lastRenderRequestId: number,
		autofillSnapshotRestoreRequestId: number | null,
		settingsControlsRequest: ?(XMLHttpRequest | AbortController),
		autofillMap: { [string]: string } | null,
		autofillRequiredFields: Array<string>,
		autofillConflicts: Array<Object>,
		isReapplyingRelationFields: boolean,
		projectFieldStateObservers: Array<MutationObserver>,
		legacyBrokenLinks: Array<BrokenLinksNoticeItem>,
		pristineFormData: Object | null,
		hasUserInput: boolean,
		}
	{
		return {
			status: '',
			settingsForm: null,
			nodeControls: null,
			renderedControlsMap: null,
			rendererInstance: null,
			releaseControlsRender: null,
			controlsRenderAbort: null,
			// The fields of the current render some field of which still waits for its type: the check
			// before the save waits for them (subscribeOnBeforeSubmit). `null` once nothing waits.
			whenControlsFieldsReady: null,
			writeFieldValue: null,
			lastRenderRequestId: 0,
			autofillSnapshotRestoreRequestId: null,
			settingsControlsRequest: null,
			autofillMap: null,
			autofillRequiredFields: [],
			autofillConflicts: [],
			isReapplyingRelationFields: false,
			projectFieldStateObservers: [],
			legacyBrokenLinks: [],
			// The form as its render left it, kept for the structural form of the general settings alone.
			pristineFormData: null,
			// A change of the form since the render: until then the pristine state follows the changes the
			// code makes to the form (see refreshPristineFormData).
			hasUserInput: false,
			// Shared by initial autofill and recomputes that can overlap within the same form render.
			recomputeGeneration: 0,
		};
	},
	computed: {
		...mapState(useNodeSettingsStore, [
			'block',
			'blockDefinitionId',
			'currentRule',
			'nodeSettings',
			'isRelationAutofillEnabled',
			'autofillRequests',
		]),
		Status: (): Status => Status,
		/** Rule this form works on: the one of its own row, or the single rule the panel shows. */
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
		action(): ?ActionDictEntry
		{
			if (this.nodeSettings?.relationAction?.id === this.actionId)
			{
				return this.nodeSettings.relationAction;
			}

			return this.actionMeta ?? this.nodeSettings?.actions?.get(this.actionId) ?? null;
		},
		propertiesDialogDocumentType(): Array<string>
		{
			return this.getPropertyDialogDocumentType(this.selectedDocument);
		},
		connectedBlocksContext(): Object
		{
			return getConnectedBlocksContextForConstruction(
				this.block,
				this.targetRulePortId,
				this.ruleCard,
				this.construction,
				this.targetSettingsItems,
			);
		},
		connectedBlocks(): Array<Block>
		{
			return this.connectedBlocksContext.allBlocks;
		},
		isPropertiesDialogDocumentTypeReady(): boolean
		{
			return this.propertiesDialogDocumentType.length === CorrectDocumentTypeLength;
		},
		/**
		 * a stable signature of the relation sources feeding this "Create" form. It is derived
		 * from the node's relation ancestors (reactive via connectedBlocksContext -> diagram graph), so
		 * it changes exactly when the user adds/removes/re-points a relation edge. The gate keeps it
		 * constant ('') for non-"Create" actions and when the feature is off, so the watcher below only
		 * ever reacts for a live "Create" form (on any port, not just a relation input port).
		 */
		relationSourcesSignature(): string
		{
			if (!this.action?.isRelationCreate || !this.isRelationAutofillEnabled)
			{
				return '';
			}

			return JSON.stringify(this.collectRelationSources());
		},
	},
	watch: {
		actionId(newVal: string, oldVal: string): void
		{
			if (newVal === oldVal)
			{
				return;
			}

			this.captureAutofillSnapshotOnLeave(oldVal);
			this.init();
		},
		propertiesDialogDocumentType(newVal: Array<string>, oldVal: Array<string>): void
		{
			if (!deepEqual(newVal, oldVal))
			{
				this.init();
			}
		},
		status(newVal: StatusType): void
		{
			this.isActionFormLoading = (newVal === Status.Loading);
		},
		/**
		 * react to a relation source/edge change on an already-mounted "Create" form only.
		 * While the form is (re)loading (status !== Loaded) the fresh sources are already fetched by
		 * loadForm, so recompute stays a no-op there and never double-applies with apply-on-select.
		 */
		relationSourcesSignature(newVal: string, oldVal: string): void
		{
			if (newVal === oldVal || this.status !== Status.Loaded || !this.settingsForm)
			{
				return;
			}

			this.relationRecomputePending = true;
			this.debouncedRecompute();
		},
	},
	created(): void
	{
		// Bound once; the debounce collapses a burst of diagram edits into a single recompute.
		this.debouncedRecompute = Runtime.debounce(
			this.flushRelationRecompute,
			RELATION_RECOMPUTE_DEBOUNCE_MS,
			this,
		);
		this.relationRecomputePending = false;
		this.relationRecomputePromise = null;
		// Non-reactive registry of per-field required-error clear handlers (unbound on re-validate/unmount).
		this.requiredErrorHandlers = [];
		// Runtime.debounce has no cancel handle, so a late recompute is gated by this flag instead.
		this.isUnmounted = false;
		// The form load in flight, awaited by the submit handler (see subscribeOnBeforeSubmit).
		this.formLoad = null;
		// Non-reactive record of what autofill last wrote into each field, so an edit by the user can
		// be told from the value autofill owns (see dropManuallyEditedAutoFields).
		this.autoFilledValues = {};
	},
	mounted(): void
	{
		this.init();
	},
	beforeUnmount(): void
	{
		// The form writes into the panel state only while that state still describes its own node. It
		// goes away with the whole panel, which resets the state before the teardown reaches the forms
		// (NodeSettings.hideSettings), and it goes away on a switch straight to another complex node,
		// where the state already carries the placeholder of the node being opened. Neither leaves
		// anything of this node to write to.
		if (!this.areSettingsLoaded())
		{
			return;
		}

		// The row outlives the form (a collapsed row, a rule not reached), and with the form goes its
		// pre-save check: what the form knows about its required fields right now is what the row
		// answers that check with (see EditActionExpression.onBeforeSubmit).
		this.recordRequiredFieldsCheck();

		// The form can go away instead of being handed the new actionId: picking an action that needs a
		// document it has not got drops the whole value section (EditActionExpression.isActionFormMounted),
		// and the watcher above never runs for it.
		this.captureAutofillSnapshotOnLeave(this.actionId);
	},
	unmounted(): void
	{
		// Drops a debounced recompute that would otherwise fire after teardown (into a detached form).
		this.isUnmounted = true;
		this.lastRenderRequestId++;
		this.settingsControlsRequest?.abort();
		this.settingsControlsRequest = null;
		this.unsubscribe();
		this.cleanupFormResources();
	},
	methods: {
		...brokenLinkFormMethods,
		...mapActions(useNodeSettingsStore, [
			'changeRuleExpression',
			'saveAutofillSnapshot',
			'getAutofillSnapshot',
			'consumeAutofillRequest',
			'setRequiredFieldsCheck',
			'getRequiredFieldsCheck',
			'isCurrentBlock',
		]),

		isRenderCancelled(requestId: number): boolean
		{
			return this.lastRenderRequestId !== requestId;
		},

		/**
		 * True while the panel state is the committed one and false inside a load window:
		 * fetchNodeSettings() replaces the state with the placeholder of the node being opened and
		 * commits the block only after the load. It says nothing about which node the form itself
		 * belongs to, but a form is mounted from the content of the panel, which the load takes down,
		 * so the committed state is always the state of its own node. The criterion is the one of the
		 * store (the same BlockMediator.areSettingsLoadedForBlock() goes by): it compares nodes and not
		 * render generations, so a remount of the form inside one node stays owned by it.
		 */
		areSettingsLoaded(): boolean
		{
			return Boolean(this.block) && this.isCurrentBlock(this.block.id);
		},

		shouldShowRequiredMark(field: Object): boolean
		{
			return (
				isRequiredField(field)
				&& field.fieldName !== TITLE_FIELD_NAME
			);
		},

		shouldShowFieldLabel(field: Object): boolean
		{
			return hasVisibleFieldLabel(field);
		},

		async init({ recomputeAutofill = false }: { recomputeAutofill?: boolean } = {}): Promise<void>
		{
			// Subscribed before the form is loaded, not after it: the click that commits a document typed
			// by hand is the very click that saves the node, so a save can start while the form is still
			// on its way. An unsubscribed form lets the node be saved without its activity data.
			// Subscribing is not the same as answering the pre-save check for the required fields: a form
			// that is (re)building its controls has none to read, so the row keeps answering that check
			// until the load below raises isActionFormSubmitReady.
			this.subscribeOnBeforeSubmit();

			if (!this.isPropertiesDialogDocumentTypeReady)
			{
				this.isActionFormLoading = false;
				this.formLoad = null;
				this.clearForm();
				this.onChange();

				return;
			}

			try
			{
				this.formLoad = this.loadForm({ recomputeAutofill });
				await this.formLoad;

				// The controls are there: from here the form answers the pre-save check itself and flags
				// its empty required fields inline, so the row stops answering for it.
				this.isActionFormSubmitReady = true;
				this.restoreRequiredFieldErrors();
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

			// Flush the DOM form into the store, then re-run required pre-validation and report whether the
			// "Create" form still has empty required fields. NodeSettings.saveRules reads this to block the
			// save if the user cleared a required field after its inline alert was dismissed.
			// The save waits for the form still being loaded (emitAsync awaits what a handler returns), so
			// it flushes a form that is there instead of persisting the node without the action parameters.
			// A load that failed breaks the save with it: onChange() would write rawActivityData: null, the
			// server skips such an expression and keeps the activityData the rule had - the previous action
			// document included - while the panel closes as after a successful save and the new document is
			// lost. The rejection reaches NodeSettings.onSave, which voices it and keeps the panel open.
			this.onChangeCallback = async () => {
				await this.formLoad;
				// The renderer of the activity adds to what is applied, and it runs only once no field waits
				// for its type.
				if (this.whenControlsFieldsReady)
				{
					await this.whenControlsFieldsReady;
				}

				await this.flushRelationRecompute();
				if (this.isUnmounted)
				{
					return false;
				}

				// A structural form of the general settings nobody has touched is left as its record has
				// it: it materializes nothing and reports no empty required fields, so a node valid in
				// everything else saves without an error over settings the user never filled in.
				if (this.isBaseSettings && this.isUntouchedRenderedForm(this.getFormData()))
				{
					return false;
				}

				this.onChange();

				if (this.revalidateRequiredFields(true))
				{
					return true;
				}

				const definitionId = this.blockDefinitionId;
				if (!definitionId)
				{
					return false;
				}

				const inputs = JSON.stringify(this.store.diagramData.templateBlocks?.[definitionId]?.contract?.Inputs ?? {});
				const confirmedInputs = this.store.confirmedEditSnapshot?.templateBlocks?.[definitionId]?.contract?.Inputs;
				if (inputs === JSON.stringify(confirmedInputs ?? {}))
				{
					return false;
				}

				const snapshot = Runtime.clone(this.store.diagramData);
				const templateId = this.store.templateId;
				const scope = this.store.templateBlockScope;
				const blockId = this.block?.id;
				const construction = this.construction;
				const actionId = this.actionId;
				const activityName = this.activityData?.Name ?? construction?.expression?.activityData?.Name;
				const requestId = this.lastRenderRequestId;
				const isCurrent = () => !this.isUnmounted && !this.store.isWriteLocked
					&& this.store.templateId === templateId && this.store.templateBlockScope === scope
					&& scope?.definitionId === definitionId && this.blockDefinitionId === definitionId
					&& this.block?.id === blockId && this.construction === construction && this.actionId === actionId
					&& (this.activityData?.Name ?? this.construction?.expression?.activityData?.Name) === activityName
					&& this.lastRenderRequestId === requestId
					&& this.store.graphBlocksOf(definitionId).some((block) => block.id === blockId)
					&& JSON.stringify(this.store.diagramData.templateBlocks?.[definitionId]?.contract?.Inputs ?? {}) === inputs
				;
				// Rules resolve input references against the acknowledged draft.
				if (!isCurrent() || !await this.store.saveDraftWithStatus(snapshot) || !isCurrent())
				{
					const message = Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_SAVE_ERROR');
					const error = new Error(message);
					// The save error report of the settings voices the first error of the collection.
					error.errors = [{ message, customData: null }];

					throw error;
				}

				return false;
			};
			EventEmitter.subscribe(EVENT_NAMES.BEFORE_SUBMIT_EVENT, this.onChangeCallback);
		},

		async flushRelationRecompute(): Promise<void>
		{
			if (!this.relationRecomputePending && !this.relationRecomputePromise)
			{
				return;
			}

			let recompute = this.relationRecomputePromise;
			if (this.relationRecomputePending)
			{
				this.relationRecomputePending = false;
				recompute = this.runRelationRecompute();
				this.relationRecomputePromise = recompute;
			}

			try
			{
				await recompute;
			}
			finally
			{
				if (this.relationRecomputePromise === recompute)
				{
					this.relationRecomputePromise = null;
				}
			}

			await this.flushRelationRecompute();
		},

		unsubscribe(): void
		{
			this.isActionFormSubmitReady = false;
			if (this.onChangeCallback)
			{
				EventEmitter.unsubscribe(EVENT_NAMES.BEFORE_SUBMIT_EVENT, this.onChangeCallback);
			}
		},

		// Through the cache of the open node: the very same form is asked for again on every remount
		// of this row (rule switch, section reached, form expanded again).
		async requestSettingsControls(
			activity: ActivityData,
			compatibleTemplate: Array<Object>,
		): Promise<?SettingsControls>
		{
			let request = null;
			try
			{
				const options = {
					templateId: this.store.templateId,
					draftId: this.store.draftId,
					...(this.store.documentType ? { authoringDocumentType: this.store.documentType } : {}),
					hideTitle: true,
					hideEditorComment: true,
				};
				if (this.actionId === 'CrmGetRelationDataActivity' && Type.isArray(this.store.documentType))
				{
					options.workflowDocumentType = this.store.documentType;
				}

				if (this.action?.isRelationCreate === true && this.isRelationAutofillEnabled)
				{
					options.relationAncestorBlockIds = [...new Set(
						(this.connectedBlocksContext?.ancestorBlocks ?? [])
							.map((block) => block?.id)
							.filter((blockId) => Type.isString(blockId) && blockId !== ''),
					)];
				}

				return await settingsFormRequestCache.getNodeSettingsControls(
					{
						documentType: this.propertiesDialogDocumentType,
						activity,
						workflow: {
							workflowParameters: JSON.stringify(this.template?.PARAMETERS ?? {}),
							workflowVariables: JSON.stringify(this.template?.VARIABLES ?? {}),
							workflowTemplate: JSON.stringify(compatibleTemplate),
							workflowConstants: JSON.stringify(this.template?.CONSTANTS ?? {}),
						},
						options,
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
		},

		async loadForm({ recomputeAutofill = false }: { recomputeAutofill?: boolean } = {}): Promise<void>
		{
			const requestId = ++this.lastRenderRequestId;
			// The id is bumped before the abort, so the rejection of the superseded request is dropped
			// by isRenderCancelled instead of being reported to the user as a failure.
			this.settingsControlsRequest?.abort();
			this.settingsControlsRequest = null;
			this.clearForm();
			this.status = Status.Loading;

			const activity = getActivityForForm(this);
			const compatibleTemplate = buildCompatibleTemplate(this, activity);

			try
			{
				// The memory only answers when the legacy dialog behind an empty response is really
				// available, so a hit can never leave the user without a form.
				const controlsRelationSourcesSignature = this.relationSourcesSignature;
				const templateContext = {
					templateId: this.store.templateId ?? 0,
					draftId: this.store.draftId ?? 0,
					authoringDocumentType: this.store.documentType,
				};
				const isFallbackAvailable = !Type.isUndefined(window.rootActivity);
				let settingControls: SettingsControls = isFallbackAvailable
					? settingsControlsMemory.get(activity.Type, this.propertiesDialogDocumentType, templateContext)
					: null
				;

				if (!settingControls)
				{
					settingControls = await this.requestSettingsControls(activity, compatibleTemplate);
					settingsControlsMemory.remember(
						activity.Type,
						this.propertiesDialogDocumentType,
						settingControls,
						templateContext,
					);
				}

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
						activity: this.actionId,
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
						},
					});
					if (this.block?.activity?.Name)
					{
						formData.append('options[complexActivityName]', this.block.activity.Name);
					}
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
				const relationSourcesChanged = controlsRelationSourcesSignature !== this.relationSourcesSignature;
				if (recomputeAutofill || relationSourcesChanged)
				{
					await this.runRelationRecompute({
						refreshControlsAvailability: relationSourcesChanged,
					});
				}
				else
				{
					await this.applyRelationAutofill(requestId);
				}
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

		getCurrentDynamicActivity(): ActivityData
		{
			const raw = this.getFormData() ?? this.construction?.expression?.rawActivityData ?? {};
			const properties = {
				Title: this.action?.title ?? '',
				...this.action?.properties,
				...this.activityData?.Properties,
			};
			if (Object.hasOwn(raw, 'dynamic_type_id'))
			{
				properties.DynamicTypeId = raw.dynamic_type_id;
			}

			if (Object.hasOwn(raw, 'dynamic_type_scope'))
			{
				properties.DynamicTypeScope = raw.dynamic_type_scope;
			}

			return {
				...this.activityData,
				Name: this.activityData?.Name ?? raw.id ?? createUniqueId(),
				Type: this.actionId,
				Activated: this.activityData?.Activated ?? 'Y',
				Properties: properties,
			};
		},

		getDynamicAutofillHost(): ActivityData | null
		{
			const activity = this.getCurrentDynamicActivity();
			if (Text.toInteger(activity.Properties.DynamicTypeId) <= 0)
			{
				return null;
			}

			const portId = this.targetRulePortId ?? PORTLESS_RULES_KEY;

			return {
				...this.block.activity,
				Properties: {
					...this.block.activity.Properties,
					Relations: {},
					Rules: {
						[portId]: {
							portId,
							ruleCards: [{
								id: this.ruleCard?.id ?? this.construction.id,
								groupTitle: '',
								constructions: [{
									id: this.construction.id,
									type: CONSTRUCTION_TYPES.ACTION,
									expression: { actionId: this.actionId, activityData: activity },
								}],
							}],
						},
					},
				},
			};
		},

		/**
		 * Relation autofill transport: fetches the autofill package for a relation "Create" sub-action
		 * fed by relation ancestors and exposes it to the mounted form. Best-effort — it must never block
		 * or break form loading. Writing the map into empty fields is done by applyRelationAutofill().
		 */
		async loadRelationAutofill(requestId: number): Promise<?Object>
		{
			if (!this.action?.isRelationCreate || !this.isRelationAutofillEnabled)
			{
				return null;
			}

			const sources = this.collectRelationSources();
			if (sources.length === 0)
			{
				return null;
			}

			try
			{
				const activity = this.actionId?.toLowerCase() === 'crmcreatedynamicactivity'
					? this.getDynamicAutofillHost()
					: this.block.activity
				;
				if (!activity)
				{
					return null;
				}

				// The caller assigns the result under its own stale-response guard.
				const loaded = await complexNodeApi.loadSettings(
					activity,
					sources,
					this.store.documentType,
					this.store.templateId,
					{ draftId: this.store.draftId, authoringDocumentType: this.store.documentType },
				);
				if (this.isRenderCancelled(requestId) || !loaded)
				{
					return null;
				}

				return loaded;
			}
			catch (error)
			{
				console.error(error);

				return null;
			}
		},

		/**
		 * Applies relation autofill to the mounted "Create" form. It first restores
		 * the session snapshot recorded when this action was last left, then writes the direct
		 * field matches from the autofill package. Both steps only ever write empty fields, so
		 * manual and manually-cleared values are preserved. Runs only
		 * when the user actively selected the "Create" sub-action and under the feature gate; other
		 * actions and plain node opens are untouched. The autofill map is
		 * fetched lazily here (only the first-selection branch needs it), so plain open/reload, snapshot
		 * restore and document-type switches never spend the round-trip.
		 */
		async applyRelationAutofill(requestId: number): Promise<void>
		{
			if (this.isRenderCancelled(requestId))
			{
				return;
			}

			// Guard form readiness before touching the one-shot request: a not-yet-ready or superseded
			// form must leave the request intact so the live/reloaded form can still apply it.
			if (
				!this.action?.isRelationCreate
				|| !this.isRelationAutofillEnabled
				|| !this.settingsForm
			)
			{
				return;
			}

			const constructionId = this.construction.id;

			// Peek WITHOUT consuming: only a user-initiated "Create" selection raises a request. Plain
			// open/reload has none → no-op, and (crucially) spends no autofill round-trip. The request is
			// consumed below only once the form is confirmed ready and the apply actually runs, so a form
			// reload mid-fetch never burns it irrecoverably.
			const snapshot = this.getAutofillSnapshot(constructionId);
			if (snapshot?.autofillMap)
			{
				this.setRelationAutofillResult(snapshot);
				(snapshot.auto ?? []).forEach((fieldCode) => {
					this.autoFilledValues[fieldCode] = snapshot.values[`${fieldCode}_text`] ?? snapshot.values[fieldCode];
				});
			}

			if (this.autofillRequests?.[constructionId] !== true)
			{
				if (snapshot?.autofillMap)
				{
					this.revalidateRequiredFields(false);
				}

				return;
			}

			if (snapshot)
			{
				// return: fully synchronous, so consume now — no await can drop the request here. Restore
				// the session values (auto + manual) into still-empty fields and the recorded auto list.
				// The map is NOT re-applied, so a field the user cleared before leaving stays empty. The
				// snapshot's auto list is assigned outright (replace), not a union.
				this.consumeAutofillRequest(constructionId);
				restoreAutofillSnapshotValues(this, snapshot);
			}
			else
			{
				// first selection: this is the only consumer of the map, so fetch it now.
				// null means it was never loaded for this form; a superseded load is discarded by the guard.
				if (this.autofillMap === null)
				{
					const generation = ++this.recomputeGeneration;
					const sourcesSignature = this.relationSourcesSignature;
					const map = await this.loadRelationAutofill(requestId);
					// A reload mid-fetch (document-type switch → lastRenderRequestId++) or a torn-down
					// form must NOT consume the request: leaving it lets the reloaded form apply autofill
					// instead of losing it irrecoverably.
					if (
						this.isRenderCancelled(requestId)
						|| generation !== this.recomputeGeneration
						|| sourcesSignature !== this.relationSourcesSignature
						|| !this.settingsForm
					)
					{
						return;
					}

					this.setRelationAutofillResult(map);
				}

				// Form is ready and current: consume the one-shot request and write the direct matches.
				this.consumeAutofillRequest(constructionId);
				const filled = fillEmptyFields(
					this.settingsForm,
					this.autofillMap,
					null,
					this.writeFieldValue,
					getAutofillFieldProperties(this.nodeControls),
				);
				this.store.mergeAutoFilledFields(this.block.id, constructionId, filled);
				this.rememberAutoFilledValues(filled);
				this.updateAutofillConflicts();
			}

			this.revalidateRequiredFields(true);
		},

		/**
		 * Snapshots this "Create" form (auto + manual values plus the auto-filled field list) at the
		 * moment the user leaves the action, so it can be restored on return. Session-only and keyed by
		 * the stable construction.id. A form is left in two ways and both end here: the row hands it the
		 * new actionId (the watcher), or the row drops the whole value section and tears the form down
		 * (beforeUnmount) - the second one never reaches the watcher, and with no snapshot a field the
		 * user cleared on purpose comes back filled from the autofill map.
		 */
		captureAutofillSnapshotOnLeave(leavingActionId: string): void
		{
			// The ownership of the panel state is checked here and not only in the teardown hook: the
			// watcher of the action leads here as well.
			if (
				!this.areSettingsLoaded()
				|| !this.isRelationAutofillEnabled
				|| !this.settingsForm
			)
			{
				return;
			}

			const leavingAction = this.actionMeta ?? this.nodeSettings?.actions?.get(leavingActionId);
			if (!leavingAction?.isRelationCreate)
			{
				return;
			}

			const constructionId = this.construction.id;

			this.saveAutofillSnapshot(constructionId, {
				values: snapshotValues(this.settingsForm),
				auto: this.block.node?.autoFilledFields?.[constructionId] ?? [],
				...(this.autofillRequiredFields?.length || this.autofillConflicts?.length ? {
					autofillMap: this.autofillMap,
					autofillRequiredFields: this.autofillRequiredFields,
					autofillConflicts: this.autofillConflicts,
				} : {}),
			});
		},

		setRelationAutofillResult(result: ?Object): void
		{
			this.autofillMap = Type.isPlainObject(result?.autofillMap) ? result.autofillMap : {};
			this.autofillRequiredFields = Type.isArray(result?.autofillRequiredFields)
				? result.autofillRequiredFields : [];
			this.autofillConflicts = Type.isArray(result?.autofillConflicts) ? result.autofillConflicts : [];
		},

		updateAutofillConflicts(knownSnapshot: ?Object = null): void
		{
			const conflicts = (this.autofillConflicts ?? []).filter(({ code }) => code === 'ambiguous_source');
			const owned = this.block.node?.autoFilledFields?.[this.construction.id] ?? [];
			const values = knownSnapshot ?? snapshotValues(this.settingsForm);
			const properties = getAutofillFieldProperties(this.nodeControls);
			(this.autofillRequiredFields ?? []).forEach((fieldId) => {
				if (Type.isString(this.autofillMap?.[fieldId])
					&& !owned.includes(fieldId)
					&& !isFieldEmpty(this.settingsForm, fieldId, values, properties?.[fieldId])
					&& !conflicts.some((conflict) => conflict.fieldId === fieldId))
				{
					conflicts.push({ fieldId, code: 'target_not_empty', sourceBlockIds: [] });
				}
			});
			this.autofillConflicts = conflicts;
		},

		hasBlockingAutofillConflict(): boolean
		{
			return (this.autofillConflicts ?? []).some(({ fieldId }) => {
				return (this.autofillRequiredFields ?? []).includes(fieldId);
			});
		},

		/**
		 * Returns the snapshot of the form that is still valid when the pass ends, so the caller reads
		 * the form once for the whole keystroke instead of once per step.
		 */
		reapplyClearedRelationFields(knownSnapshot: ?Object = null): Object
		{
			let snapshot = knownSnapshot ?? snapshotValues(this.settingsForm);

			const values = {};
			(this.autofillConflicts ?? []).forEach(({ fieldId, code }) => {
				if (code === 'target_not_empty' && Type.isString(this.autofillMap?.[fieldId]))
				{
					values[fieldId] = this.autofillMap[fieldId];
				}
			});

			const filled = fillEmptyFields(
				this.settingsForm,
				values,
				snapshot,
				this.writeFieldValue,
				getAutofillFieldProperties(this.nodeControls),
			);
			if (filled.length > 0)
			{
				// the pass wrote into the form, so everything below judges the form as it is now
				snapshot = snapshotValues(this.settingsForm);
			}

			this.store.mergeAutoFilledFields(this.block.id, this.construction.id, filled);
			this.rememberAutoFilledValues(filled);
			this.updateAutofillConflicts(snapshot);
			this.revalidateRequiredFields(false, snapshot);

			return snapshot;
		},

		/**
		 * Value autofill owns for a field: what it wrote into the control that carries the expression.
		 */
		readAutoFilledValue(fieldCode: string): ?string
		{
			return locateValueTarget(this.settingsForm, fieldCode)?.value ?? null;
		},

		/**
		 * Records what an autofill pass just wrote, so a later edit by the user can be told from it.
		 */
		rememberAutoFilledValues(fields: Array<string>): void
		{
			fields.forEach((fieldCode) => {
				this.autoFilledValues[fieldCode] = this.readAutoFilledValue(fieldCode);
			});
		},

		/**
		 * Marks the field the user is typing in as edited by hand. The value alone cannot tell that
		 * apart: a user who clears an auto-filled expression and retypes it character for character
		 * leaves the control exactly as autofill left it, yet the field is his from then on (AC-04).
		 * Only an event the user raised counts - autofill notifies the form with synthetic events of
		 * its own (autofill-form.js), and those carry no isTrusted.
		 */
		onFormValueEvent(event: Event): void
		{
			if (!event.isTrusted || !this.isRelationAutofillEnabled)
			{
				return;
			}

			const editedField = Object.keys(this.autoFilledValues).find((fieldCode) => {
				return locateValueTarget(this.settingsForm, fieldCode) === event.target;
			});

			if (editedField !== undefined)
			{
				this.autoFilledValues[editedField] = MANUAL_EDIT;
			}
		},

		/**
		 * A field the user edited after autofill wrote it stops counting as auto-filled: the recompute
		 * of a source change may neither overwrite nor clear what the user typed (AC-04). An edit shows
		 * either as a value the record does not own or as the MANUAL_EDIT mark of onFormValueEvent (the
		 * user left the auto value in place). Only a field this form actually wrote is judged - one
		 * restored by another form instance carries no record and is left to the list it came with.
		 */
		dropManuallyEditedAutoFields(): boolean
		{
			if (
				!this.action?.isRelationCreate
				|| !this.isRelationAutofillEnabled
				|| !this.settingsForm
			)
			{
				return false;
			}

			const constructionId = this.construction.id;
			const auto = this.block?.node?.autoFilledFields?.[constructionId] ?? [];
			if (auto.length === 0)
			{
				return false;
			}

			const kept = auto.filter((fieldCode) => {
				return !(fieldCode in this.autoFilledValues)
					|| this.readAutoFilledValue(fieldCode) === this.autoFilledValues[fieldCode]
				;
			});

			if (kept.length === auto.length)
			{
				return false;
			}

			auto.forEach((fieldCode) => {
				if (!kept.includes(fieldCode))
				{
					delete this.autoFilledValues[fieldCode];
				}
			});
			this.store.setAutoFilledFields(this.block.id, constructionId, kept);

			return true;
		},

		/**
		 * recompute: after the user changes the relation source/edge of an already-mounted
		 * "Create" form, re-applies the freshly loaded autofill map. Touches ONLY previously auto-filled
		 * fields (autoFilledFields[constructionId]) and still-empty fields; manual and manually-cleared
		 * values are preserved - a field the user typed over has already left the auto list by then
		 * (dropManuallyEditedAutoFields). An auto-value that vanished from the new map is cleared
		 * and dropped from the list. Runs only on an explicit relation edit, never on save.
		 */
		recomputeRelationAutofill(
			{
				preservedValues = null,
				shouldFocusRequiredFields = false,
			}: {
				preservedValues?: ?Object,
				shouldFocusRequiredFields?: boolean,
			} = {},
		): void
		{
			if (
				!this.action?.isRelationCreate
				|| !this.isRelationAutofillEnabled
				|| !this.settingsForm
			)
			{
				return;
			}

			this.dropManuallyEditedAutoFields();
			const constructionId = this.construction.id;
			const newAutofillMap = Type.isPlainObject(this.autofillMap) ? this.autofillMap : {};
			const previousAuto = this.block.node?.autoFilledFields?.[constructionId] ?? [];
			const snapshot = snapshotValues(this.settingsForm);
			const protectedValues = Type.isPlainObject(preservedValues) ? { ...preservedValues } : {};
			Object.keys(newAutofillMap).forEach((fieldCode) => {
				if (
					previousAuto.includes(fieldCode)
					|| (
						!Object.hasOwn(protectedValues, fieldCode)
						&& !Object.hasOwn(protectedValues, `${fieldCode}_text`)
					)
				)
				{
					return;
				}

				[fieldCode, `${fieldCode}_text`].forEach((fieldName) => {
					if (Object.hasOwn(snapshot, fieldName))
					{
						protectedValues[fieldName] = snapshot[fieldName];
					}
				});
			});

			// 1. Clear auto-values missing from the new map and drop them from the list.
			const auto = [];
			let dirty = false;
			previousAuto.forEach((fieldCode) => {
				if (fieldCode in newAutofillMap)
				{
					auto.push(fieldCode);

					return;
				}

				dirty = setFieldValue(this.settingsForm, fieldCode, '', this.writeFieldValue) || dirty;
			});

			// 2. (Re)fill only auto fields and still-empty fields. One prepareForm snapshot for the whole
			// pass: step 1 only touched fields absent from newAutofillMap, so the emptiness of the fields
			// checked below is unchanged and a single snapshot avoids the per-field O(controls) rescan.
			const properties = getAutofillFieldProperties(this.nodeControls);
			Object.entries(newAutofillMap).forEach(([fieldCode, expr]) => {
				const isAuto = auto.includes(fieldCode);
				const property = properties?.[fieldCode];
				if (
					!isAuto
					&& (
						isFieldEmpty(this.settingsForm, fieldCode, protectedValues, property)
						|| !isFieldEmpty(this.settingsForm, fieldCode, snapshot, property)
					)
				)
				{
					return;
				}

				if (setFieldValue(this.settingsForm, fieldCode, expr, this.writeFieldValue))
				{
					dirty = true;
					if (!isAuto)
					{
						auto.push(fieldCode);
					}
				}
			});

			this.store.setAutoFilledFields(this.block.id, constructionId, auto);
			// Before onChange: what this pass wrote is the value autofill owns from now on, and a field
			// it dropped keeps no record at all (see dropManuallyEditedAutoFields).
			previousAuto.forEach((fieldCode) => {
				if (!auto.includes(fieldCode))
				{
					delete this.autoFilledValues[fieldCode];
				}
			});
			this.rememberAutoFilledValues(auto);
			this.updateAutofillConflicts();
			// setFieldValue now fires only a local change, so wake the form-level reactivity once for
			// the whole recompute pass (keeps rawActivityData in sync without O(fields) prepareForm
			// parses). Only when something actually changed, matching the pre-batch behaviour.
			if (dirty)
			{
				this.onChange();
			}

			// Background recompute does not steal focus; a pending explicit selection keeps the focus
			// behaviour of applyRelationAutofill.
			this.revalidateRequiredFields(shouldFocusRequiredFields);
		},

		/**
		 * Reloads the autofill map for the current relation sources, then re-applies it.
		 * Guarded by lastRenderRequestId so a form reload mid-flight (action/document switch) discards
		 * this stale run instead of writing into a different form.
		 */
		async runRelationRecompute(
			{ refreshControlsAvailability = true }: { refreshControlsAvailability?: boolean } = {},
		): Promise<void>
		{
			// A debounced burst may resolve after the form was torn down; drop it then.
			if (this.isUnmounted)
			{
				return;
			}

			if (
				!this.action?.isRelationCreate
				|| !this.isRelationAutofillEnabled
				|| !this.settingsForm
			)
			{
				return;
			}

			// Own generation for this recompute: two debounced runs share lastRenderRequestId (it only
			// changes on a form re-render), so a slower earlier response is discarded by comparing this.
			const generation = ++this.recomputeGeneration;
			const requestId = this.lastRenderRequestId;
			const constructionId = this.construction.id;
			const shouldApplyAutofill = this.autofillRequests?.[constructionId] === true;
			const snapshot = shouldApplyAutofill ? this.getAutofillSnapshot(constructionId) : null;
			if (snapshot && this.autofillSnapshotRestoreRequestId !== requestId)
			{
				restoreAutofillSnapshotValues(this, snapshot);
				this.autofillSnapshotRestoreRequestId = requestId;
			}

			let map = {};
			// When the last relation source was removed there is nothing to fetch; the map becomes empty
			// so recompute clears every previously auto-filled value.
			if (this.collectRelationSources().length === 0)
			{
				map = {};
			}
			else
			{
				map = await this.loadRelationAutofill(requestId);
				if (this.isRenderCancelled(requestId) || generation !== this.recomputeGeneration)
				{
					// A newer recompute (or a form reload) superseded this run: leave its map untouched.
					return;
				}

				if (!map)
				{
					return;
				}
			}

			const bindingControlName = this.getRelationBindingControlName();
			if (bindingControlName && refreshControlsAvailability)
			{
				const hasRelationSource = Type.isPlainObject(map?.autofillMap)
					&& Object.hasOwn(map.autofillMap, 'relation_source_document')
				;
				const hasBindingControl = this.nodeControls?.some(
					(control) => control.fieldName === bindingControlName,
				) ?? false;

				if (hasRelationSource !== hasBindingControl)
				{
					this.onChange();
					if (shouldApplyAutofill && snapshot)
					{
						this.saveAutofillSnapshot(constructionId, {
							...snapshot,
							values: snapshotValues(this.settingsForm),
							auto: [...(this.block.node?.autoFilledFields?.[constructionId] ?? [])],
						});
					}
					await this.init({ recomputeAutofill: true });

					return;
				}
			}

			this.setRelationAutofillResult(map);
			this.recomputeRelationAutofill({
				preservedValues: snapshot?.values ?? null,
				shouldFocusRequiredFields: shouldApplyAutofill,
			});
			if (shouldApplyAutofill)
			{
				this.consumeAutofillRequest(constructionId);
			}
		},

		getRelationBindingControlName(): ?string
		{
			if (this.actionId?.toLowerCase() !== 'crmcreatedynamicactivity')
			{
				return null;
			}

			const targetId = Text.toInteger(this.getCurrentDynamicActivity().Properties.DynamicTypeId);

			return targetId > 0 ? `${targetId}_bind_to_current_element` : null;
		},

		/**
		 * client-side pre-validation of the "Create" form's required fields, run after
		 * apply/recompute/restore. Required flags come from the backend controls metadata
		 * (property.Required). Every empty required field is flagged inline (not just the first) — the
		 * alert is inserted as the legacy input's immediate sibling so `.has-error + .node-settings-alert-text`
		 * applies; typing clears it. Server-side validation stays the final barrier.
		 * shouldFocus moves focus to the first empty field ONLY on an explicit "Create" apply; a
		 * background recompute (off-form relation edit) shows the same inline error but must not steal
		 * focus into the form (WCAG 3.2.x). Returns whether any required field is still empty, so the
		 * submit path (onChangeCallback) can block saving a node with empty required fields.
		 * The pass runs on every keystroke while a conflict is shown, so a verdict identical to the one
		 * already on screen leaves the DOM alone: an alert carries role="alert", and re-rendering it
		 * makes a screen reader repeat it character after character.
		 */
		revalidateRequiredFields(shouldFocus: boolean = false, knownSnapshot: ?Object = null): boolean
		{
			if (!this.isRequiredFieldsCheckApplicable())
			{
				return false;
			}

			const emptyFields = this.collectEmptyRequiredFields(knownSnapshot);
			// Only the errors the form has a control for: one without it renders no alert, and counting it
			// among the shown ones would make every pass tear the alerts down and build them again.
			const errors = [
				...emptyFields.map(({ fieldCode, name }) => ({ fieldCode, name, conflictCode: null })),
				...(this.autofillConflicts ?? []).map(({ fieldId, code }) => ({
					fieldCode: fieldId,
					name: '',
					conflictCode: code,
				})),
			]
				.map((error) => ({ ...error, input: locateErrorInput(this.settingsForm, error) }))
				.filter(({ input }) => input !== null)
			;

			if (shouldFocus || !this.areRequiredFieldErrorsShown(errors))
			{
				this.clearRequiredFieldErrors();
				errors.forEach(({ fieldCode, name, conflictCode, input }) => {
					this.showRequiredFieldError(fieldCode, name, shouldFocus, conflictCode, input);
				});
			}

			this.recordRequiredFieldsCheck(emptyFields);

			return emptyFields.length > 0 || this.hasBlockingAutofillConflict();
		},

		/**
		 * True while the inline errors on screen are exactly the given ones, in the same order.
		 */
		areRequiredFieldErrorsShown(errors: Array<Object>): boolean
		{
			const shown = this.requiredErrorHandlers ?? [];
			if (shown.length !== errors.length)
			{
				return false;
			}

			return errors.every((error, index) => {
				return shown[index].key === requiredFieldErrorKey(error) && shown[index].alert.isConnected;
			});
		},

		/**
		 * True while this action form has rendered its controls. Required flags are supplied by the
		 * action metadata, so the same pre-save check applies to every action, not only relation creates.
		 */
		isRequiredFieldsCheckApplicable(): boolean
		{
			return this.action?.isRelationCreate === true
				&& this.isRelationAutofillEnabled
				&& Boolean(this.settingsForm)
			;
		},

		/**
		 * The required fields of the form that are still empty, off one prepareForm snapshot for the
		 * whole pass (nothing is written here). Empty chips submit nothing at all, and the verdict of
		 * isFieldEmpty, which autofill shares, reads a field absent from the data as filled; the box drawn
		 * with no value and no expression is what says such a field is empty.
		 */
		collectEmptyRequiredFields(knownSnapshot: ?Object = null): Array<{ fieldCode: string, name: string }>
		{
			const snapshot = knownSnapshot ?? snapshotValues(this.settingsForm);
			const isEmptyBox = (fieldCode: string): boolean => {
				return !(fieldCode in snapshot)
					&& String(snapshot[`${fieldCode}_text`] ?? '').trim() === ''
					&& locateFieldBox(this.settingsForm, fieldCode) !== null
				;
			};

			return this.collectRequiredFields().filter(
				({ fieldCode }) => (isFieldEmpty(this.settingsForm, fieldCode, snapshot) || isEmptyBox(fieldCode))
					&& !(this.autofillConflicts ?? []).some(({ fieldId }) => fieldId === fieldCode),
			);
		},

		/**
		 * Hands the row the required-fields state of this form: the codes the backend declared required
		 * and the verdict on them. The row is the one on screen while the form is not, and the pre-save
		 * check of an unmounted form is answered off this record. A caller that has just taken the empty
		 * fields hands them over instead of paying for a second pass.
		 */
		recordRequiredFieldsCheck(emptyFields: ?Array<{ fieldCode: string, name: string }> = null): void
		{
			if (!this.isRequiredFieldsCheckApplicable())
			{
				return;
			}

			this.setRequiredFieldsCheck(this.construction.id, {
				actionId: this.actionId,
				fields: this.collectRequiredFields().map(({ fieldCode }) => fieldCode),
				hasEmptyRequired: (emptyFields ?? this.collectEmptyRequiredFields()).length > 0,
				hasAutofillConflict: this.hasBlockingAutofillConflict(),
				autofillRequiredFields: this.autofillRequiredFields ?? [],
				autofillConflicts: this.autofillConflicts ?? [],
			});
		},

		/**
		 * Flags the empty required fields a reopened form was left with. The pre-save check of the row
		 * blocks the save and expands the row for exactly this reason, so the inline errors have to be
		 * back with the form. Focus stays where the user put it (WCAG 3.2.x), and a form that has never
		 * been validated has no record, so a freshly picked action never opens with errors on it.
		 */
		restoreRequiredFieldErrors(): void
		{
			const check = this.getRequiredFieldsCheck(this.construction.id);
			if (check?.actionId === this.actionId && (check.hasEmptyRequired || check.hasAutofillConflict))
			{
				this.autofillRequiredFields = check.autofillRequiredFields ?? this.autofillRequiredFields ?? [];
				this.autofillConflicts = check.autofillConflicts ?? this.autofillConflicts ?? [];
				this.revalidateRequiredFields(false);
			}
		},

		/**
		 * Required fields of the action, taken from the rendered controls metadata. Empty when controls
		 * came from the legacy property dialog, which exposes no per-field Required metadata to the client.
		 */
		collectRequiredFields(): Array<{ fieldCode: string, name: string }>
		{
			const controls = this.nodeControls ?? [];
			const fields = controls.reduce((acc, field) => {
				if (this.shouldShowRequiredMark(field) && Type.isStringFilled(field.fieldName))
				{
					acc.push({ fieldCode: field.fieldName, name: field.property.Name });
				}

				return acc;
			}, []);
			(this.autofillRequiredFields ?? []).forEach((fieldCode) => {
				if (fields.some((field) => field.fieldCode === fieldCode))
				{
					return;
				}

				// The document itself does not require such a field, so the pass above never collected its
				// title and the error message would name the field code. The code answers only for a field
				// the form renders no control for.
				fields.push({ fieldCode, name: resolveFieldName(controls, fieldCode) });
			});

			return fields;
		},

		showRequiredFieldError(
			fieldCode: string,
			name: string,
			shouldFocus: boolean = false,
			conflictCode: ?string = null,
			knownInput: ?HTMLElement = null,
		): void
		{
			const input = knownInput ?? locateErrorInput(this.settingsForm, { fieldCode, conflictCode });
			if (!input)
			{
				return;
			}

			// Focus the first empty required field of a pass, but only on an explicit "Create" apply
			// (shouldFocus) and only while the form is on screen: a background recompute from an off-form
			// relation edit still flags the field inline yet must not pull focus into the form
			// (WCAG 3.2.x), and a hidden form has no field to put the focus on. clearRequiredFieldErrors()
			// empties the list before the pass, so an empty list here means this is the first flagged field.
			const isFirstError = this.requiredErrorHandlers.length === 0;

			Dom.addClass(input, 'has-error');
			const conflictMessageKey = CONFLICT_MESSAGE_KEYS[conflictCode] ?? null;
			// property.Name is an author-controlled document field title; Tag.render treats string
			// interpolations as raw HTML, so encode it before it reaches the alert (XSS).
			const message = conflictMessageKey === null
				? Loc.getMessage('BIZPROCDESIGNER_EDITOR_REQUIRED_FIELD_ERROR', { '#FIELD#': Text.encode(name) })
				: Loc.getMessage(conflictMessageKey)
			;
			const alertId = `bizprocdesigner-required-field-error-${createUniqueId()}`;
			const alertElement = Tag.render`
				<div
					class="node-settings-alert-text"
					data-role="required-field-error"
					data-test-id="createActionRequiredFieldError"
					id="${alertId}"
					role="alert"
					aria-live="assertive"
				>${message}</div>
			`;
			// Set on the node rather than interpolated into the template: a field code reaches the alert
			// from the server, and Tag.render treats an interpolation as raw HTML.
			Dom.attr(alertElement, { 'data-testid': requiredFieldAlertTestId({ fieldCode, conflictCode }) });
			if (conflictCode)
			{
				// The shared style of the panel hides `node-settings-alert-text` outright, and the rule that
				// shows it next to a flagged control carries no priority of its own; the modifier is what
				// brings the hint of a conflict onto the screen (edit-extended-action.css).
				Dom.addClass(alertElement, 'editor-chart-node-settings-autofill-conflict');
			}
			input.after(alertElement);

			const operatedControl = locateOperatedControl(this.settingsForm, fieldCode, input);
			// The sign keeps the description the control had and adds the error to it; any other control is
			// described by the error alone.
			if (isOperableControl(operatedControl))
			{
				markOperableInvalid(operatedControl, alertId);
			}
			else if (operatedControl)
			{
				Dom.attr(operatedControl, { 'aria-invalid': 'true', 'aria-describedby': alertId });
			}

			// The box of a list field hears no pick itself: the dropdown announces it on its hidden input and
			// the chips on the root of the field, so the form listens and keeps the events of this field only.
			const isBox = !conflictCode && input === locateFieldBox(this.settingsForm, fieldCode);
			const listened = isBox ? this.settingsForm : input;

			// An empty required field is answered by the typing itself, so its error goes away as the user
			// types. A conflict is answered by the recompute the same edit triggers: the alert stays where
			// it is until that pass decides on it, instead of being torn down and rebuilt on every symbol
			// (a rebuilt role="alert" is re-announced by a screen reader).
			const clear = (event: ?Event = null) => {
				if (conflictCode)
				{
					this.onChange();

					return;
				}

				if (isBox && event && !isFieldEvent(event, input, fieldCode))
				{
					return;
				}

				Dom.removeClass(input, 'has-error');
				unmarkOperatedControl(handler.operatedControl);
				Dom.remove(alertElement);
				Event.unbind(listened, 'input', clear);
				Event.unbind(listened, 'change', clear);
			};
			Event.bind(listened, 'input', clear);
			Event.bind(listened, 'change', clear);
			// The wrapper of a waiting field hands its operated control over to the drawn field
			// (onControlsFieldsDrawn), and the clear follows it there.
			const handler = {
				key: requiredFieldErrorKey({ fieldCode, name, conflictCode }),
				input,
				listened,
				operatedControl,
				alert: alertElement,
				clear,
			};
			this.requiredErrorHandlers.push(handler);

			if (isFirstError && shouldFocus && operatedControl && this.isFieldInputOnScreen(operatedControl))
			{
				operatedControl.focus();
				operatedControl.scrollIntoView({ behavior: 'smooth', block: 'center' });
			}
		},

		/**
		 * True while a control of this form is really on screen. The form of a collapsed row stays mounted
		 * and is only hidden (v-show), and it answers the pre-save check from there: focusing a control of
		 * a hidden form would send the focus nowhere at all. The row is the one that expands itself and
		 * brings those errors into view (EditActionExpression.blockSaveOnRequiredFields).
		 */
		isFieldInputOnScreen(input: HTMLElement): boolean
		{
			return input.offsetParent !== null;
		},

		clearRequiredFieldErrors(): void
		{
			if (Type.isArray(this.requiredErrorHandlers))
			{
				this.requiredErrorHandlers.forEach(({ input, listened, operatedControl, clear }) => {
					Dom.removeClass(input, 'has-error');
					// Mirror the aria state set by showRequiredFieldError so it is cleared on a bulk pass too.
					unmarkOperatedControl(operatedControl);
					Event.unbind(listened, 'input', clear);
					Event.unbind(listened, 'change', clear);
				});
				this.requiredErrorHandlers = [];
			}

			this.settingsForm
				?.querySelectorAll('[data-role="required-field-error"]')
				.forEach((node) => Dom.remove(node));
		},

		locateFieldInput(fieldCode: string): HTMLElement | null
		{
			// Single source of the field lookup (autofill-form.locateField) — same name/name[] match.
			return locateField(this.settingsForm, fieldCode);
		},

		/**
		 * Builds the relation source package from the node's relation ancestors: one entry per ancestor
		 * block that exposes a document output. `outputs` are the ancestor's ReturnProperties codes (the
		 * same ones ValueSelector uses to build {=blockId:propertyId}); the backend prefers them over its
		 * own documentType-based fallback. `documentOutput` is the code of that document output, through
		 * which the linked entity id is reached as an accessor (`documentOutput.propertyId`). `distance` is
		 * the shortest number of connections to the node, the backend picks the nearest source of a field by it.
		 */
		collectRelationSources(): Array<RelationSource>
		{
			const ancestorDistances = this.connectedBlocksContext.ancestorDistances ?? {};

			return this.connectedBlocksContext.ancestorBlocks.reduce((sources: Array<RelationSource>, block: Block) => {
				const returnProperties = Type.isArray(block?.activity?.ReturnProperties)
					? block.activity.ReturnProperties
					: [];

				const documentProperty = returnProperties.find((property) => isSourceDocumentRelationProperty(property))
					?? returnProperties.find((property) => isDocumentRelationProperty(property))
				;
				if (!documentProperty)
				{
					return sources;
				}

				const source: RelationSource = {
					blockId: block.id,
					documentType: documentProperty.Default,
					outputs: returnProperties.map((property) => property.Id),
					documentOutput: documentProperty.Id,
				};
				const distance = ancestorDistances[block.id];
				if (Number.isInteger(distance) && distance >= 1)
				{
					source.distance = distance;
				}

				const packageEntries = collectRelationPackage(returnProperties);
				if (packageEntries.length > 0)
				{
					source.package = packageEntries;
				}

				sources.push(source);

				return sources;
			}, []);
		},

		/**
		 * The values a dynamic CRM activity carries in the construction itself. They stand above both the
		 * value the server sent and the default of the property: the construction is what the user has
		 * already written, and the readable companion of a value (`_text`) is what is shown to them.
		 */
		applyRawActivityValues(fields: NodeControl[]): NodeControl[]
		{
			const raw = this.actionId?.toLowerCase() === 'crmcreatedynamicactivity'
				? this.construction?.expression?.rawActivityData ?? {}
				: {}
			;
			if (Object.keys(raw).length === 0)
			{
				return fields;
			}

			return fields.map((field: NodeControl) => {
				const fieldName = field.property?.FieldName;
				if (!Object.hasOwn(raw, fieldName))
				{
					return field;
				}

				return { ...field, value: raw[`${fieldName}_text`] || raw[fieldName] };
			});
		},

		/**
		 * Whether the form starts from the standard initial values of its action: only a construction
		 * with no activity data of its own does. A saved activity is a saved state even when all its
		 * Properties are empty, so a field the user emptied on purpose stays empty.
		 */
		isNewActionForm(): boolean
		{
			return !this.activityData;
		},

		async renderNodeControls(controls: RawNodeControl[], requestId: number, activity: ActivityData): Promise<void>
		{
			const definitionId = this.blockDefinitionId;
			const blockId = this.block?.id;
			const actionId = this.actionId;
			const activityName = activity?.Name;
			const construction = this.construction;
			this.nodeControls = this.applyRawActivityValues(prepareSettingsControls(controls, {
				shouldSeedDefaults: () => this.isNewActionForm(),
			}));

			// The release of the previous render belongs to that render, so it is spent before the next
			// one starts: without it the subscriptions pile up while the user switches nodes quickly.
			this.releaseControlsRender?.();
			this.releaseControlsRender = null;
			// The write belongs to the render that issued it: the ids of the manager die with it.
			this.writeFieldValue = null;

			// One context for both points of insertion of a field: the value constructor collects its
			// sources over it, and the old value selector opens over it.
			const getNodeContext = () => ({
				block: this.block,
				portId: this.targetRulePortId,
				connectedBlocks: this.connectedBlocks,
				sourceContext: this.connectedBlocksContext.sourceContext,
				// An action is executed by a workflow that has already started, so its
				// fields keep the full set of template sources even under a trigger.
				evaluationStage: EVALUATION_STAGE.IN_STARTED_WORKFLOW,
			});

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
				skipHiddenControls: false,
				isRenderCancelled: () => this.isRenderCancelled(requestId),
				signal: controlsRenderAbort.signal,
				resolveRendererType: () => this.actionId,
				renderCustomControl: (field: NodeControl, customRenderers: CustomRenderers) => {
					const renderer = customRenderers[field.property.CustomType];

					return Type.isFunction(renderer) ? renderer(field) : null;
				},
				onRendererCreated: (instance: RendererInstance) => {
					this.rendererInstance = instance;
				},
				guardForeignEvent: true,
				awaitRendererControls: false,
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
			this.writeFieldValue = render.writeFieldValue;
			this.whenControlsFieldsReady = render.whenFieldsReady;
			void render.whenFieldsReady.then(() => {
				if (this.whenControlsFieldsReady === render.whenFieldsReady)
				{
					this.whenControlsFieldsReady = null;
				}
			});
			// Including null of a cancelled render: the guard of the form on the map has to stay closed.
			this.renderedControlsMap = render.controls;
			isMapAssigned = true;
			resolveMapAssigned();

			await render.whenFinished;
			const isCurrent = () => !this.isUnmounted && !this.isRenderCancelled(requestId)
				&& this.block?.id === blockId && this.blockDefinitionId === definitionId
				&& this.actionId === actionId && this.construction === construction
				&& (this.activityData?.Name ?? activityName) === activityName
				&& this.store.templateBlockScope?.definitionId === definitionId && !this.store.isWriteLocked
				&& this.store.graphBlocksOf(definitionId).some((block) => block.id === blockId)
			;
			if (definitionId && isCurrent())
			{
				const unmount = mountInputShortcuts(
					this.nodeControls,
					render,
					definitionId,
					isCurrent,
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
			// A field still waiting for its type holds the renderer back until nothing waits
			// (onControlsFieldsReady), and the form opens without it.
			this.isRendererDeferred = Boolean(this.$refs.settingsForm?.querySelector(PENDING_FIELD_SELECTOR));
			if (!this.isRendererDeferred)
			{
				callAfterFormRender(this);
			}

			this.setRenderedForm(this.$refs.settingsForm);
		},

		/**
		 * The fields of one wave drawn after the opening: the same pass over them the opening made over
		 * the form, and the pristine state takes them in.
		 */
		onControlsFieldsDrawn(nodes: Array<HTMLElement>): void
		{
			const nodeContext = this.expressionBuilderContext();
			nodes.forEach((node: HTMLElement) => mountExpressionBuilders(node, nodeContext));
			for (const handler of this.requiredErrorHandlers)
			{
				if (nodes.includes(handler.operatedControl))
				{
					// The sign keeps the own description of the control the error moves onto, and the clear
					// gives it back instead of leaving the link to the removed alert.
					const operable = locateOperableControl(handler.operatedControl);
					const ownDescription = operable?.getAttribute('aria-describedby') ?? null;
					handler.operatedControl = moveFieldErrorToDrawnControl(handler.operatedControl);
					if (handler.operatedControl === operable)
					{
						Dom.attr(operable, 'aria-describedby', ownDescription);
						markOperableInvalid(operable, handler.alert.id);
					}
				}
			}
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
				callAfterFormRender(this);
			}
			finally
			{
				this.isRunningAfterFormRender = false;
			}
			this.refreshPristineFormData();
		},

		/**
		 * The code of the form changes it after the opening - a field drawn late, the answer of the server
		 * for it, the renderer of the activity - and an untouched form stays untouched over that.
		 */
		refreshPristineFormData(): void
		{
			if (this.settingsForm && !this.hasUserInput)
			{
				this.capturePristineFormData();
			}
		},

		expressionBuilderContext(): Object
		{
			return {
				block: this.block,
				portId: this.targetRulePortId,
				connectedBlocks: this.connectedBlocks,
				sourceContext: this.connectedBlocksContext.sourceContext,
				// An action is executed by a workflow that has already started, so its
				// fields keep the full set of template sources even under a trigger.
				evaluationStage: EVALUATION_STAGE.IN_STARTED_WORKFLOW,
			};
		},

		/**
		 * Single entry point for every branch that puts a form on screen: everything below is work over
		 * the rendered controls, so there is nothing to run it on earlier.
		 */
		setRenderedForm(form: HTMLFormElement | null): void
		{
			this.settingsForm = form;
			mountExpressionBuilders(this.settingsForm, this.expressionBuilderContext());
			this.syncDeletedProjectFields();
			this.capturePristineFormData();
			this.registerBrokenLinkForm();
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

		clearForm(): void
		{
			this.cleanupFormResources();
			this.renderedControlsMap = null;
			this.nodeControls = null;
			// The references belong to the markup that is going away. Emptied here and not on a closing:
			// a warning closed by the user comes back with the references of the next load, and that is
			// what tells the two apart.
			this.legacyBrokenLinks = [];
			this.autofillMap = null;
			this.autofillRequiredFields = [];
			this.autofillConflicts = [];
			this.autofillSnapshotRestoreRequestId = null;
			// The snapshot describes the form going away: the next render takes its own.
			this.pristineFormData = null;
			// The record belongs to the form that is going away: the same component instance serves the
			// next action and the next document type, where the very same field code means another field.
			this.autoFilledValues = {};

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
			this.clearRequiredFieldErrors();
			this.controlsRenderAbort?.abort();
			this.controlsRenderAbort = null;
			this.releaseControlsRender?.();
			this.releaseControlsRender = null;
			this.writeFieldValue = null;
			this.disconnectProjectFieldStateObservers();
			if (this.rendererInstance && Type.isFunction(this.rendererInstance.destroy))
			{
				this.rendererInstance.destroy();
			}
			this.rendererInstance = null;
			this.settingsForm = null;
		},

		getFormData(knownSnapshot: ?Object = null): ExtractedFormData | null
		{
			return this.extractFormData(this.settingsForm, knownSnapshot);
		},

		/**
		 * The form as its render left it: the snapshot an untouched form is told by. Taken where the
		 * form reaches the screen with its initial values already in the controls, and only for the
		 * structural form of the general settings: every other form commits what it reads anyway.
		 */
		capturePristineFormData(): void
		{
			this.pristineFormData = this.isBaseSettings ? this.getFormData() : null;
		},

		/**
		 * Whether the form still shows what its own render put on screen and nothing of it has been
		 * committed: the block was never touched, so there is nothing to write. Only a form that took
		 * a snapshot of its render is judged, and the snapshot is read off this very form, so a second
		 * live form of another input answers for itself alone.
		 */
		isUntouchedRenderedForm(formData: ?Object): boolean
		{
			return (
				!Type.isPlainObject(this.construction.expression?.rawActivityData)
				&& Type.isPlainObject(this.pristineFormData)
				&& Type.isPlainObject(formData)
				&& this.isSameFormData(formData, this.pristineFormData)
			);
		},

		/**
		 * `id` is left out of the comparison: without an activity_id it falls back to a fresh unique id
		 * on every read, while its meaningful source is part of the compared form data itself.
		 */
		isSameFormData(formData: Object, other: Object): boolean
		{
			return deepEqual({ ...formData, id: null }, { ...other, id: null });
		},

		/**
		 * Runs on every keystroke in any control of the form, so the whole pass reads the form once: the
		 * snapshot travels through the steps below and is retaken only where one of them writes.
		 */
		onChange(): void
		{
			// A change the renderer raises is the render itself: the general settings stay untouched over it.
			if (this.isBaseSettings && this.isRunningAfterFormRender)
			{
				return;
			}

			this.hasUserInput = true;
			const hasManuallyEditedAutoFields = this.dropManuallyEditedAutoFields();

			let snapshot = null;
			if (
				(hasManuallyEditedAutoFields || this.autofillConflicts?.length)
				&& !this.isReapplyingRelationFields
			)
			{
				this.isReapplyingRelationFields = true;
				try
				{
					snapshot = this.reapplyClearedRelationFields();
				}
				finally
				{
					this.isReapplyingRelationFields = false;
				}
			}

			const previousTypeId = this.construction.expression?.rawActivityData?.dynamic_type_id
				?? this.activityData?.Properties?.DynamicTypeId
			;
			const rawActivityData = this.getFormData(snapshot);
			// Mounting the form and the change events its own render raises are not the user filling it
			// in, so the block an input was created with keeps its null state until a real edit.
			if (this.isBaseSettings && this.isUntouchedRenderedForm(rawActivityData))
			{
				return;
			}

			this.changeRuleExpression(this.construction, { rawActivityData });

			if (
				this.actionId?.toLowerCase() === 'crmcreatedynamicactivity'
				&& rawActivityData
				&& String(rawActivityData.dynamic_type_id ?? '') !== String(previousTypeId ?? '')
			)
			{
				void this.init({ recomputeAutofill: true });
			}
		},

		extractFormData(form: HTMLFormElement | null, knownSnapshot: ?Object = null): ExtractedFormData | null
		{
			if (!form)
			{
				return null;
			}

			const formData = knownSnapshot ?? ajax.prepareForm(form).data;

			return {
				...formData,
				activityType: this.actionId,
				templateId: this.store?.templateId ?? 0,
				draftId: this.store?.draftId ?? 0,
				authoringDocumentType: this.store?.documentType,
				documentType: this.propertiesDialogDocumentType,
				id: Type.isStringFilled(formData.activity_id) ? formData.activity_id : createUniqueId(),
			};
		},

		getPropertyDialogDocumentType(selectedDocument: ?string): Array<string>
		{
			return resolvePropertyDialogDocumentType({
				action: this.action,
				fixedDocumentType: this.nodeSettings?.fixedDocumentType,
				workflowDocumentType: this.documentType,
				selectedDocument,
				resolveSelectedDocumentType: () => {
					return evaluateActionExpressionDocumentType(this.connectedBlocks, selectedDocument);
				},
			});
		},

		onFormClick(event: MouseEvent): void
		{
			handleBpSelectorButtonClick(event, {
				form: this.settingsForm,
				store: this.store,
				block: this.block,
				portId: this.targetRulePortId,
				connectedBlocks: this.connectedBlocks,
				sourceContext: this.connectedBlocksContext.sourceContext,
				evaluationStage: EVALUATION_STAGE.IN_STARTED_WORKFLOW,
				onChange: () => this.onChange(),
			});
		},
	},
	template: `
		<Loader v-if="status === Status.Loading"/>
		<form
			v-if="renderedControlsMap"
			id="form-settings-extended"
			ref="settingsForm"
			@click.capture="onFormClick"
			@input.capture="onFormValueEvent"
			@change.capture="onFormValueEvent"
			v-form-input-tracker="onChange"
		>
			<div
				v-for="field in nodeControls"
				:key="field.fieldName"
				class="node-settings-edit-box"
				:class="{ hidden: field.property.Hidden }"
				:id="'row_' + field.fieldName"
				:data-testid="'bizprocdesigner-action-field-row-' + field.fieldName"
			>
				<div
					v-if="shouldShowFieldLabel(field)"
					class="edit-action-expression-form__label"
					:class="{
						'--required': shouldShowRequiredMark(field) && !isDeletedProjectSelected(field),
						'--project-deleted': isDeletedProjectSelected(field),
					}"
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
				<div class="field-row" v-bx-control="renderedControlsMap[field.controlId]"></div>
			</div>
		</form>
		<!-- The warning stands over the markup of the dialog and not inside it: the old one stood
			first in it anyway. -->
		<template v-else>
			<ConstructionFormBrokenLinks
				:constructionId="construction.id"
				:items="legacyBrokenLinks"
			/>
			<div
				@click.capture="onFormClick"
				@input.capture="onFormValueEvent"
				@change.capture="onFormValueEvent"
				v-form-input-tracker="onChange"
				ref="contentContainer"
			></div>
		</template>
		<TestRunNodeSection
			v-if="block && construction.id"
			:blockId="block.id"
			:constructionId="construction.id"
		/>
	`,
};

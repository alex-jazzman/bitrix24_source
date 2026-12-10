import { type BlockType, type PortTypes } from '../types';

export const BLOCK_TYPES: { [string]: string } = Object.freeze({

	SIMPLE: 'simple',
	TRIGGER: 'trigger',
	COMPLEX: 'complex',
	TEMPLATE_BLOCK: 'templateBlock',
	TOOL: 'tool',
	FRAME: 'frame',
	SERVICES: 'services',
	OPERATORS: 'operators',
	POOL: 'pool',
	COMMENT: 'comment',
});

export const BLOCK_TYPES_WITHOUT_SETTINGS = [
	BLOCK_TYPES.FRAME,
	BLOCK_TYPES.POOL,
	BLOCK_TYPES.COMMENT,
];

/**
 * The block types that are background containers of the canvas: they lie under the nodes they cover
 * instead of pushing them away. The canvas map takes the list as is and draws these types first,
 * with the fill of a frame.
 */
export const BACKDROP_BLOCK_TYPES: $ReadOnlyArray<BlockType> = Object.freeze([BLOCK_TYPES.FRAME, BLOCK_TYPES.POOL]);

/**
 * Whether a block of this type is a background container of the canvas. Asked wherever a container
 * has to be told apart from an ordinary block outside the diagram itself - dropping one from the
 * catalog, copying one into the clipboard, where the flag must be written while the original is still
 * on the canvas, and the automatic layout, which makes a rigid group of each container.
 */
export function isBackdropBlockType(type: ?BlockType): boolean
{
	return BACKDROP_BLOCK_TYPES.includes(type);
}

export const DATA_VIEWS_ALLOWED_BLOCK_TYPES: Array<BlockType> = Object.freeze([
	BLOCK_TYPES.COMPLEX,
]);

export function isDataViewsAllowedBlockType(type: ?BlockType): boolean
{
	return DATA_VIEWS_ALLOWED_BLOCK_TYPES.includes(type);
}

/**
 * Whether a block of this type may keep rules of its own input ports. Port rules are a complex-node
 * capability: a node translated to the unified panel (a trigger or a base node) keeps its port set
 * fixed, so it must neither gain nor lose input ports here. One answer for the form that offers the
 * rules section and for the preview that decides whether a port may be removed, so the two parts of
 * the same panel cannot drift apart.
 */
export function isPortRulesAllowedBlockType(type: ?BlockType): boolean
{
	return type === BLOCK_TYPES.COMPLEX;
}

/**
 * When the server computes the construction whose value sources are being listed. Base settings of a
 * node and its condition are read before the workflow starts; its action and its filter belong to a
 * workflow that is already running.
 */
export const EVALUATION_STAGE: { [string]: string } = Object.freeze({
	BEFORE_WORKFLOW_START: 'beforeWorkflowStart',
	IN_STARTED_WORKFLOW: 'inStartedWorkflow',
});

// Template sources that exist before the workflow starts. The rules of a trigger are checked on a
// stub workflow (ApplyRulesChecker + TriggerStageWorkflowFactory): it is initialized with no
// parameters and no variables, so {=Template:} and {=Variable:} resolve to an empty value there,
// while constants are read through the template id that stub workflow carries.
const TEMPLATE_SOURCES_BEFORE_WORKFLOW_START = new Set(['CONSTANTS']);

/**
 * Whether the template source (`PARAMETERS`, `VARIABLES`, `CONSTANTS`) may be offered for a
 * construction of a block of this type. One answer for every source list of a node — the field
 * selector of its condition and the value selector its base settings, action fields and filters
 * open — so what the parts of the same node offer cannot drift apart.
 *
 * Only a trigger loses sources, and only where the server reads the construction before the start:
 * its base settings (the Properties the rule check initializes the trigger from) and its condition
 * (evaluated on the same stub workflow). The action of a trigger runs after it fired and the results
 * of its filter are published onto the activity of a running workflow, so there parameters and
 * variables do exist and the full list stays available.
 *
 * The stage a caller left out is taken for «before the start»: an unknown construction gets the
 * narrower list, which is the safer of the two errors — what it hides stays writable by hand and
 * keeps working where it is already saved, while offering a source the trigger resolves to nothing
 * would build a setting that silently reads an empty value.
 */
export function isTemplateSourceAvailableForBlockType(
	type: ?BlockType,
	sourceKey: string,
	stage: string = EVALUATION_STAGE.BEFORE_WORKFLOW_START,
): boolean
{
	if (type !== BLOCK_TYPES.TRIGGER || stage === EVALUATION_STAGE.IN_STARTED_WORKFLOW)
	{
		return true;
	}

	return TEMPLATE_SOURCES_BEFORE_WORKFLOW_START.has(sourceKey);
}

export const PORT_TYPES: { [string]: PortTypes } = Object.freeze({
	input: 'input',
	output: 'output',
	aux: 'aux',
	topAux: 'topAux',
	inputRelation: 'inputRelation',
	outputRelation: 'outputRelation',
});

// Type the panel gives the current-rule descriptor of the rules container of a node without input
// ports (the transport keys that container by PORTLESS_RULES_KEY). Deliberately outside PORT_TYPES:
// consumers branching on a port type must not take the container for a port of the node.
export const PORTLESS_RULE_TYPE = 'portless';

// Properties that belong to the unified panel and not to the settings form of the node it serves: the
// panel keeps its own bookkeeping among the properties of that very activity and re-writes it after every
// save (ConvertRuleCommand::execute), so a node saved through the panel carries all of them. None is a
// state of the form: the form neither shows them nor may be built against them as the context of its
// property map, and a state holding nothing but these is a state with nothing to inherit.
// The list mirrors the whole server-side set (UnifiedPanelDescriptorProvider::getServicePropertyNames()),
// which a client cannot ask for here, the NotFilled mark included: it is the verdict of the panel over its
// own cards, written by the very save that left one unfinished (Complex::markActivityFilled), so a node
// whose cards were never finished carries the mark and nothing of the form - and a form seeded from it
// would be taken for a saved one, losing the defaults of its property map.
export const NODE_SERVICE_PROPERTIES: $ReadOnlyArray<string> = Object.freeze([
	'Rules',
	'NodeCondition',
	'FilterSettings',
	'FilterReturnPropertiesMap',
	'RelationReturnPropertiesMap',
	'Links',
	'InputNames',
	'OutputNames',
	'Relations',
	'NotFilled',
]);

// Properties the server rebuilds on save from the rest of the node (an activity with ADDITIONAL_RESULT),
// whatever a person entered. Only `Return` is such; the other ADDITIONAL_RESULT properties are either
// service ones (NODE_SERVICE_PROPERTIES above) or chosen by a person and are not listed here.
export const DERIVED_PROPERTIES: $ReadOnlyArray<string> = Object.freeze(['Return']);

export const ACTIVATION_STATUS = Object.freeze({
	ACTIVE: 'Y',
	INACTIVE: 'N',
});

export const PROPERTY_TYPES: { [string]: string } = Object.freeze({
	DOCUMENT: 'document',
});

export const RELATION_PACKAGE_SETTINGS_KEY = 'relationPackage';

export const RELATION_PACKAGE_ROLES: { [string]: string } = Object.freeze({
	SOURCE_DOCUMENT: 'sourceDocument',
	TARGET_FIELD: 'targetField',
});

// Own entity-selector entity of the designer instead of the base bizproc one: it answers with the
// same document fields plus what the contributors of this module add. Not registered through an
// entity-selector config.php, so every dialog has to state `dynamicLoad` itself.
export const DOCUMENT_FIELDS_ENTITY_ID = 'bizprocdesigner-document';

export const SHARED_TOAST_TYPES = Object.freeze({
	WARNING: 'warning',
});

export const COMPLEX_NODE_PORT_LABELS: { [string]: string } = Object.freeze({
	inputRule: 'G',
	outputRule: 'E',
	relation: 'NG',
	aux: 'T',
});

export const MAX_AUX_COUNT = 5;

export const BX_FLAG_YES = 'Y';
export const BX_FLAG_NO = 'N';

/**
 * Injection key of a boolean the canvas of the editor provides as `true`. A node on the canvas is a named
 * group whose name already says its kind, title and publish state, so the texts of its card that only
 * repeat them - the title, the top panel title, the publish labels - leave the accessibility tree.
 * Outside the canvas (the settings panel, the catalog) nothing provides the key, and the texts are read.
 */
export const NODE_CARD_DUPLICATE_TEXT_HIDDEN = Symbol('nodeCardDuplicateTextHidden');

export const TITLE_FIELD_NAME = 'title';

export const TEMPLATE_DATA_TEMPLATE_SOURCE_TYPE = Object.freeze({
	CONSTANT: 'template_constant',
	VARIABLE: 'template_variable',
});

export const TEMPLATE_DEFAULT_DATA_TYPE = 'string';

export const COMPUTE_VALUE_PREFIXES: { [string]: string } = Object.freeze({
	CONSTANT: 'Constant',
	VARIABLE: 'Variable',
});

export const NODE_SETTINGS_TABS = Object.freeze({
	basic: 'basic',
	rules: 'rules',
});

/** The only way into the process data window: the menu item and the publication error handler emit it (EVENT-01). */
export const PROCESS_DATA_EVENTS = Object.freeze({
	OPEN: 'BizprocDesigner.ProcessData.Open',
});

/** The only way into the library window: the menu items of the editor emit it. */
export const FRAGMENT_LIBRARY_EVENTS = Object.freeze({
	OPEN: 'BizprocDesigner.FragmentLibrary.Open',
	// A selection on its way into the library. The menu of a group selection reaches the dialog through
	// the widget it belongs to; the menu of a single node is built by the mediator, which has no such
	// widget above it, so the two entry points meet at this event instead.
	SAVE: 'BizprocDesigner.FragmentLibrary.Save',
});

/**
 * The mark a row led to by a reference of the broken-links warning carries while the eye finds it.
 * Both panels wear the same one: the rule of the accent is written once, next to the warning itself
 * (`shared/ui/broken-links-notice/style.css`), and the row of a field is the same row on both sides.
 */
export const BROKEN_LINK_HIGHLIGHT_CLASS = '--broken-link-target';

/**
 * Same length as the `2.5s` of the `--broken-link-target` accent in the stylesheet: the class is taken
 * off exactly when its animation ends. Changing one side alone leaves the accent either cut short or
 * stuck on the row, so both records name each other.
 */
export const BROKEN_LINK_HIGHLIGHT_DURATION = 2500;

/**
 * How long the panel waits for the form of a construction to report itself before it settles for the
 * card of that construction. The wait ends at one of three answers the panel already has - the form
 * registered, the form left the screen, the loading failed - and this deadline is only for the fourth
 * case, where none of them ever comes.
 *
 * Measured 2026-09-17 on the two forms the approach can reach, seven cold presses each, from the press
 * to the row of the field being marked (`chart.bundle` on a local stand, one worker):
 *  - `Task2Activity` inside `TasksComplexActivity`, 43 controls, the heaviest dialog that comes as
 *    ready HTML - 1797 / 2100 / 3059 ms (min / median / max);
 *  - the relation form of `CrmGetConversionDataActivity`, the branch the server describes by controls -
 *    2283 / 2706 / 2765 ms.
 * Three times the worst of those, rounded: a stand three times slower than the measured one still ends
 * at the field. The previous 3000 ms sat inside that very spread, so the first press on a construction
 * ended at the card as often as not.
 *
 * Not longer than that, and the reason is what the deadline costs. A press is answered for the eye at
 * once - the card is scrolled to, focused and ringed before any waiting starts - so what the deadline
 * holds back is the spoken outcome alone. On a machine loaded to saturation the same presses took up
 * to 13,2 s, and covering that band would turn a form that never answers into thirteen seconds of
 * silence for whoever listens rather than looks. Such a load belongs to a test run of several browsers
 * at once and not to a portal, so it is deliberately left outside.
 *
 * Longer than the accent above either way, so an outcome never lands while a mark already set is still
 * burning.
 *
 * The deadline is a regular path and not only the case of a form that never answered: a render that
 * was cancelled, a property dialog that answered with nothing, a form that never reached its own
 * point of readiness - all of them end here.
 */
export const BROKEN_LINK_FORM_WAIT_TIMEOUT = 10000;

/**
 * How long the row of a field an approach ended at may take its focus back from the form it stands
 * in. A form that arrives after the press is still mounting when it registers itself
 * (`setRenderedForm`), and the approach puts the focus on the row in the middle of that mounting -
 * so the tail of the mounting overrides it. The legacy dialog does exactly that on a timer of its
 * own: `setTimeout(() => table.querySelector('#bpastitle')?.focus(), 100)` in
 * `bizprocdesigner/admin/bizproc_activity_settings.php`, the title control of the action.
 *
 * Measured 2026-09-17 on the cold path of `Task2Activity`: the row took the focus at 7530 ms and
 * `textarea#bpastitle` took it away at 7586 - 56 ms later, the remainder of that 100 ms timer.
 * Three times the timer of the dialog and five times the measured theft, which leaves room for a
 * slower stand while staying far short of the accent above: the window is closed long before the
 * mark itself comes off the row.
 *
 * A window and not a guard standing all the time: what is worth taking back is the focus of the
 * very mounting the approach was waiting for, and nothing later. Whoever moves the focus themselves
 * keeps it, whenever they do it.
 */
export const BROKEN_LINK_FOCUS_RECAPTURE_WINDOW = 300;

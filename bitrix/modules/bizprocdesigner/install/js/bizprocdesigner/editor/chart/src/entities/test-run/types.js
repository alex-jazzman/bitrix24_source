/** Normalized presentation of a field, `FieldType::normalizeProperty`: what `renderControl` is given. */
export type TestRunFieldProperty = {
	Id: string | null;
	Type: string | null;
	BaseType: string | null;
	Name: string | null;
	Description: string | null;
	Multiple: boolean;
	Required: boolean;
	Options: mixed;
	Settings: { [string]: mixed } | null;
	Default: mixed;
};

/** A node the field is referred to by, an entry of `FieldDescription::usedIn`. */
export type TestRunFieldUsage = {
	blockId: string;
	title: string;
};

/** Where the initial value of a field comes from, `InitialValueResolver::SOURCE_*`. */
export type TestRunFieldValueSource = 'saved' | 'default' | 'sample' | 'empty' | 'production';

/**
 * One field of the form, `Dto\FieldDescription`. `lastValue` and `usedIn` are declared by the server and
 * stay empty until the sources filling them are supported. `value` is the initial value of the control,
 * null when the field starts empty; `inputMode` is `time` for an output the run enters as a moment of today.
 */
export type TestRunField = {
	name: string;
	title: string;
	property: TestRunFieldProperty;
	lastValue: mixed;
	usedIn: TestRunFieldUsage[];
	value: mixed;
	valueSource: TestRunFieldValueSource;
	inputMode: '' | 'time';
};

export type TestRunDocumentSource = 'create' | 'select' | 'none';

/**
 * Where the document of the run comes from, `RunForm::toArray()['document']`. `source` is the one offered by
 * default; `createFields` come only with `canCreate`, `selector` only with `canSelect`; `selector.options` are
 * the options of its entity, sent only when there are any. `savedDocumentId` is the document the saved run went
 * on, as the selector gave it.
 */
export type TestRunDocument = {
	source: TestRunDocumentSource,
	canCreate: boolean,
	canSelect: boolean,
	createFields: TestRunField[],
	selector: { entityId: string, options?: { [key: string]: mixed } } | null,
	savedDocumentId: string | null,
};

/** The form of a run, `Dto\RunForm::toArray()`. */
export type RunForm = {
	draftId: number;
	draftRevision: number;
	trigger: {
		blockId: string,
		title: string,
	};
	returnFields: TestRunField[];
	/** Document type of the trigger, three parts: the controls of the forms are rendered by it. */
	documentType: string[];
	document: TestRunDocument;
	hasProductionRun: boolean;
	/** The plan of the run and its token come only while the plan is on for the server. */
	summary?: RunSummary | null;
	planToken?: string;
};

/**
 * One action of the plan of a run. `activityPath` leads from the node of the canvas to the action, so a path
 * longer than one names an action nested in that node. `reason` is for the server and is never shown.
 */
export type RunSummaryItem = {
	activityPath: string[];
	activityRef: { blockId: string };
	title: string;
	targets: string[];
	reason: string;
	reasonCode?: string;
	portId?: string;
};

/**
 * A value of the intent block: `key` is set in `pairs`, `full_length` (in characters) on a value cut by
 * the budget of the record.
 */
export type TestRunIntentValue = {
	text: string;
	key?: string;
	full_length?: number;
};

/** A target of the SIDE_EFFECT declaration; `more` is the number of values left out. */
export type TestRunIntentTarget = {
	id: string;
	class: 'empty' | 'not_computed' | 'users' | 'contact' | 'url' | 'id' | 'text';
	values: TestRunIntentValue[];
	more?: number;
};

/** A field of the settings of the node; `json` holds one value, the compact JSON as a string. */
export type TestRunIntentField = {
	label: string;
	kind: 'text' | 'pairs' | 'json' | 'files' | 'set';
	values: TestRunIntentValue[];
	more?: number;
};

/** What the node would do, the `intent` of a `test_run_decision` record. */
export type TestRunIntent = {
	targets: TestRunIntentTarget[];
	fields: TestRunIntentField[];
	truncated?: boolean;
};

/** The decision the run took on a node, read from its `test_run_decision` record. */
export type TestRunNodeDecision = {
	decision: 'skipped' | 'pinned' | 'substituted';
	reasonCode: string | null;
	port: number | null;
	intent: TestRunIntent | null;
};

/** What a run skips, runs on test data, takes pinned and runs for real; the trigger runs for real. */
export type RunSummary = {
	skipped: RunSummaryItem[];
	withTestData: RunSummaryItem[];
	pinned: RunSummaryItem[];
	executed: RunSummaryItem[];
};

/** The summary of the run the user finished last on the template and the trigger node the run started from. */
export type LastRun = {
	sessionId: number;
	blockId: string;
	summary: RunSummary;
};

/**
 * The run the user has open on the template: `Dto\ActiveRun::toArray()` plus the `documentUrl` built by
 * the controller. `documentId` is the three parts of the identifier of bizproc, `startTime` is unix
 * seconds. The documentless type has no address of its own, so the url is shown nowhere.
 */
export type ActiveRun = {
	sessionId: number;
	workflowId: string | null;
	documentId: string[];
	blockId: string;
	draftId: number;
	startTime: number;
	documentUrl: string | null;
	/** Nodes the process waits in: a skip of the wait closes them. */
	waitingBlockIds: string[];
	summary?: RunSummary | null;
	/** Tasks the process of the run waits for; absent while the side effects of the run are off. */
	pendingTasks?: PendingTask[];
};

/** A button of the standard answer of a task, `getTaskControls`: the answer sends `{[NAME]: VALUE}`. */
export type PendingTaskButton = {
	NAME: string;
	VALUE: string;
	TEXT: string;
	TARGET_USER_STATUS: number;
	STYLE: string | null;
};

/**
 * A task the process of the run waits for, `Dto\PendingTask::toArray()`. The owner of the session answers
 * his own task: an inline one by its buttons, one with fields by the standard form. A task of other test
 * executors names whom it waits for and has no buttons. `blockId` is null for an action inside a node.
 */
export type PendingTask = {
	taskId: number;
	blockId: string | null;
	title: string;
	isInline: boolean;
	isOwnTask: boolean;
	buttons: PendingTaskButton[];
	waitingUserNames: string[];
	/** All the executors the task waits for, `waitingUserNames` names the first of them; absent in old bizproc. */
	waitingUserCount?: number;
};

/** The run the user started last on the template, the one `TestRun.repeat` goes again. */
export type SavedRun = {
	blockId: string;
};

/** Answer of `TestRun.start`: the session to watch and the document the run went on. */
export type StartedRun = {
	sessionId: number;
	workflowId: string | null;
	documentId: string[];
	documentUrl: string | null;
	summary?: RunSummary | null;
};

/** The document of the run as `start` takes it: fields of a new one or the id of an existing one. */
export type TestRunDocumentPayload =
	| { source: 'create', fields: { [fieldName: string]: mixed } }
	| { source: 'select', documentId: string | number | null }
;

/**
 * What the dialog sends to start a run. Values are keyed by the name of the output and go as the control
 * of the field gave them: normalizing them is the business of the server. The document-less type sends
 * no document.
 */
export type StartTestRunPayload = {
	blockId: string;
	draftId: number;
	draftRevision: number;
	values: { [fieldName: string]: mixed };
	document?: TestRunDocumentPayload;
	planToken?: string;
};

export type ProductionValuesRequest = {
	templateId: number;
	blockId: string;
	draftId: number;
	draftRevision: number;
};

export type ProductionValuesSnapshot = {
	id: number;
	triggeredAt: number;
};

export type ProductionValuesOmission = {
	name: string;
	reason: string;
	title?: string;
};

export type ProductionValuesResponse = {
	state: 'ready' | 'partial' | 'unavailable';
	reason: string | null;
	snapshot: ProductionValuesSnapshot | null;
	patch: {
		returnValues: { [fieldName: string]: mixed };
		documentFields: { [fieldName: string]: mixed };
		documentSource: 'create' | 'none';
	} | null;
	omitted: {
		returnFields: ProductionValuesOmission[];
		documentFields: ProductionValuesOmission[];
		totalCount: number;
	};
};

/** Id of the structured property the buttons constructor edits (DTO-01). */
export const BUTTONS_PROPERTY: string = 'Buttons';

/** Id of the structured property the response fields constructor edits (DTO-01). */
export const RESPONSE_FIELDS_PROPERTY: string = 'ResponseFields';

/**
 * The mode of the response fields is an ordinary SELECT of the form, and the constructor of the fields
 * follows it: the list is edited only while the author asked for fields of their own (AC-014).
 */
export const FIELDS_MODE_PROPERTY: string = 'FieldsMode';

export const FIELDS_MODE_NONE: string = 'none';
export const FIELDS_MODE_CUSTOM: string = 'custom';

/** Id of the structured property the deadline constructor edits (DTO-01). */
export const DEADLINE_PROPERTY: string = 'Deadline';

/** Id of the structured property the constructor of the overdue action edits (DTO-01). */
export const OVERDUE_ACTION_PROPERTY: string = 'OverdueAction';

/**
 * Logical name of the standard control the recipients of the reassignment are edited by (`controlIds` of
 * the dialog). They are not part of the structured property: the control is an ordinary user field of the
 * form, and the server merges what it sent into the property on save.
 */
export const OVERDUE_RECIPIENTS_CONTROL: string = 'overdueRecipients';

/** Id of the structured property the reminders constructor edits (DTO-01). */
export const REMINDERS_PROPERTY: string = 'Reminders';

/** Id of the structured property the constructor of the rules of the chain edits (C2). */
export const CHAIN_RULES_PROPERTY: string = 'ChainRules';

/**
 * Rows of the settings form carry the property they were rendered for (`properties_dialog.php`), so a
 * row of a field the node does not read in the chosen mode can be hidden by the constructor.
 */
export const FORM_ROW_TESTID_PREFIX: string = 'bizproc-task-node-row-';

/**
 * Whether the task has a deadline at all is an ordinary BOOL field of the form (AC-032), and the three
 * constructors of the deadline only follow it: the dialog renders it as a SELECT of `Y` and `N`.
 */
export const DEADLINE_ENABLED_PROPERTY: string = 'DeadlineEnabled';

export const DEADLINE_ENABLED_VALUE: string = 'Y';

/**
 * Whether the node walks the steps of a chain one by one is an ordinary BOOL field of the form as well.
 * Which field that is and what value of it means the mode is on, the constructor is told by the dialog
 * (C3, `runtimeData.taskNodeSettings`); these two are used only while a dialog declared neither - an
 * older portal, a failed load - and are the values the activity ships with today.
 */
export const DEFAULT_SEQUENTIAL_PROPERTY: string = 'Sequential';

export const DEFAULT_SEQUENTIAL_ENABLED_VALUE: string = 'Y';

/** Ordinary field of the form the steps of the chain come from: the result of the node of the choice. */
export const CHAIN_SOURCE_PROPERTY: string = 'ChainSource';

/**
 * How the deadline is set. Belongs to the form and not to the configuration: the shape the deadline
 * travels in follows from it (DTO-01 holds either a duration or a date, never both).
 */
export const DEADLINE_MODE_DURATION: string = 'duration';
export const DEADLINE_MODE_DATE: string = 'date';

export const DEADLINE_MODE_PHRASES: Readonly<Record<string, string>> = Object.freeze({
	duration: 'BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_MODE_DURATION',
	date: 'BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_MODE_DATE',
});

/** What happens once the deadline has passed. There is no "keep waiting" among the two (AC-034). */
export const OVERDUE_ACTION_AUTO_REJECT: string = 'autoReject';
export const OVERDUE_ACTION_REASSIGN: string = 'reassign';

export const OVERDUE_ACTION_PHRASES: Readonly<Record<string, string>> = Object.freeze({
	autoReject: 'BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_AUTO_REJECT',
	reassign: 'BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_REASSIGN',
});

/** Length of a time unit in seconds; mirrors `Duration::toSeconds()` of the activity. */
export const DURATION_TYPE_SECONDS: Readonly<Record<string, number>> = Object.freeze({
	s: 1,
	m: 60,
	h: 3600,
	d: 86400,
});

/**
 * Names of the time units, all four values of the `DurationType` enum of the activity: a unit the
 * runtime accepts has to be shown and kept by the form, otherwise reopening a node would silently
 * rewrite the interval it was saved with.
 */
export const DURATION_TYPE_PHRASES: Readonly<Record<string, string>> = Object.freeze({
	s: 'BIZPROC_TASK_NODE_ACTIVITY_DURATION_TYPE_SECOND',
	m: 'BIZPROC_TASK_NODE_ACTIVITY_DURATION_TYPE_MINUTE',
	h: 'BIZPROC_TASK_NODE_ACTIVITY_DURATION_TYPE_HOUR',
	d: 'BIZPROC_TASK_NODE_ACTIVITY_DURATION_TYPE_DAY',
});

/**
 * The same unit inside a sentence ("за 2 дн. до срока"): the name of a unit does not agree with a
 * number, so the sequence of the reminders (AC-040) has phrases of its own.
 */
export const REMINDER_SEQUENCE_PHRASES: Readonly<Record<string, string>> = Object.freeze({
	s: 'BIZPROC_TASK_NODE_ACTIVITY_REMINDER_SEQUENCE_SECOND',
	m: 'BIZPROC_TASK_NODE_ACTIVITY_REMINDER_SEQUENCE_MINUTE',
	h: 'BIZPROC_TASK_NODE_ACTIVITY_REMINDER_SEQUENCE_HOUR',
	d: 'BIZPROC_TASK_NODE_ACTIVITY_REMINDER_SEQUENCE_DAY',
});

export const DEFAULT_DURATION_TYPE: string = 'd';

/** Value of an interval the author has just added and has not typed anything into yet. */
export const DEFAULT_DURATION_VALUE: number = 1;

/** Distance between neighbours of the display order, so one move does not renumber the rest by one. */
export const SORT_STEP: number = 10;

/**
 * Used while the dialog has declared no limit of its own (`runtimeData.taskNodeSettings`). Each one
 * mirrors the constant the activity validates by: `ButtonSlotMap::MAX_BUTTONS`,
 * `ResponseFieldCollection::MAX_FIELDS` and `ReminderPlan::MAX_OFFSETS`.
 */
export const DEFAULT_BUTTONS_LIMIT: number = 3;
export const DEFAULT_RESPONSE_FIELDS_LIMIT: number = 20;
export const DEFAULT_REMINDERS_LIMIT: number = 10;

/** Mirrors `ResponseField::MAX_OPTIONS`: the options of one list field the save accepts (SET-01). */
export const DEFAULT_RESPONSE_FIELD_OPTIONS_LIMIT: number = 50;

export const FALLBACK_BUTTON_STYLE: string = 'ui-btn-primary';

/** A multi-line answer: the type of the field the author never asked for (AC-015). */
export const FALLBACK_RESPONSE_FIELD_TYPE: string = 'text';

/** A list of options: the only type an option and a dependency belong to (DTO-01). */
export const RESPONSE_FIELD_TYPE_SELECT: string = 'select';

/**
 * Names of the types a response field may carry. The whitelist itself comes from the dialog
 * (`runtimeData.taskNodeSettings.responseFieldTypes`), so a type added to the activity later is shown
 * by its own code until a phrase for it arrives.
 */
export const RESPONSE_FIELD_TYPE_PHRASES: Readonly<Record<string, string>> = Object.freeze({
	string: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_STRING',
	text: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_TEXT',
	int: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_INT',
	double: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_DOUBLE',
	bool: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_BOOL',
	date: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_DATE',
	datetime: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_DATETIME',
	user: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_USER',
	select: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_SELECT',
});

/**
 * Names of the styles of the ui.buttons palette. The style carries no meaning for the process, so a
 * phrase names a colour and not a role. The palette itself comes from the dialog: a value added to it
 * later is shown by its own code until a phrase for it arrives.
 */
export const BUTTON_STYLE_PHRASES: Readonly<Record<string, string>> = Object.freeze({
	'ui-btn-primary': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_PRIMARY',
	'ui-btn-primary-dark': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_PRIMARY_DARK',
	'ui-btn-secondary': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_SECONDARY',
	'ui-btn-success': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_SUCCESS',
	'ui-btn-success-light': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_SUCCESS_LIGHT',
	'ui-btn-danger': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_DANGER',
	'ui-btn-danger-dark': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_DANGER_DARK',
	'ui-btn-danger-light': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_DANGER_LIGHT',
	'ui-btn-light': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_LIGHT',
	'ui-btn-light-border': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_LIGHT_BORDER',
	'ui-btn-link': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_LINK',
});

/**
 * Ordinary fields of the form the preview shows the task by: the dialog renders them itself, so the
 * preview reads them from the form and not from a constructor.
 */
export const TASK_NAME_PROPERTY: string = 'TaskName';
export const TASK_DESCRIPTION_PROPERTY: string = 'TaskDescription';
export const EXECUTORS_PROPERTY: string = 'Users';

/**
 * Container of the preview of the chart editor: the panel it belongs to opens to the left of the settings
 * panel, so the preview of the task is shown exactly where the preview of an activity belongs. A settings
 * form opened outside the editor has no such container, and the preview stays inside the form itself.
 */
export const PREVIEW_PANEL_ID: string = 'preview-panel';

/**
 * How the editor is asked to open and to close that panel. The name is the historical one of the first
 * activity that needed the panel; the editor handles it for any activity, so it is the contract of the
 * editor and not of that activity.
 */
export const PREVIEW_PANEL_EVENT: string = 'BX.Bizproc:setuptemplateactivity:preview';

/**
 * Response field types the executor form of `bizproc.setup-template` renders itself (its
 * `CONSTANT_TYPES`). A type outside the map has no counterpart there, so the preview shows it as a plain
 * read-only control instead of guessing a near enough field.
 */
export const PREVIEW_CONSTANT_TYPES: Readonly<Record<string, string>> = Object.freeze({
	string: 'string',
	text: 'text',
	int: 'int',
	bool: 'bool',
	date: 'date',
	datetime: 'datetime',
	user: 'user',
	select: 'select',
});

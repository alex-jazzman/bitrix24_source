import { type DependencyRule } from 'bizproc.task.dependent-fields';

/**
 * A button of the task node (DTO-01): the answer the executor gives and the branch the process
 * continues by. `id` is the result code and `slot` binds the button to an output port (MAP-01) - both
 * are assigned once, at creation. `sort` is the display order and the tie-break priority.
 */
export type TaskNodeButton = {
	id: string,
	slot: number,
	title: string,
	style: string,
	sort: number,
};

/**
 * An option of a list response field (DTO-01). `id` is written into the answer of the executor and into
 * the map of a dependency, so it is assigned once and survives the renaming of the option.
 */
export type TaskNodeResponseFieldOption = {
	id: string,
	title: string,
};

/**
 * The link of a list field to another one (DTO-01): the parent field and the options every value of the
 * parent leaves the child. Identifiers of options are the ones of the two fields, never their titles.
 */
export type TaskNodeResponseFieldDependency = {
	fieldId: string,
	map: Record<string, string[]>,
};

/**
 * A response field of the task node (DTO-01): what the executor is asked for along with the answer.
 * `id` is the name of the value in the answer and in the return properties of the node, so it is
 * assigned once, at creation. `requiredForButtons` holds the ids of the buttons the answer by which
 * cannot be given without the field - the requirement belongs to the field, because the same field is
 * mandatory for one answer and optional for another (AC-018).
 */
export type TaskNodeResponseField = {
	id: string,
	title: string,
	type: string,
	multiple: boolean,
	defaultValue: string,
	/**
	 * The default of the field as it was read, while it is a list the card cannot edit: the activity
	 * accepts a list there (`ResponseField::$default` is `string|array`) and a multiple field is saved
	 * with one. It is written back untouched, so opening and saving a node does not replace the value
	 * its author set with an empty line; typing into the card replaces it and leaves `null` here.
	 */
	defaultValueList: unknown[] | null,
	description: string,
	requiredForButtons: string[],
	/** Options of a list field; a field of another type carries none (the save refuses them there). */
	options: TaskNodeResponseFieldOption[],
	dependency: TaskNodeResponseFieldDependency | null,
};

/**
 * A time interval: a positive value and its unit (DTO-01 `Duration`). The deadline, the new deadline of
 * a reassignment and an offset of a reminder are the same interval, so all three speak one type.
 */
export type TaskNodeDuration = {
	value: number,
	type: string,
};

/**
 * The deadline as the form edits it: a duration or a date, and which of the two is meant. `mode` never
 * travels to the server - it decides which of the two shapes of DTO-01 does. Both halves are kept, so
 * changing the mode and changing it back does not lose what was typed.
 */
export type TaskNodeDeadline = {
	mode: string,
	duration: TaskNodeDuration,
	date: string,
};

/**
 * What happens once the deadline has passed (DTO-01). One value holds the settings of both actions: an
 * exit button for the automatic rejection and an optional new deadline for the reassignment, so
 * switching between the two keeps what was chosen for each of them. The recipients of the reassignment
 * are not here: they are edited by the standard control of a user property and travel as a field of the
 * form of their own, which the server merges into the value of the property on save. Only the settings
 * of the chosen action are saved, and an action with nothing chosen is refused by the save
 * (AC-035/AC-036).
 */
export type TaskNodeOverdueAction = {
	type: string,
	buttonId: string,
	newDeadline: TaskNodeDeadline | null,
};

/**
 * The buttons the sequential mode is driven by (C2): the answer that hands the task to the next step of
 * the chain, and the outcome an empty chain closes the node by. Both are ids of buttons of this very
 * node, so the outcomes of the chain leave by the ports the node already has.
 */
export type TaskNodeChainRules = {
	continueButtonId: string,
	emptyChainButtonId: string,
};

/**
 * What the dialog declares to the constructors (`runtimeData.taskNodeSettings`): the limits and the
 * palettes the author works within, and the ordinary field of the form the sequential mode is switched
 * by - its name and the value of it that means the mode is on (C3).
 */
export type TaskNodeSettings = {
	buttonsLimit: number,
	responseFieldsLimit: number,
	responseFieldOptionsLimit: number,
	remindersLimit: number,
	buttonStyles: string[],
	responseFieldTypes: string[],
	sequentialProperty: string,
	sequentialEnabledValue: string,
};

/**
 * What the applications of the open form share. Every structured property is edited by an application
 * of its own, but the buttons are named by the matrix of the response fields and by the exit of an
 * automatic rejection, while the mode of the fields, the deadline switch and the switch of the sequential
 * mode are ordinary fields of the form - all of them are read by more than one application, so they live
 * here.
 */
export type TaskNodeFormState = {
	buttons: TaskNodeButton[],
	fieldsMode: string,
	deadlineEnabled: boolean,
	sequential: boolean,
};

/**
 * What the preview draws the task from: the structured properties as the constructors hold them right
 * now and the ordinary fields of the form as the author has just typed them (AC-043).
 */
export type TaskNodePreviewDraft = {
	taskName: string,
	taskDescription: string,
	/** Value of the executors field as the form holds it; the preview only tells filled from empty. */
	executors: string,
	fieldsMode: string,
	responseFields: TaskNodeResponseField[],
	buttons: TaskNodeButton[],
};

/** Words the preview needs but the pure builder must not know: they come from `lang/ru`. */
export type TaskNodePreviewLabels = {
	/** Shown instead of a reference to the document: the preview has no document to resolve it. */
	testValue: string,
	unnamedField: string,
	unnamedButton: string,
};

/** Item of `FormElement` (`bizproc.setup-template`): the shape the executor form renders a field by. */
export type TaskNodePreviewItem = {
	itemType: string,
	id: string,
	name: string,
	constantType: string,
	multiple: boolean,
	default: string,
	description: string,
	required: boolean,
	options: Record<string, string>,
};

export type TaskNodePreviewField = {
	id: string,
	title: string,
	isTitleMissing: boolean,
	/** Whether the executor form renders the type itself; a false lands on the fallback control. */
	isRenderable: boolean,
	defaultValue: string,
	description: string,
	requiredForButtons: string[],
	item: TaskNodePreviewItem,
	/** RULE-01 of the field while the card links it to another list; nothing else reads the link. */
	rule: DependencyRule | null,
	/**
	 * Whether the preview takes the answer of the author: a field of a link does, so the author sees the
	 * task behave. Everything else stays a picture (AC-042).
	 */
	isInteractive: boolean,
	/** A child list left with no option to choose: the parent is empty or leaves nothing. */
	isUnavailable: boolean,
	/** Why it is unavailable, in the words of the shared layer; empty while it is available. */
	stateMessage: string,
};

export type TaskNodePreviewButton = {
	id: string,
	slot: number,
	title: string,
	isTitleMissing: boolean,
	style: string,
	/** The answer that hands the task to the next step of the chain (C2); false outside that mode. */
	isChainContinue: boolean,
};

/** The task as its executor would see it. Everything the preview shows is here and nowhere else. */
export type TaskNodePreview = {
	title: string,
	isTitleMissing: boolean,
	description: string,
	hasDescription: boolean,
	/** Whether an expression was replaced anywhere: the preview says so above the description. */
	hasTestValues: boolean,
	hasExecutors: boolean,
	areFieldsMissing: boolean,
	fields: TaskNodePreviewField[],
	formData: Record<string, string | string[]>,
	buttons: TaskNodePreviewButton[],
};

import { addCustomEvent, Loc, removeCustomEvent, Runtime, Text, Type } from 'main.core';
import { type PerformerTask } from 'bizproc.task.performer';

import { requestGroupSelection } from './group-list-request';
import { SuggestionService, type SuggestionPreferenceState, type TaskSuggestion } from './suggestion-service';

/** The panel reports the closing of a slider once the slider has left the stack of open ones. */
const SIDE_PANEL_CLOSE_EVENT = 'SidePanel.Slider:onCloseComplete';

const MESSAGE_TRUNCATED = 'BIZPROC_USER_PROCESSES_TEMPLATE_SUGGESTION_TRUNCATED';
const MESSAGE_TRUNCATED_APPROXIMATE = 'BIZPROC_USER_PROCESSES_TEMPLATE_SUGGESTION_TRUNCATED_APPROXIMATE';
const MESSAGE_DISABLED = 'BIZPROC_USER_PROCESSES_TEMPLATE_SUGGESTION_DISABLED';
const MESSAGE_DISABLED_ENABLE = 'BIZPROC_USER_PROCESSES_TEMPLATE_SUGGESTION_DISABLED_ENABLE';

const TEST_ID_DISABLED_ENABLE = 'bizproc-user-processes-suggestion-disabled-enable';

/**
 * Types one call of the reset names at most. The server holds a ceiling of its own and refuses a set
 * above it whole, so the client never hands it more than it will take - and the two numbers need not
 * be the same one: this may be anything up to that ceiling, and a set longer than it simply travels
 * in several calls.
 *
 * Which is what this is for. What a finished run leaves behind is one type per template among the
 * tasks it performed, and that is bounded by the page of the list it was marked on - a number that
 * belongs to the grid and may grow. Cutting the set here keeps that growth out of the contract: a
 * longer run costs another call and never a refusal of the whole reset.
 */
export const RESET_BATCH_SIZE = 100;

/**
 * Says a word of the pass to the person, with the one press that word may come with. The channel
 * itself belongs to the list (`notify-pass`); the owner of the offer only says what to tell.
 */
export type PassNotifier = (messageCode: string, replacements?: Object, action?: ?Object) => void;

/**
 * A decision as its source describes it (EVENT-02): the request a group call may repeat, and whether
 * the form it was made in carried a file.
 */
export type SuggestionDecision = {
	taskRequest: ?Object,
	hasFileFields: boolean,
};

export type SuggestionSessionOptions = {
	isSuggestionFeatureEnabled: boolean,
	isGroupSurface?: boolean,
	workflowTasks: Map<string, PerformerTask>,
	passSession: () => ?Object,
	isPassStarting?: ?() => boolean,
	startPass: (tasks: Array<PerformerTask>, decision: ?Object, options: Object) => void,
	onDisabledTypesChanged?: ?(hasDisabledSuggestionTypes: boolean) => void,
	notify?: ?PassNotifier,
	translate?: ?(messageCode: string, replacements?: Object) => string,
	suggestionService?: ?SuggestionService,
	loadMechanics?: ?() => Promise<Object>,
	groupAction?: ?string,
	maxGroupSize?: ?number,
	formOpenTimeout?: ?number,
	requestSelection?: ?(options: Object) => Promise<?Array<string>>,
};

/**
 * The owner of the offer in the list of processes. A task performed one at a time - in a row of the
 * list or in a slider opened from it - is answered with the offer to finish the tasks of the queue
 * that expect the very same decision, and the set the person agreed about is performed by the
 * mechanics of a pass the list already owns.
 *
 * The offer is proactive: nobody asked for it, so nothing about it is ever shown as an error. A
 * server that answered with silence, a feature that is off, a set that came back empty - all of them
 * end the same way, with no offer and no word to the person.
 */
export class SuggestionSession
{
	#isSuggestionFeatureEnabled: boolean;
	#isGroupSurface: boolean;
	#workflowTasks: Map<string, PerformerTask>;
	#passSession: () => ?Object;
	#isPassStarting: () => boolean;
	#startPass: Function;
	#onDisabledTypesChanged: Function;
	#notify: PassNotifier;
	#translate: (messageCode: string, replacements?: Object) => string;
	#suggestionService: SuggestionService;
	#loadMechanics: Function;
	#requestSelection: Function;

	// What the list of processes is opened with when the person asks to look at the set: the action it
	// opens with already chosen, and the largest group it is opened for. Both belong to the list and are
	// handed over by it.
	#groupAction: string;
	#maxGroupSize: number;
	#formOpenTimeout: number;

	// The decision the offer waits with while the panels are open. Only the last one is offered
	// about: the form of a task walks the queue of its own process, and every task it performs on the
	// way leaves a decision behind - the person closes the panel after the last of them.
	#deferredDecision: ?Object = null;

	// Whether an offer is on its way already - the server asked about one, or the person asked about
	// the set it answered with. One offer at a time: decisions made one after another would otherwise
	// each read the queue of the person anew and put a dialog of their own on the screen behind the
	// one standing there.
	#isOfferPending: boolean = false;

	/**
	 * @param options.isSuggestionFeatureEnabled DTO-02 - whether the portal serves the offer at all.
	 * @param options.isGroupSurface Whether the list was opened for a group - the surface such a list
	 *   draws is one step of a group action and raises no offer of its own.
	 * @param options.workflowTasks The tasks of the drawn rows, by their process.
	 * @param options.passSession Answers with the pass going on, or with nothing when there is none.
	 * @param options.isPassStarting Whether a pass was asked for and its mechanics are still on their
	 *   way. A pass already walking keeps the form of its task on the screen; one that is only starting
	 *   shows nothing at all, so the list says it apart - and nothing is offered over either of them.
	 * @param options.startPass Starts a pass over the set of the offer.
	 * @param options.onDisabledTypesChanged Tells the list whether the person has types with the
	 *   offers silenced. The parameters of the component say it for the page as it is drawn, and every
	 *   refusal, reset and return moves it - so the answer of each of them is passed on here.
	 * @param options.notify The way of the list to say a word to the person, with its live region.
	 * @param options.translate Turns a phrase of the list into the text of it. The phrases belong to the
	 *   list, while the dialog of the offer belongs to another extension and is handed ready text - so
	 *   this is where the two meet, and where a case reads what was said instead of how it reads.
	 * @param options.suggestionService Replaces the client of the server surface in tests.
	 * @param options.loadMechanics Loads the mechanics of a pass; the list hands over the loader it
	 *   shares with its own passes, so the extension is asked for once.
	 * @param options.groupAction The action the list of the set opens with already chosen.
	 * @param options.maxGroupSize The largest group the list of processes is opened for.
	 * @param options.formOpenTimeout How long to wait for the list of the set to appear.
	 * @param options.requestSelection Replaces the request of a selection in tests.
	 */
	constructor(options: SuggestionSessionOptions)
	{
		this.#isSuggestionFeatureEnabled = options?.isSuggestionFeatureEnabled === true;
		this.#isGroupSurface = options?.isGroupSurface === true;
		this.#workflowTasks = options.workflowTasks;
		this.#passSession = options.passSession;
		this.#isPassStarting = Type.isFunction(options?.isPassStarting)
			? options.isPassStarting
			: () => false
		;
		this.#startPass = options.startPass;
		this.#onDisabledTypesChanged = Type.isFunction(options?.onDisabledTypesChanged)
			? options.onDisabledTypesChanged
			: () => {}
		;

		this.#notify = Type.isFunction(options?.notify) ? options.notify : () => {};
		this.#translate = Type.isFunction(options?.translate) ? options.translate : Loc.getMessage;
		this.#suggestionService = options?.suggestionService ?? new SuggestionService();
		this.#loadMechanics = Type.isFunction(options?.loadMechanics) ? options.loadMechanics : loadPassMechanics;
		this.#requestSelection = Type.isFunction(options?.requestSelection)
			? options.requestSelection
			: requestGroupSelection
		;
		this.#groupAction = Type.isStringFilled(options?.groupAction) ? options.groupAction : '';
		this.#maxGroupSize = Text.toInteger(options?.maxGroupSize);
		this.#formOpenTimeout = Text.toInteger(options?.formOpenTimeout);
	}

	/**
	 * A decision made in a row of the list. The row knows both the process it stands for and how the
	 * call of the decision ended.
	 *
	 * @returns Settled once the offer of this decision is over - raised and answered, or never raised.
	 */
	onDecisionFromRow(workflowId: string, decision: ?SuggestionDecision, isSuccess: boolean): Promise<void>
	{
		return this.#onTaskPerformed(workflowId, decision, isSuccess).catch(reportFailure);
	}

	/**
	 * A decision published by the form of a task (EVENT-02). The message names the task alone, so the
	 * process is found by that task among the drawn rows; the form publishes a decision only past a
	 * successful call, and the publishing itself is the success.
	 */
	onDecisionFromSlider(taskId: number, decision: SuggestionDecision): Promise<void>
	{
		return this.#onTaskPerformed(this.#workflowIdOfTask(taskId), decision, true).catch(reportFailure);
	}

	/**
	 * A mass performing that went through: the refusals of the types it covered are forgotten, and with
	 * them the silencing those refusals had brought (AC-018, AC-031). Both ways into a mass performing
	 * end here - the offer and the panel of the list alike (AC-033) - because the queue has one owner.
	 *
	 * A pass that performed nothing says nothing: the history of refusals is about offers the person
	 * turned down, and an empty pass turned down none.
	 *
	 * @param typeKeys The similarity keys of the tasks performed, each of them once. They travel
	 *   together: a set performed in one go carries one key by the very condition it was put together
	 *   by, while a pass walked task by task may well end in as many keys as it held templates - and a
	 *   call per key would spend the window of the action on one run, losing the resets past it.
	 */
	onMassPerformed(typeKeys: Array<string>): void
	{
		// a portal the feature is not rolled out on keeps no history to forget, and the whole surface of
		// it is refused by the server: asking would be a request sent to be turned down (AC-024)
		if (!this.#isSuggestionFeatureEnabled || !Type.isArrayFilled(typeKeys))
		{
			return;
		}

		this.#forgetRefusals(typeKeys).catch(reportFailure);
	}

	/**
	 * Hands the types to the server, as many at a time as one call takes ({@see RESET_BATCH_SIZE}).
	 *
	 * One call after another and not all at once: the window of the action is spent per call, and a
	 * burst of them is the very thing sending the set together is for. A run of a size anybody reaches
	 * by hand is one call all the same.
	 */
	async #forgetRefusals(typeKeys: Array<string>): Promise<void>
	{
		for (const batch of toBatches(typeKeys, RESET_BATCH_SIZE))
		{
			// eslint-disable-next-line no-await-in-loop
			const state: ?SuggestionPreferenceState = await this.#suggestionService.reset(batch);

			this.#applyPreferenceState(state);
		}
	}

	/**
	 * Brings the offers back by the will of the person (AC-017).
	 *
	 * @param typeKey The type to bring the offers of back, or nothing at all for every silenced type.
	 * @returns Whether the server took it. This one the person did ask for, so unlike the offer itself
	 *   it is answered either way - by whoever called it.
	 */
	async enableSuggestions(typeKey: ?string = null): Promise<boolean>
	{
		const state = await this.#suggestionService.enable(typeKey);

		this.#applyPreferenceState(state);

		return state !== null;
	}

	/** ALG-01 - what has to hold for the offer to be raised at all. */
	async #onTaskPerformed(workflowId: ?string, decision: ?SuggestionDecision, isSuccess: boolean): Promise<void>
	{
		if (!this.#isSuggestionFeatureEnabled)
		{
			return;
		}

		// a list opened for a group is one step of a group action and is narrowed to that action alone:
		// an offer raised there would stand inside the very slider the pass behind it waits to be closed,
		// and the set of that offer would be shown as a list on top of that list. The way back to the
		// offers is left off that surface for the same reason
		if (this.#isGroupSurface)
		{
			return;
		}

		if (!isSuccess)
		{
			return;
		}

		if (this.#isPassGoingOn())
		{
			return;
		}

		// a decision that stayed in the form it was made in - one carrying files, or one nobody could
		// read out of the form - is repeated for nothing, so it never reaches the server at all
		if (!Type.isPlainObject(decision?.taskRequest) || decision.hasFileFields === true)
		{
			return;
		}

		const task = this.#workflowTasks.get(workflowId) ?? null;
		if (task === null || !Type.isStringFilled(task.hash))
		{
			return;
		}

		if (!await this.#waitForPanels(decision))
		{
			return;
		}

		// asked after the panels and not before them: a decision made while they are open supersedes the
		// one waiting behind them, and that choice belongs to `#waitForPanels`. What is left to guard
		// here is a second decision made while the offer of the first one is already on its way
		if (this.#isOfferPending)
		{
			return;
		}

		this.#isOfferPending = true;

		try
		{
			const suggestion = await this.#suggestionService.get(task.hash, workflowId, task.id);
			if (suggestion === null || suggestion.taskIds.length === 0)
			{
				return;
			}

			await this.#ask(suggestion, task, decision.taskRequest);
		}
		finally
		{
			this.#isOfferPending = false;
		}
	}

	/**
	 * The process the task belongs to, found among the drawn rows. A task the rows do not describe -
	 * the form of a task walks the queue of its own process and may have reached one such - raises no
	 * offer: the row is what the similarity key of a task comes from, and a process is never guessed.
	 */
	#workflowIdOfTask(taskId: number): ?string
	{
		const wantedTaskId = Text.toInteger(taskId);

		for (const [workflowId, task] of this.#workflowTasks)
		{
			if (Text.toInteger(task?.id) === wantedTaskId)
			{
				return workflowId;
			}
		}

		return null;
	}

	/**
	 * Holds the offer back until the side panels are closed: a dialog of the parent window would stay
	 * behind an open panel, and the person would never see it.
	 *
	 * @returns Whether this very decision is still the one to offer about once the panels are gone.
	 */
	async #waitForPanels(decision: SuggestionDecision): Promise<boolean>
	{
		if (!sliderIsOpen())
		{
			return true;
		}

		this.#deferredDecision = decision;
		await waitForSlidersClosed();

		if (this.#deferredDecision !== decision)
		{
			return false;
		}

		this.#deferredDecision = null;

		// a pass may have been started while the panels were closing, and nothing is ever shown over
		// a pass going on (AC-020)
		return !this.#isPassGoingOn();
	}

	/**
	 * Whether a pass is going on right now, in either of the two states it can be in: one already
	 * walking, and one that was asked for while the mechanics of it are still on their way. The second
	 * is invisible - a pass walking keeps the form of its task on the screen, a pass starting shows
	 * nothing yet - and the window it lasts is a whole load of an extension wide, so an offer raised
	 * into it would come up over a pass about to start (AC-020).
	 */
	#isPassGoingOn(): boolean
	{
		return this.#passSession() !== null || this.#isPassStarting() === true;
	}

	/**
	 * Asks the person about the set and does what they answered. Nothing of the set is performed
	 * before the answer (AC-008), and the mechanics of the pass are brought in only to ask: a list a
	 * person just reads never loads them.
	 */
	async #ask(suggestion: TaskSuggestion, task: PerformerTask, taskRequest: Object): Promise<void>
	{
		const performer = await this.#loadMechanics();
		const tasks = this.#toSuggestedTasks(suggestion, task);

		// Looking at the set is an answer only where the server named the processes of it: the surface
		// that shows the set is the list of processes, and a set of tasks with no process of their own
		// has nothing to show there. Walking the set task by task is no answer either way - the tasks
		// outside the drawn rows cannot be opened one after another.
		const choice = await performer.askSimilar(tasks, {
			canShowList: tasks.some((suggested) => Type.isStringFilled(suggested.workflowId)),
			canOneByOne: false,
			canRefuse: true,
			note: this.#truncationNote(suggestion, tasks.length),
		});

		if (choice === performer.SimilarChoice.Refuse)
		{
			await this.#refuse(suggestion.typeKey);

			return;
		}

		if (choice === performer.SimilarChoice.ApplyToAll)
		{
			this.#startPass(tasks, taskRequest, { hasDetailedSummary: true });

			return;
		}

		if (choice === performer.SimilarChoice.ShowList)
		{
			await this.#narrowBySelection(tasks, taskRequest);
		}

		// every other answer is the person walking away from the question, and walking away decides
		// nothing: neither the set nor the offers of the kind are touched by it (AC-029)
	}

	/**
	 * Shows the set as the list of processes and performs what the person left marked there (AC-009,
	 * AC-027). The row of that list is a process and not a task, so the set is narrowed by processes -
	 * and one row stands for one task of the set: the similarity key of a task carries the name of its
	 * activity, which is unique inside a template, so two tasks of one process never share a key and
	 * never land in one set.
	 *
	 * The tasks of the set travel beside its processes so that a row names the task it stands for: a row
	 * left to itself shows whichever task of its process the list leads with, and a process holding a
	 * second one would then show one task while the decision reaches another.
	 *
	 * The selection is met with the set and never read as a source of tasks of its own: what is
	 * performed is the set the dialog named, and a task of a marked process the set does not hold stays
	 * where it is.
	 *
	 * A list closed without applying anything, one that never appeared, and one that answered with
	 * nothing of the set are all the person walking away: nothing is performed, no refusal is counted
	 * (AC-029) and the question is not asked again - they have already answered it.
	 */
	async #narrowBySelection(tasks: Array<PerformerTask>, taskRequest: Object): Promise<void>
	{
		const taskIdByWorkflowId = new Map();
		tasks.forEach((task) => {
			if (Type.isStringFilled(task.workflowId) && !taskIdByWorkflowId.has(task.workflowId))
			{
				taskIdByWorkflowId.set(task.workflowId, task.id);
			}
		});

		const chosenWorkflowIds = await this.#requestSelection({
			workflowIds: [...taskIdByWorkflowId.keys()],
			taskIds: [...taskIdByWorkflowId.values()],
			groupAction: this.#groupAction,
			maxGroupSize: this.#maxGroupSize,
			openTimeout: this.#formOpenTimeout,
		});

		if (!Type.isArrayFilled(chosenWorkflowIds))
		{
			return;
		}

		const chosen = new Set(chosenWorkflowIds);
		const selected = tasks.filter((task) => chosen.has(task.workflowId));

		if (selected.length === 0)
		{
			return;
		}

		this.#startPass(selected, taskRequest, { hasDetailedSummary: true });
	}

	/**
	 * Counts the refusal of the person against this type of task (AC-013). Only the answer of the
	 * person leads here: closing the dialog is a way out of the offer and not a refusal (AC-029), and
	 * performing similar tasks by hand is no refusal either (AC-021).
	 *
	 * A refusal the server did not take is not shown to the person and is not pretended to have been
	 * taken either: the dialog closes, the history stays as it was, and the next task of the kind
	 * brings the offer back. Nothing is ever asked twice - refusing once more costs the person less
	 * than a queue of writes kept for the sake of a proactive hint.
	 */
	async #refuse(typeKey: string): Promise<void>
	{
		const state = await this.#suggestionService.refuse(typeKey);

		this.#applyPreferenceState(state);

		if (state?.isDisabled === true)
		{
			this.#notifyDisabled(typeKey);
		}
	}

	/**
	 * Says that this refusal has silenced the offers of the type, and offers the one thing to do about
	 * it (AC-016). The balloon of the pass is the channel, live region and all - there is no second way
	 * of telling the person anything here.
	 */
	#notifyDisabled(typeKey: string): void
	{
		this.#notify(MESSAGE_DISABLED, {}, {
			messageCode: MESSAGE_DISABLED_ENABLE,
			testId: TEST_ID_DISABLED_ENABLE,
			onClick: () => {
				this.enableSuggestions(typeKey).catch(reportFailure);
			},
		});
	}

	/**
	 * The answer of an action that wrote the preference carries the count of silenced types as it
	 * stands after the write, so the way back to the offers follows it at once: the parameters of the
	 * component describe the page as it was drawn and go stale with the first refusal.
	 */
	#applyPreferenceState(state: ?SuggestionPreferenceState): void
	{
		if (state === null)
		{
			return;
		}

		this.#onDisabledTypesChanged(state.hasDisabledSuggestionTypes);
	}

	/**
	 * The set of the offer as the mechanics of a pass read a task (DTO-02). The tasks of the set share
	 * the similarity key of the performed task, and so its name as well; the process of each of them is
	 * named by the offer itself (DTO-01), which covers the whole set and not only the part of it the
	 * list happens to have drawn. A server that names no process leaves the task without one, and the
	 * set is then held by its tasks alone.
	 */
	#toSuggestedTasks(suggestion: TaskSuggestion, task: PerformerTask): Array<PerformerTask>
	{
		return suggestion.taskIds.map((taskId) => ({
			id: taskId,
			name: task.name,
			hash: suggestion.typeKey,
			// the person agreed to repeat the decision without opening a form, which is what the group
			// call does; every task of the set is checked by the server on its own anyway
			isInline: true,
			workflowId: suggestion.workflowIdByTaskId.get(taskId) ?? null,
			userId: task.userId,
		}));
	}

	/**
	 * What the person is told about the queue behind the set (AC-022): it holds more compatible tasks
	 * than the offer covers, and the count is a lower bound when the server read of the queue hit its
	 * safety stop. Silent truncation would leave the person sure the whole queue is done with.
	 *
	 * The line goes into the dialog and not into a balloon: the balloon of the notification centre is
	 * gone in seconds, while the answer about the set is given for as long as the person needs - and a
	 * number they can no longer see is a number they cannot weigh the answer against.
	 *
	 * @returns The line, or nothing at all when the offer covers the whole queue.
	 */
	#truncationNote(suggestion: TaskSuggestion, count: number): ?string
	{
		if (!suggestion.isTruncated && !suggestion.isCountApproximate)
		{
			return null;
		}

		return this.#translate(
			suggestion.isCountApproximate ? MESSAGE_TRUNCATED_APPROXIMATE : MESSAGE_TRUNCATED,
			{
				'#TOTAL#': suggestion.totalCount,
				'#COUNT#': count,
			},
		);
	}
}

/**
 * The mechanics of a pass as they are loaded when nobody handed a loader over: a list a person just
 * reads never asks for the extension, so it is brought in only once the offer is answered.
 */
function loadPassMechanics(): Promise<Object>
{
	return Runtime.loadExtension('bizproc.task.performer');
}

/** Cuts the set into the parts one call takes, keeping the order the keys came in. */
function toBatches(values: Array<string>, size: number): Array<Array<string>>
{
	const batches = [];

	for (let from = 0; from < values.length; from += size)
	{
		batches.push(values.slice(from, from + size));
	}

	return batches;
}

/** The offer is proactive: nothing about it ever reaches the person, a failure of it least of all. */
function reportFailure(error: mixed): void
{
	console.error(error);
}

function sliderIsOpen(): boolean
{
	return Boolean(BX.SidePanel?.Instance?.getTopSlider());
}

/** Waits for the last of the open panels to go away. */
function waitForSlidersClosed(): Promise<void>
{
	return new Promise((resolve) => {
		const handleClose = (): void => {
			if (sliderIsOpen())
			{
				return;
			}

			removeCustomEvent(SIDE_PANEL_CLOSE_EVENT, handleClose);
			resolve();
		};

		addCustomEvent(SIDE_PANEL_CLOSE_EVENT, handleClose);
	});
}

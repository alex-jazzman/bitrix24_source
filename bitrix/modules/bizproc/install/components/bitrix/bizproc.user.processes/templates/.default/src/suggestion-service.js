import { ajax, Text, Type } from 'main.core';

/**
 * The four actions of the offer (API-01...API-04). The name of an action is written in the case of the
 * class name: the compatibility map of the module (`bizproc/autoload.php`) is frozen, and a lowercase
 * spelling does not resolve.
 */
const ACTION_GET = 'bizproc.TaskSuggestion.get';
const ACTION_REFUSE = 'bizproc.TaskSuggestion.refuse';
const ACTION_RESET = 'bizproc.TaskSuggestion.reset';
const ACTION_ENABLE = 'bizproc.TaskSuggestion.enable';

/** DTO-01 - the body of an offer as the server answers it. */
export type TaskSuggestion = {
	typeKey: string,
	// compatible tasks in the whole queue of the person; a lower bound when `isCountApproximate`
	totalCount: number,
	taskIds: Array<number>,
	// the process of every task of the set; empty where the server does not name the processes yet
	workflowIdByTaskId: Map<number, string>,
	// the queue holds more compatible tasks than the answer offers
	isTruncated: boolean,
	isCountApproximate: boolean,
};

/** What an action writing the preference answers with. */
export type SuggestionPreferenceState = {
	// `refuse` alone says whether this very refusal has silenced the offers of the type
	isDisabled: boolean,
	hasDisabledSuggestionTypes: boolean,
};

/**
 * The client of the server surface of the offer. It decides nothing: it sends the request, reads the
 * answer and hands it over. Whether to ask at all, and what to do with the answer, belongs to the
 * owner of the offer.
 *
 * A refusal of the server is never shown to the person - the offer is proactive and nobody asked for
 * it - and is answered with nothing at all: the feature turned off, a key of the wrong form and a
 * refusal by the rate of calls (`BIZPROC_TASK_SUGGESTION_RATE_LIMITED`) all read as "no offer". No
 * request is ever repeated: a second call would spend the same window for the same silence.
 */
export class SuggestionService
{
	#runAction: Function;

	/**
	 * @param runAction Replaces the transport in tests. Left out, the request goes through the
	 *   standard client layer, which adds the session token.
	 */
	constructor(runAction: ?Function = null)
	{
		this.#runAction = Type.isFunction(runAction) ? runAction : defaultRunAction;
	}

	/**
	 * The offer for the task just performed (API-01).
	 *
	 * @param typeKey The similarity key of the performed task, as the row of the list describes it.
	 * @param workflowId The process the performed task belonged to.
	 * @param taskId The performed task itself, so that it is never offered back as company to itself.
	 *   The parameter is required: a single status does not sift the task out in time when the offer
	 *   is asked for before the performing has reached the queue of tasks.
	 */
	async get(typeKey: string, workflowId: string, taskId: number): Promise<?TaskSuggestion>
	{
		const data = await this.#request(ACTION_GET, { typeKey, workflowId, taskId });

		return toSuggestion(data?.suggestion);
	}

	/** Counts the refusal of the person against this type of task (API-02). */
	async refuse(typeKey: string): Promise<?SuggestionPreferenceState>
	{
		return toPreferenceState(await this.#request(ACTION_REFUSE, { typeKey }));
	}

	/**
	 * Forgets the refusals of the types after their tasks have been performed in a batch (API-03).
	 *
	 * @param typeKeys The types the finished run covered, each of them once. The whole set travels in
	 *   one call: a run of a mixed selection ends in as many types as it held templates, and a call per
	 *   type would spend the window of the action on that single run - with the resets beyond it
	 *   refused in silence, since nothing of this surface is ever shown to the person.
	 */
	async reset(typeKeys: Array<string>): Promise<?SuggestionPreferenceState>
	{
		return toPreferenceState(await this.#request(ACTION_RESET, { typeKeys }));
	}

	/**
	 * Brings the offers back by the will of the person (API-04).
	 *
	 * @param typeKey The type to bring the offers of back. To ask for every refused type at once the
	 *   parameter is not sent at all: an empty string is a key of the wrong form, not "every type".
	 */
	async enable(typeKey: ?string = null): Promise<?SuggestionPreferenceState>
	{
		return toPreferenceState(
			await this.#request(ACTION_ENABLE, Type.isStringFilled(typeKey) ? { typeKey } : {}),
		);
	}

	async #request(action: string, data: Object): Promise<?Object>
	{
		try
		{
			return (await this.#runAction(action, { data }))?.data ?? null;
		}
		catch
		{
			return null;
		}
	}
}

function defaultRunAction(action: string, config: Object): Promise<Object>
{
	return ajax.runAction(action, config);
}

function toSuggestion(suggestion: ?Object): ?TaskSuggestion
{
	if (!Type.isPlainObject(suggestion) || !Type.isStringFilled(suggestion.typeKey))
	{
		return null;
	}

	const taskIds = toTaskIds(suggestion.taskIds);

	return {
		typeKey: suggestion.typeKey,
		totalCount: Text.toInteger(suggestion.totalCount),
		taskIds,
		workflowIdByTaskId: toWorkflowIdByTaskId(suggestion.workflowIdByTaskId, taskIds),
		isTruncated: suggestion.isTruncated === true,
		isCountApproximate: suggestion.isCountApproximate === true,
	};
}

function toTaskIds(taskIds: mixed): Array<number>
{
	if (!Type.isArrayFilled(taskIds))
	{
		return [];
	}

	return taskIds.map((taskId) => Text.toInteger(taskId)).filter((taskId) => taskId > 0);
}

/**
 * The process of every task of the set, as the server names them. A server that does not name them at
 * all - a portal on the previous version of the module - is read as an empty map, and the set is then
 * held by its tasks alone, exactly as it was before the processes were ever sent.
 *
 * Only the tasks of the set are taken: a key beyond `taskIds` describes a task nobody offered, and
 * performing one of those is the very thing the set is there to prevent.
 */
function toWorkflowIdByTaskId(workflowIdByTaskId: mixed, taskIds: Array<number>): Map<number, string>
{
	const offered = new Set(taskIds);
	const processes = new Map();

	if (!Type.isPlainObject(workflowIdByTaskId))
	{
		return processes;
	}

	Object.entries(workflowIdByTaskId).forEach(([taskId, workflowId]) => {
		const id = Text.toInteger(taskId);

		if (offered.has(id) && Type.isStringFilled(workflowId))
		{
			processes.set(id, workflowId);
		}
	});

	return processes;
}

function toPreferenceState(data: ?Object): ?SuggestionPreferenceState
{
	if (!Type.isPlainObject(data))
	{
		return null;
	}

	return {
		isDisabled: data.isDisabled === true,
		hasDisabledSuggestionTypes: data.hasDisabledSuggestionTypes === true,
	};
}

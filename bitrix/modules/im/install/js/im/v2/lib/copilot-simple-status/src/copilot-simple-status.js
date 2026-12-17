import { Loc, Type } from 'main.core';

import { Core } from 'im.v2.application.core';
import {
	AiAssistantThinkingBlockId,
	CopilotSimpleReasoningPlanField,
	CopilotSimpleReasoningStalePlanLimit,
} from 'im.v2.const';
import { Logger } from 'im.v2.lib.logger';
import { prepareRecentGenerationState } from './recent-generation-state.ts';

export {
	prepareRecentGenerationState,
	mergeRecentGenerationState,
	getRecentGenerationText,
} from './recent-generation-state.ts';

/** @typedef {import('main.core').JsonValue} JsonValue */
/** @typedef {import('im.v2.const').AiAssistantSearchBlockType} AiAssistantSearchBlockType */
/** @typedef {import('im.v2.const').AnyBlockType} AnyBlockType */
/** @typedef {import('im.v2.const').CopilotSimpleReasoningPlan} CopilotSimpleReasoningPlan */
/** @typedef {import('im.v2.const').CopilotSimpleReasoningStep} CopilotSimpleReasoningStep */
/** @typedef {string | number} MessageId */
/** @typedef {{plan: CopilotSimpleReasoningPlan, modelBacked: boolean, timerId: number | null}} Playback */
/** @typedef {{id: MessageId, block?: {elements: AnyBlockType[]}}} RawBuilderMessage */
/** @typedef {{message: RawBuilderMessage, source: string}} RecentGenerationSnapshotPayload */

const MILLISECONDS_IN_SECOND = 1000;

// A delay past the range setTimeout accepts is cut to it and fires at once, tick after tick.
const MAXIMUM_TICK_DELAY = CopilotSimpleReasoningStalePlanLimit * MILLISECONDS_IN_SECOND;

// POOL-01: the server picks the phrase of a position from a fixed pool; the client uses the code as a
// lang key, so only a code of that pool may reach the bubble.
const REASONING_PLAN_CODE_PREFIX = 'AIASSISTANT_SIMPLE_REASONING_';

// The server pool holds ten phrases; this is only a ceiling on the plan the client agrees to walk.
const REASONING_PLAN_STEPS_LIMIT = 50;

// Ceiling on startedAt: a reference point further ahead leaves the range setTimeout accepts.
const REASONING_PLAN_FUTURE_LIMIT = 3600;

// A loaded message brings its reasoning block in with this action, and the blocks land after the
// message itself: a show started earlier would be overwritten by the blocks of the load.
const LOADED_BLOCKS_ACTION = 'messages/builder/set';
const LOADED_GENERATION_SNAPSHOT_ACTION = 'messages/applyRecentGenerationSnapshot';

/** @returns {number} */
const getNowSeconds = () => Math.floor(Date.now() / MILLISECONDS_IN_SECOND);

/**
 * @param {CopilotSimpleReasoningPlan | null | undefined} plan
 * @returns {number}
 */
const getStartedAt = (plan) => {
	return Type.isNumber(plan?.startedAt) ? plan.startedAt : 0;
};

/**
 * @param {CopilotSimpleReasoningPlan | null | undefined} plan
 * @returns {CopilotSimpleReasoningStep[]}
 */
const getSteps = (plan) => {
	return Type.isArrayFilled(plan?.steps) ? plan.steps : [];
};

/**
 * @param {CopilotSimpleReasoningStep | null | undefined} step
 * @returns {number}
 */
const getStepOffset = (step) => {
	return Type.isNumber(step?.offset) ? step.offset : 0;
};

// ALG-01: rounded down, and must match the server calculation.
/**
 * @param {CopilotSimpleReasoningPlan | null | undefined} plan
 * @param {number} atSeconds
 * @returns {number}
 */
export const getReasoningPlanPosition = (plan, atSeconds) => {
	const steps = getSteps(plan);
	const elapsed = atSeconds - getStartedAt(plan);
	if (elapsed < 0)
	{
		return 0;
	}

	let passed = 0;
	for (const step of steps)
	{
		if (getStepOffset(step) > elapsed)
		{
			break;
		}

		passed += 1;
	}

	return Math.min(passed, steps.length);
};

// PLAN-01: null for anything but a whole valid plan, otherwise the plan with nothing but its declared
// fields. The single form border on the web: the message model and the show both run it.
/**
 * @param {JsonValue | null | undefined} plan
 * @returns {CopilotSimpleReasoningPlan | null}
 */
export const prepareReasoningPlan = (plan) => {
	if (!Type.isPlainObject(plan) || !Type.isInteger(plan.startedAt) || !Type.isArrayFilled(plan.steps))
	{
		return null;
	}

	const futureLimit = getNowSeconds() + REASONING_PLAN_FUTURE_LIMIT;
	if (plan.startedAt > futureLimit || plan.steps.length > REASONING_PLAN_STEPS_LIMIT)
	{
		return null;
	}

	// Offsets become timer delays: only whole, strictly growing seconds within the boundary of a plan
	// that is still played are playable. A larger one overflows the range setTimeout accepts.
	let previousOffset = -1;
	/**
	 * @param {JsonValue} step
	 * @returns {boolean}
	 */
	const isPlanStep = (step) => {
		if (!Type.isPlainObject(step) || !Type.isStringFilled(step.code) || !Type.isInteger(step.offset))
		{
			return false;
		}

		if (!step.code.startsWith(REASONING_PLAN_CODE_PREFIX) || step.offset <= previousOffset)
		{
			return false;
		}

		if (step.offset > CopilotSimpleReasoningStalePlanLimit)
		{
			return false;
		}

		previousOffset = step.offset;

		return true;
	};

	if (!plan.steps.every((step) => isPlanStep(step)))
	{
		return null;
	}

	/** @type {CopilotSimpleReasoningStep[]} */
	const steps = plan.steps.map(({ code, offset }) => ({ code, offset }));

	return { startedAt: plan.startedAt, steps };
};

/**
 * @param {CopilotSimpleReasoningPlan | null | undefined} plan
 * @param {number} atSeconds
 * @returns {boolean}
 */
export const isReasoningPlanStale = (plan, atSeconds) => {
	return (atSeconds - getStartedAt(plan)) > CopilotSimpleReasoningStalePlanLimit;
};

// Dwell of a position while the show loops; the last one has no next offset and reuses the previous interval.
/**
 * @param {CopilotSimpleReasoningStep[]} steps
 * @param {number} index
 * @returns {number}
 */
const getStepDuration = (steps, index) => {
	const nextStep = steps[index + 1];
	if (nextStep)
	{
		return getStepOffset(nextStep) - getStepOffset(steps[index]);
	}

	const previousStep = steps[index - 1];

	return previousStep ? getStepOffset(steps[index]) - getStepOffset(previousStep) : 0;
};

/**
 * @param {CopilotSimpleReasoningPlan} plan
 * @param {number} atSeconds
 * @returns {{cursor: number, nextAtSeconds: number | null} | null}
 */
export const getReasoningPlaybackPhase = (plan, atSeconds) => {
	const steps = getSteps(plan);
	if (steps.length === 0)
	{
		return null;
	}

	if (steps.length === 1)
	{
		return { cursor: 0, nextAtSeconds: null };
	}

	const startedAt = getStartedAt(plan);
	const lastIndex = steps.length - 1;
	const lastDuration = getStepDuration(steps, lastIndex);
	const cycleDuration = getStepOffset(steps[lastIndex]) - getStepOffset(steps[0]) + lastDuration;
	const firstPassEnd = startedAt + getStepOffset(steps[lastIndex]) + lastDuration;

	if (atSeconds < firstPassEnd)
	{
		const cursor = Math.max(getReasoningPlanPosition(plan, atSeconds) - 1, 0);
		const nextAtSeconds = cursor === lastIndex
			? firstPassEnd
			: startedAt + getStepOffset(steps[cursor + 1]);

		return { cursor, nextAtSeconds };
	}

	const firstOffset = getStepOffset(steps[0]);
	const cycleStart = startedAt + firstOffset
		+ Math.floor((atSeconds - startedAt - firstOffset) / cycleDuration) * cycleDuration;
	const cyclePosition = atSeconds - cycleStart;
	let cursor = 0;
	for (let index = 1; index < steps.length; index += 1)
	{
		if (getStepOffset(steps[index]) - firstOffset > cyclePosition)
		{
			break;
		}

		cursor = index;
	}

	const nextAtSeconds = cursor === lastIndex
		? cycleStart + cycleDuration
		: cycleStart + getStepOffset(steps[cursor + 1]) - firstOffset;

	return { cursor, nextAtSeconds };
};

// Plays the reasoning plan of a BitrixGPT placeholder: the server owns the sequence and its intervals.
export class CopilotSimpleStatus
{
	/** @type {CopilotSimpleStatus} */
	static #instance;

	/** @type {Map<string, Playback>} */
	#playbacks = new Map();

	/** @returns {CopilotSimpleStatus} */
	static getInstance()
	{
		this.#instance ??= new this();

		return this.#instance;
	}

	constructor()
	{
		this.#watchLoadedMessages();
	}

	// The show may end inside the start itself, so the caller gets what is left running.
	/**
	 * @param {MessageId} messageId
	 * @param {CopilotSimpleReasoningPlan | null | undefined} plan
	 * @returns {boolean}
	 */
	start(messageId, plan)
	{
		const playablePlan = prepareReasoningPlan(plan);
		if (!playablePlan)
		{
			this.stop(messageId);

			return false;
		}

		const nowSeconds = getNowSeconds();
		if (isReasoningPlanStale(playablePlan, nowSeconds))
		{
			this.stop(messageId);

			return false;
		}

		const existing = this.#playbacks.get(String(messageId));
		if (existing && this.#samePlan(existing.plan, playablePlan))
		{
			this.#show(messageId);

			return this.#playbacks.has(String(messageId));
		}

		this.stop(messageId);
		const message = Core.getStore().getters['messages/getById'](messageId);
		this.#playbacks.set(String(messageId), { plan: playablePlan, modelBacked: Boolean(message), timerId: null });
		this.#show(messageId);

		return this.#playbacks.has(String(messageId));
	}

	/**
	 * @param {MessageId} messageId
	 * @returns {void}
	 */
	stop(messageId)
	{
		const playback = this.#playbacks.get(String(messageId));
		if (!playback)
		{
			return;
		}

		if (playback.timerId !== null)
		{
			clearTimeout(playback.timerId);
		}

		this.#playbacks.delete(String(messageId));
	}

	// The server publishes no event for a turn already running: a loaded message with a plan is the only way back.
	/**
	 * @param {MessageId} messageId
	 * @returns {void}
	 */
	restore(messageId)
	{
		const message = Core.getStore().getters['messages/getById'](messageId);
		const plan = message?.[CopilotSimpleReasoningPlanField];
		if (!plan || !this.#canPlayMessage(messageId, message))
		{
			this.stop(messageId);

			return;
		}

		this.start(messageId, plan);
	}

	/**
	 * @param {CopilotSimpleReasoningPlan} left
	 * @param {CopilotSimpleReasoningPlan} right
	 * @returns {boolean}
	 */
	#samePlan(left, right)
	{
		return left.startedAt === right.startedAt
			&& left.steps.length === right.steps.length
			&& left.steps.every((step, index) => (
				step.code === right.steps[index].code && step.offset === right.steps[index].offset
			));
	}

	/**
	 * @param {MessageId} messageId
	 * @param {Object | null | undefined} message
	 * @returns {boolean}
	 */
	#canPlayMessage(messageId, message)
	{
		if (!message || message.isDeleted === true)
		{
			return false;
		}

		const getters = Core.getStore().getters;
		if (getters['messages/isRecentGenerationDeleted']?.(messageId))
		{
			return false;
		}

		const params = message.componentParams;
		const rawState = params?.aiAssistantRecentState;
		const state = prepareRecentGenerationState(rawState);
		if (rawState !== undefined && !state)
		{
			return false;
		}

		return state ? state.phase === 'active' : params?.copilotStopped !== true;
	}

	/** @returns {void} */
	#watchLoadedMessages()
	{
		// The player is a page singleton with no teardown point, so the subscription is never disposed.
		Core.getStore().subscribeAction({
			/**
			 * @param {{
			 * type: string,
			 * payload: RawBuilderMessage | RawBuilderMessage[] | RecentGenerationSnapshotPayload
			 * }} action
			 */
			after: (action) => {
				if (action.type === LOADED_GENERATION_SNAPSHOT_ACTION)
				{
					const { message, source } = action.payload;
					if (source !== 'rest' && source !== 'messageUpdate')
					{
						return;
					}

					const preview = Core.getStore().getters['messages/getPreviewLoadState'](message.id);
					if (preview.blocksComplete)
					{
						this.restore(message.id);
					}

					return;
				}

				if (action.type !== LOADED_BLOCKS_ACTION)
				{
					return;
				}

				/** @type {RawBuilderMessage[]} */
				const rawMessages = Type.isArray(action.payload) ? action.payload : [action.payload];
				rawMessages
					.filter((rawMessage) => Boolean(rawMessage?.block))
					.forEach((rawMessage) => this.restore(rawMessage.id));
			},
		});
	}

	/**
	 * @param {MessageId} messageId
	 * @returns {void}
	 */
	#show(messageId)
	{
		const playback = this.#playbacks.get(String(messageId));
		if (!playback)
		{
			return;
		}

		if (playback.timerId !== null)
		{
			clearTimeout(playback.timerId);
			playback.timerId = null;
		}

		if (playback.modelBacked)
		{
			const message = Core.getStore().getters['messages/getById'](messageId);
			if (!this.#canPlayMessage(messageId, message))
			{
				this.stop(messageId);

				return;
			}

			const currentPlan = prepareReasoningPlan(message[CopilotSimpleReasoningPlanField]);
			if (!currentPlan)
			{
				this.stop(messageId);

				return;
			}

			playback.plan = currentPlan;
		}

		const nowSeconds = getNowSeconds();
		if (isReasoningPlanStale(playback.plan, nowSeconds))
		{
			this.stop(messageId);

			return;
		}

		const block = this.#getReasoningBlock(messageId);
		if (!block)
		{
			// Nothing to repaint: a load of the blocks brings the show back, ticks until then only burn timers.
			Logger.warn('CopilotSimpleStatus: no reasoning block on the message', messageId);
			this.stop(messageId);

			return;
		}

		const phase = getReasoningPlaybackPhase(playback.plan, nowSeconds);
		if (!phase || !this.#dispatchStatus(messageId, block, playback.plan.steps[phase.cursor].code))
		{
			// A code unresolved now stays unresolved: the block keeps what the server put on it.
			this.stop(messageId);

			return;
		}

		if (phase.nextAtSeconds === null)
		{
			this.stop(messageId);

			return;
		}

		const targetMs = phase.nextAtSeconds * MILLISECONDS_IN_SECOND;
		const delay = Math.min(Math.max(0, targetMs - Date.now()), MAXIMUM_TICK_DELAY);
		playback.timerId = setTimeout(() => this.#show(messageId), delay);
	}

	/**
	 * @param {MessageId} messageId
	 * @returns {AiAssistantSearchBlockType | null | undefined}
	 */
	#getReasoningBlock(messageId)
	{
		return Core.getStore().getters['messages/builder/getBlocks'](messageId)
			.find((item) => item.id === AiAssistantThinkingBlockId);
	}

	// False when the code of the position resolves to no phrase: the show has nothing to put on the block.
	/**
	 * @param {MessageId} messageId
	 * @param {AiAssistantSearchBlockType} block
	 * @param {string} code
	 * @returns {boolean}
	 */
	#dispatchStatus(messageId, block, code)
	{
		const text = Loc.getMessage(code);
		if (!Type.isStringFilled(text))
		{
			Logger.warn('CopilotSimpleStatus: no phrase for the plan code', code);

			return false;
		}

		// The block already carries this phrase - the server seeds the first one itself - and the
		// update would change nothing in the model while still repainting the block.
		if (block.text === text)
		{
			return true;
		}

		// updateBlock replaces the block as a whole, and its title comes from a phrase the client never gets.
		void Core.getStore().dispatch('messages/builder/updateBlock', {
			messageId,
			blockId: AiAssistantThinkingBlockId,
			block: { ...block, text },
		});

		return true;
	}
}

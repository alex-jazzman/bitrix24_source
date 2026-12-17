/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, im_v2_application_core, im_v2_const, im_v2_lib_logger) {
	'use strict';

	function prepareRecentGenerationState(raw) {
		if (!main_core.Type.isPlainObject(raw)) {
			return null;
		}
		const value = raw;
		const phases = ['active', 'stopping', 'stopped', 'completed', 'error'];
		if (value.version !== 1 || !main_core.Type.isInteger(value.revision) || value.revision < 1 || !phases.includes(value.phase)) {
			return null;
		}
		return {
			version: 1,
			revision: value.revision,
			phase: value.phase
		};
	}
	function mergeRecentGenerationState(current, incoming) {
		if (!incoming) {
			return current;
		}
		if (!current) {
			return incoming;
		}
		if (incoming.revision <= current.revision) {
			return current;
		}
		if (current.phase === incoming.phase || current.phase === 'active' || current.phase === 'stopping' && incoming.phase !== 'active') {
			return incoming;
		}
		return current;
	}
	function getRecentGenerationText(message, blocks, labels, previewLoad) {
		if (!message || !isSupportedComponent(message.componentId)) {
			return null;
		}
		const params = message.componentParams;
		const rawState = params?.aiAssistantRecentState;
		const state = prepareRecentGenerationState(rawState);
		if (!main_core.Type.isUndefined(rawState) && !state) {
			return null;
		}
		const phase = state?.phase ?? (params?.copilotStopped === true ? 'stopped' : 'active');
		if (phase === 'completed' || phase === 'error') {
			return '';
		}
		if (phase === 'stopped') {
			return getStoppedText(blocks, labels);
		}
		const thinking = blocks.find(block => block.id === im_v2_const.AiAssistantThinkingBlockId && block.type === 'aiAssistantSearch');
		if (!thinking) {
			if (state?.phase === 'active' && previewLoad?.blockPresence === 'present' && previewLoad.blocksComplete === false) {
				return readText(labels?.thinking) || null;
			}
			return null;
		}
		const title = readText(thinking.title);
		const text = phase === 'stopping' ? readText(labels?.stopping) : readText(thinking.text);
		if (phase === 'stopping' && text === '') {
			return null;
		}
		const lines = [title];
		if (text !== title) {
			lines.push(text);
		}
		if (phase === 'stopping') {
			lines.push(getWarningText(blocks));
		}
		const projection = lines.filter(line => line !== '').join('\n');
		return projection || null;
	}
	function getStoppedText(blocks, labels) {
		const history = blocks.find(block => block.id === im_v2_const.AiAssistantThinkingBlockId && block.type === 'unorderedList') ?? blocks.find(block => block.id === 'aiassistant-thinking-fold' && block.type === 'unorderedList');
		const lines = (history?.elements ?? []).map(element => readText(element.text)).filter(text => text !== '');
		const stopped = readText(labels?.stopped);
		if (stopped !== '' && lines[lines.length - 1] !== stopped) {
			lines.push(stopped);
		}
		if (lines.length === 0 || history?.id !== im_v2_const.AiAssistantThinkingBlockId && stopped === '') {
			return null;
		}
		const warning = getWarningText(blocks);
		if (warning !== '') {
			lines.push(warning);
		}
		return lines.join('\n');
	}
	function getWarningText(blocks) {
		return readText(blocks.find(block => block.id === 'aiassistant-stop-warning' && block.type === 'text')?.text);
	}
	function readText(value) {
		return main_core.Type.isString(value) ? value.trim() : '';
	}
	function isSupportedComponent(componentId) {
		return componentId === im_v2_const.MessageComponent.aiAssistantMessage || componentId === im_v2_const.MessageComponent.copilotMessage;
	}


	const MILLISECONDS_IN_SECOND = 1000;

	const MAXIMUM_TICK_DELAY = im_v2_const.CopilotSimpleReasoningStalePlanLimit * MILLISECONDS_IN_SECOND;

	const REASONING_PLAN_CODE_PREFIX = 'AIASSISTANT_SIMPLE_REASONING_';

	const REASONING_PLAN_STEPS_LIMIT = 50;

	const REASONING_PLAN_FUTURE_LIMIT = 3600;

	const LOADED_BLOCKS_ACTION = 'messages/builder/set';
	const LOADED_GENERATION_SNAPSHOT_ACTION = 'messages/applyRecentGenerationSnapshot';

	const getNowSeconds = () => Math.floor(Date.now() / MILLISECONDS_IN_SECOND);

	const getStartedAt = plan => {
		return main_core.Type.isNumber(plan?.startedAt) ? plan.startedAt : 0;
	};

	const getSteps = plan => {
		return main_core.Type.isArrayFilled(plan?.steps) ? plan.steps : [];
	};

	const getStepOffset = step => {
		return main_core.Type.isNumber(step?.offset) ? step.offset : 0;
	};

	const getReasoningPlanPosition = (plan, atSeconds) => {
		const steps = getSteps(plan);
		const elapsed = atSeconds - getStartedAt(plan);
		if (elapsed < 0) {
			return 0;
		}
		let passed = 0;
		for (const step of steps) {
			if (getStepOffset(step) > elapsed) {
				break;
			}
			passed += 1;
		}
		return Math.min(passed, steps.length);
	};

	const prepareReasoningPlan = plan => {
		if (!main_core.Type.isPlainObject(plan) || !main_core.Type.isInteger(plan.startedAt) || !main_core.Type.isArrayFilled(plan.steps)) {
			return null;
		}
		const futureLimit = getNowSeconds() + REASONING_PLAN_FUTURE_LIMIT;
		if (plan.startedAt > futureLimit || plan.steps.length > REASONING_PLAN_STEPS_LIMIT) {
			return null;
		}

		let previousOffset = -1;
		const isPlanStep = step => {
			if (!main_core.Type.isPlainObject(step) || !main_core.Type.isStringFilled(step.code) || !main_core.Type.isInteger(step.offset)) {
				return false;
			}
			if (!step.code.startsWith(REASONING_PLAN_CODE_PREFIX) || step.offset <= previousOffset) {
				return false;
			}
			if (step.offset > im_v2_const.CopilotSimpleReasoningStalePlanLimit) {
				return false;
			}
			previousOffset = step.offset;
			return true;
		};
		if (!plan.steps.every(step => isPlanStep(step))) {
			return null;
		}

		const steps = plan.steps.map(({
			code,
			offset
		}) => ({
			code,
			offset
		}));
		return {
			startedAt: plan.startedAt,
			steps
		};
	};

	const isReasoningPlanStale = (plan, atSeconds) => {
		return atSeconds - getStartedAt(plan) > im_v2_const.CopilotSimpleReasoningStalePlanLimit;
	};

	const getStepDuration = (steps, index) => {
		const nextStep = steps[index + 1];
		if (nextStep) {
			return getStepOffset(nextStep) - getStepOffset(steps[index]);
		}
		const previousStep = steps[index - 1];
		return previousStep ? getStepOffset(steps[index]) - getStepOffset(previousStep) : 0;
	};

	const getReasoningPlaybackPhase = (plan, atSeconds) => {
		const steps = getSteps(plan);
		if (steps.length === 0) {
			return null;
		}
		if (steps.length === 1) {
			return {
				cursor: 0,
				nextAtSeconds: null
			};
		}
		const startedAt = getStartedAt(plan);
		const lastIndex = steps.length - 1;
		const lastDuration = getStepDuration(steps, lastIndex);
		const cycleDuration = getStepOffset(steps[lastIndex]) - getStepOffset(steps[0]) + lastDuration;
		const firstPassEnd = startedAt + getStepOffset(steps[lastIndex]) + lastDuration;
		if (atSeconds < firstPassEnd) {
			const cursor = Math.max(getReasoningPlanPosition(plan, atSeconds) - 1, 0);
			const nextAtSeconds = cursor === lastIndex ? firstPassEnd : startedAt + getStepOffset(steps[cursor + 1]);
			return {
				cursor,
				nextAtSeconds
			};
		}
		const firstOffset = getStepOffset(steps[0]);
		const cycleStart = startedAt + firstOffset + Math.floor((atSeconds - startedAt - firstOffset) / cycleDuration) * cycleDuration;
		const cyclePosition = atSeconds - cycleStart;
		let cursor = 0;
		for (let index = 1; index < steps.length; index += 1) {
			if (getStepOffset(steps[index]) - firstOffset > cyclePosition) {
				break;
			}
			cursor = index;
		}
		const nextAtSeconds = cursor === lastIndex ? cycleStart + cycleDuration : cycleStart + getStepOffset(steps[cursor + 1]) - firstOffset;
		return {
			cursor,
			nextAtSeconds
		};
	};

	class CopilotSimpleStatus {
		static #instance;

		#playbacks = new Map();

		static getInstance() {
			this.#instance ??= new this();
			return this.#instance;
		}
		constructor() {
			this.#watchLoadedMessages();
		}

		start(messageId, plan) {
			const playablePlan = prepareReasoningPlan(plan);
			if (!playablePlan) {
				this.stop(messageId);
				return false;
			}
			const nowSeconds = getNowSeconds();
			if (isReasoningPlanStale(playablePlan, nowSeconds)) {
				this.stop(messageId);
				return false;
			}
			const existing = this.#playbacks.get(String(messageId));
			if (existing && this.#samePlan(existing.plan, playablePlan)) {
				this.#show(messageId);
				return this.#playbacks.has(String(messageId));
			}
			this.stop(messageId);
			const message = im_v2_application_core.Core.getStore().getters['messages/getById'](messageId);
			this.#playbacks.set(String(messageId), {
				plan: playablePlan,
				modelBacked: Boolean(message),
				timerId: null
			});
			this.#show(messageId);
			return this.#playbacks.has(String(messageId));
		}

		stop(messageId) {
			const playback = this.#playbacks.get(String(messageId));
			if (!playback) {
				return;
			}
			if (playback.timerId !== null) {
				clearTimeout(playback.timerId);
			}
			this.#playbacks.delete(String(messageId));
		}

		restore(messageId) {
			const message = im_v2_application_core.Core.getStore().getters['messages/getById'](messageId);
			const plan = message?.[im_v2_const.CopilotSimpleReasoningPlanField];
			if (!plan || !this.#canPlayMessage(messageId, message)) {
				this.stop(messageId);
				return;
			}
			this.start(messageId, plan);
		}

		#samePlan(left, right) {
			return left.startedAt === right.startedAt && left.steps.length === right.steps.length && left.steps.every((step, index) => step.code === right.steps[index].code && step.offset === right.steps[index].offset);
		}

		#canPlayMessage(messageId, message) {
			if (!message || message.isDeleted === true) {
				return false;
			}
			const getters = im_v2_application_core.Core.getStore().getters;
			if (getters['messages/isRecentGenerationDeleted']?.(messageId)) {
				return false;
			}
			const params = message.componentParams;
			const rawState = params?.aiAssistantRecentState;
			const state = prepareRecentGenerationState(rawState);
			if (rawState !== undefined && !state) {
				return false;
			}
			return state ? state.phase === 'active' : params?.copilotStopped !== true;
		}

		#watchLoadedMessages() {
			im_v2_application_core.Core.getStore().subscribeAction({
				after: action => {
					if (action.type === LOADED_GENERATION_SNAPSHOT_ACTION) {
						const {
							message,
							source
						} = action.payload;
						if (source !== 'rest' && source !== 'messageUpdate') {
							return;
						}
						const preview = im_v2_application_core.Core.getStore().getters['messages/getPreviewLoadState'](message.id);
						if (preview.blocksComplete) {
							this.restore(message.id);
						}
						return;
					}
					if (action.type !== LOADED_BLOCKS_ACTION) {
						return;
					}

					const rawMessages = main_core.Type.isArray(action.payload) ? action.payload : [action.payload];
					rawMessages.filter(rawMessage => Boolean(rawMessage?.block)).forEach(rawMessage => this.restore(rawMessage.id));
				}
			});
		}

		#show(messageId) {
			const playback = this.#playbacks.get(String(messageId));
			if (!playback) {
				return;
			}
			if (playback.timerId !== null) {
				clearTimeout(playback.timerId);
				playback.timerId = null;
			}
			if (playback.modelBacked) {
				const message = im_v2_application_core.Core.getStore().getters['messages/getById'](messageId);
				if (!this.#canPlayMessage(messageId, message)) {
					this.stop(messageId);
					return;
				}
				const currentPlan = prepareReasoningPlan(message[im_v2_const.CopilotSimpleReasoningPlanField]);
				if (!currentPlan) {
					this.stop(messageId);
					return;
				}
				playback.plan = currentPlan;
			}
			const nowSeconds = getNowSeconds();
			if (isReasoningPlanStale(playback.plan, nowSeconds)) {
				this.stop(messageId);
				return;
			}
			const block = this.#getReasoningBlock(messageId);
			if (!block) {
				im_v2_lib_logger.Logger.warn('CopilotSimpleStatus: no reasoning block on the message', messageId);
				this.stop(messageId);
				return;
			}
			const phase = getReasoningPlaybackPhase(playback.plan, nowSeconds);
			if (!phase || !this.#dispatchStatus(messageId, block, playback.plan.steps[phase.cursor].code)) {
				this.stop(messageId);
				return;
			}
			if (phase.nextAtSeconds === null) {
				this.stop(messageId);
				return;
			}
			const targetMs = phase.nextAtSeconds * MILLISECONDS_IN_SECOND;
			const delay = Math.min(Math.max(0, targetMs - Date.now()), MAXIMUM_TICK_DELAY);
			playback.timerId = setTimeout(() => this.#show(messageId), delay);
		}

		#getReasoningBlock(messageId) {
			return im_v2_application_core.Core.getStore().getters['messages/builder/getBlocks'](messageId).find(item => item.id === im_v2_const.AiAssistantThinkingBlockId);
		}

		#dispatchStatus(messageId, block, code) {
			const text = main_core.Loc.getMessage(code);
			if (!main_core.Type.isStringFilled(text)) {
				im_v2_lib_logger.Logger.warn('CopilotSimpleStatus: no phrase for the plan code', code);
				return false;
			}

			if (block.text === text) {
				return true;
			}

			void im_v2_application_core.Core.getStore().dispatch('messages/builder/updateBlock', {
				messageId,
				blockId: im_v2_const.AiAssistantThinkingBlockId,
				block: {
					...block,
					text
				}
			});
			return true;
		}
	}

	exports.CopilotSimpleStatus = CopilotSimpleStatus;
	exports.getReasoningPlanPosition = getReasoningPlanPosition;
	exports.getRecentGenerationText = getRecentGenerationText;
	exports.isReasoningPlanStale = isReasoningPlanStale;
	exports.mergeRecentGenerationState = mergeRecentGenerationState;
	exports.prepareReasoningPlan = prepareReasoningPlan;
	exports.prepareRecentGenerationState = prepareRecentGenerationState;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib);
//# sourceMappingURL=copilot-simple-status.bundle.js.map

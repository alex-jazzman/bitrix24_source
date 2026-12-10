/**
 * @module im/messenger/lib/copilot
 */
jn.define('im/messenger/lib/copilot', (require, exports, module) => {
	const { Type } = require('type');
	const {
		CopilotGenerationStatus,
		CopilotRegenerateDecision,
	} = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { DialogHelper, MessageHelper } = require('im/messenger/lib/helper');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLogger } = require('im/messenger/lib/logger');

	const logger = getLogger('lib--copilot');

	const REGENERATE_LOCK_TIMEOUT = 30000;

	/**
	 * The attempt counter and the timers of the lock live next to the class and not in the store or
	 * in an instance: the manager of the action panel is created anew for every open dialog and dies
	 * on a chat switch, while the lock has to outlive both.
	 */
	let regenerateAttemptCounter = 0;
	const regenerateLockTimers = new Map();

	/**
	 * @class CopilotManager
	 */
	class CopilotManager
	{
		static async fillStore()
		{
			const copilotData = MessengerParams.get('COPILOT_DATA', null);
			if (Type.isNull(copilotData))
			{
				return;
			}

			await serviceLocator.get('core').getStore().dispatch('usersModel/set', [copilotData]);
		}

		/**
		 * Whether the regenerate button belongs to this answer.
		 *
		 * @param {DialogId} dialogId
		 * @param {number|string} messageId
		 * @return {boolean}
		 */
		static isRegenerateAvailable(dialogId, messageId)
		{
			return CopilotManager.createRegenerateAvailabilityCheck(dialogId)(messageId);
		}

		/**
		 * The display rule of the button for a whole pass over the chat: the checks of the chat level
		 * and the search of the candidate are made once, and the returned predicate only compares
		 * identifiers. The order of the checks matters: an active generation hides the button even
		 * while the second side of the contract is not ready, and only a ready side turns on the
		 * aggregation over the tail of the chat. Until then the button stays where it is today: at
		 * every answer of a one-on-one chat with the assistant.
		 *
		 * @param {DialogId} dialogId
		 * @return {function(number|string): boolean}
		 */
		static createRegenerateAvailabilityCheck(dialogId)
		{
			if (!Feature.isAiAssistantRegenerateAvailable)
			{
				return () => false;
			}

			const dialogHelper = DialogHelper.createByDialogId(dialogId);
			if (!dialogHelper?.isCopilotDirect)
			{
				return () => false;
			}

			if (CopilotManager.#isGenerationRunning(dialogHelper.dialogModel))
			{
				return () => false;
			}

			if (!Feature.isAiAssistantRegenerateSignalsReady)
			{
				return () => true;
			}

			if (dialogHelper.dialogModel.hasNextPage)
			{
				return () => false;
			}

			const candidateId = CopilotManager.#store
				.getters['messagesModel/getRegenerateCandidateId'](dialogHelper.chatId)
			;

			return (messageId) => candidateId !== null && Number(candidateId) === Number(messageId);
		}

		/**
		 * @param {DialogId} dialogId
		 * @return {boolean}
		 */
		static isRegenerateLocked(dialogId)
		{
			return CopilotManager.#getRegenerateLock(dialogId) !== null;
		}

		/**
		 * Whether this answer is the one the repeat is being waited for: the waiting is shown on the
		 * button of the anchor answer only, and the panel derives its color from here.
		 *
		 * @param {DialogId} dialogId
		 * @param {number|string} messageId
		 * @return {boolean}
		 */
		static isRegenerateWaiting(dialogId, messageId)
		{
			const lock = CopilotManager.#getRegenerateLock(dialogId);

			return lock !== null && Number(lock.messageId) === Number(messageId);
		}

		/**
		 * Arms the lock of the chat at the answer the repeat was asked for. The upper bound of the
		 * waiting is the only guarantee against an eternal lock: the record of the chat is never
		 * deleted, and the answer of the subscriber may never arrive.
		 *
		 * @param {DialogId} dialogId
		 * @param {number|string} messageId
		 * @param {number} [timeout] the upper bound of the waiting, milliseconds
		 * @return {Promise<number|null>} the number of the armed attempt, null if nothing was armed
		 */
		static async lockRegenerate(dialogId, messageId, timeout = REGENERATE_LOCK_TIMEOUT)
		{
			regenerateAttemptCounter += 1;
			const attemptId = regenerateAttemptCounter;

			await CopilotManager.#store.dispatch('dialoguesModel/setCopilotRegenerateLock', {
				dialogId,
				messageId: Number(messageId),
				attemptId,
			});

			// the model refuses a lock it could not parse, and an unarmed lock gets no timer either
			if (CopilotManager.#getRegenerateLock(dialogId)?.attemptId !== attemptId)
			{
				logger.warn('CopilotManager.lockRegenerate: the lock was not armed', dialogId, messageId);

				return null;
			}

			CopilotManager.#clearRegenerateLockTimer(dialogId);
			regenerateLockTimers.set(String(dialogId), setTimeout(
				() => {
					void CopilotManager.releaseRegenerate(dialogId, attemptId);
				},
				timeout,
			));

			return attemptId;
		}

		/**
		 * Releases the lock of this attempt only: a late answer of a previous attempt must not
		 * release a lock armed after it.
		 *
		 * @param {DialogId} dialogId
		 * @param {number} attemptId
		 * @return {Promise<boolean>} whether this call was the one that released the lock
		 */
		static async releaseRegenerate(dialogId, attemptId)
		{
			const lock = CopilotManager.#getRegenerateLock(dialogId);
			if (lock?.attemptId !== attemptId)
			{
				return false;
			}

			CopilotManager.#clearRegenerateLockTimer(dialogId);

			await CopilotManager.#store.dispatch('dialoguesModel/clearCopilotRegenerateLock', { dialogId });

			return true;
		}

		/**
		 * Releases the lock as soon as the generation of the chat has started. Serves both sources of
		 * the start, because both of them are read by the same predicate, and both the subscription to
		 * the mutations of the store and the reconciliation on entering the chat come through here.
		 *
		 * @param {DialogId} dialogId
		 * @param {boolean} [isGenerationRunning] the state already read by the caller
		 * @return {Promise<boolean>}
		 */
		static async releaseRegenerateOnGenerationStart(dialogId, isGenerationRunning)
		{
			const lock = CopilotManager.#getRegenerateLock(dialogId);
			if (!lock)
			{
				return false;
			}

			if (!(isGenerationRunning ?? CopilotManager.isGenerationRunning(dialogId)))
			{
				return false;
			}

			return CopilotManager.releaseRegenerate(dialogId, lock.attemptId);
		}

		/**
		 * Reads the answer of the repeat command: what to do with the lock and what to tell the user.
		 * A pure function on purpose: showing the notification belongs to the caller, so the decision
		 * stays checkable without an interface.
		 *
		 * @param {{ decision?: string, errorText?: string }} [response]
		 * @return {{ release: boolean, showErrorToast: boolean, errorText: ?string }}
		 */
		static parseRegenerateOutcome(response)
		{
			const { decision, errorText } = response ?? {};

			if (decision === CopilotRegenerateDecision.accepted)
			{
				return { release: false, showErrorToast: false, errorText: null };
			}

			// a refusal is always told to the user: the text of the assistant when it came with the
			// answer, the standard phrase otherwise. A refusal the user already knows about arrives
			// as an ignored command, not as an error
			if (decision === CopilotRegenerateDecision.error)
			{
				return {
					release: true,
					showErrorToast: true,
					errorText: Type.isStringFilled(errorText) ? errorText : null,
				};
			}

			// a decision of a side we do not know about is released like an ignored one, but it means
			// the contract has moved: the release stays silent for the user and loud in the log
			if (!Type.isNil(decision) && decision !== CopilotRegenerateDecision.ignored)
			{
				logger.warn('CopilotManager.parseRegenerateOutcome: the decision is not recognized', decision);
			}

			// an ignored command and an answer of a side that does not tell its decision are both
			// released in silence: the previous behavior of the button is exactly this
			return { release: true, showErrorToast: false, errorText: null };
		}

		/**
		 * @param {DialogId} dialogId
		 * @return {boolean}
		 */
		static isGenerationRunning(dialogId)
		{
			const dialogModel = DialogHelper.createByDialogId(dialogId)?.dialogModel;

			return Boolean(dialogModel) && CopilotManager.#isGenerationRunning(dialogModel);
		}

		/**
		 * @param {DialogId} dialogId
		 * @return {CopilotRegenerateLock|null}
		 */
		static #getRegenerateLock(dialogId)
		{
			return CopilotManager.#store.getters['dialoguesModel/getCopilotRegenerateLock'](dialogId);
		}

		/**
		 * @param {DialogId} dialogId
		 */
		static #clearRegenerateLockTimer(dialogId)
		{
			const timerId = regenerateLockTimers.get(String(dialogId));
			if (timerId)
			{
				clearTimeout(timerId);
				regenerateLockTimers.delete(String(dialogId));
			}
		}

		/**
		 * The generation of the chat has two sources: its own runtime state and the transient
		 * placeholder of a live session, which is a server message and therefore the last one of the
		 * chat.
		 *
		 * @param {DialoguesModelState} dialogModel
		 * @return {boolean}
		 */
		static #isGenerationRunning(dialogModel)
		{
			if (dialogModel.copilotGenerationState?.status === CopilotGenerationStatus.generating)
			{
				return true;
			}

			const lastId = CopilotManager.#store.getters['messagesModel/getLastId'](dialogModel.chatId);
			if (!lastId)
			{
				return false;
			}

			return MessageHelper.createById(lastId)?.isCopilotProcess === true;
		}

		/**
		 * @return {MessengerCoreStore}
		 */
		static get #store()
		{
			return serviceLocator.get('core').getStore();
		}
	}

	module.exports = { CopilotManager };
});

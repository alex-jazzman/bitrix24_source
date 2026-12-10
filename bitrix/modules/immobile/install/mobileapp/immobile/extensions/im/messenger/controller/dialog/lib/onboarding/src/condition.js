/**
 * @module im/messenger/controller/dialog/lib/onboarding/src/condition
 */
jn.define('im/messenger/controller/dialog/lib/onboarding/src/condition', (require, exports, module) => {
	const { ConditionBase } = require('onboarding/condition');
	const { Type } = require('type');

	const { DialogHelper } = require('im/messenger/lib/helper');
	const { DialogType } = require('im/messenger/const');
	const { Feature, MobileFeature } = require('im/messenger/lib/feature');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { OnboardingRest } = require('im/messenger/provider/rest');
	const { UserRole } = require('im/messenger/const');

	class Condition extends ConditionBase
	{
		static isAttachmentButtonEnabled()
		{
			return (ctx) => {
				if (!ctx)
				{
					return false;
				}

				return ctx.canHaveAttachments === true;
			};
		}

		/**
		 * The item composition is decided by the chat controller (chat type, check-in gates, kind of
		 * user), and its verdict travels in the case context the same way canHaveAttachments does.
		 * Without the verdict there is nothing to point the hint at, so its absence means no.
		 */
		static canAttachCheckIn()
		{
			return (ctx) => ctx?.canAttachCheckIn === true;
		}

		static hasCheckInHistory()
		{
			return () => MessengerParams.hasCheckInHistory() === true;
		}

		/**
		 * Several cases aim their hint at the same icon, and all of them pass their conditions in one
		 * batch of an opened chat: which hint a person sees is then decided by a race in the background
		 * UI manager, and the daily limit of one hint per tab moves the loser away by a day. So a case
		 * that is ready to give way asks whether a rival for its target can still show here.
		 *
		 * Only a rival that really can show holds the queue: one already shown, or one whose own
		 * conditions this chat does not meet, is no obstacle - otherwise the case would wait forever in
		 * chats where no rival will ever appear. The rivals are asked with the context of the asking
		 * case: their conditions read `dialogId`, `chatId` and `canHaveAttachments`, and the batch of an
		 * opened chat gives every case the same three.
		 *
		 * The registry and the show history arrive as parameters, not as requires: the registry is built
		 * from this very module, and the history belongs to the mechanism the registry already talks to.
		 *
		 * Asked of a rival are its show history and its own conditions - not the daily limit and not the
		 * preset with the active tab, which the mechanism checks before either case gets its turn. The two
		 * verdicts agree only because the rivals here share the preset and the tab of the yielding case and
		 * the daily limit is common to all of them: a rival given a preset of its own would be yielded to
		 * in a chat where the mechanism does not even consider it.
		 *
		 * This condition must not be given to a case that is itself named in `caseIds` of another one: two
		 * cases yielding to each other would ask each other's conditions without end.
		 *
		 * @param {string[]} caseIds rivals for the same target, by id
		 * @param {function(): Case[]} getCases registry accessor
		 * @param {function(string): Promise<boolean>} isCaseAlreadyShown show history of the mechanism
		 * @return {function(object): Promise<boolean>}
		 */
		static noneOfCasesCanShow(caseIds, getCases, isCaseAlreadyShown)
		{
			return async (context) => {
				const rivals = getCases().filter((item) => caseIds.includes(item.id));

				for (const rival of rivals)
				{
					// eslint-disable-next-line no-await-in-loop
					if (await isCaseAlreadyShown(rival.id))
					{
						continue;
					}

					// eslint-disable-next-line no-await-in-loop
					if (await rival.checkConditions(context))
					{
						return false;
					}
				}

				return true;
			};
		}

		static isDirectChat()
		{
			return (ctx) => {
				const dialogHelper = Condition.#getDialogHelperFromContext(ctx);

				return dialogHelper?.isDirect === true;
			};
		}

		static isChatWithBot()
		{
			return (ctx) => {
				const dialogHelper = Condition.#getDialogHelperFromContext(ctx);

				return dialogHelper?.isBot === true;
			};
		}

		static isChannel()
		{
			return (ctx) => {
				const dialogHelper = Condition.#getDialogHelperFromContext(ctx);

				return dialogHelper?.isChannel === true;
			};
		}

		static isGroupChat()
		{
			return (ctx) => {
				const dialogHelper = Condition.#getDialogHelperFromContext(ctx);

				return dialogHelper?.dialogModel?.type === DialogType.chat;
			};
		}

		static isOnboardingInChatSupported()
		{
			return () => MobileFeature.canUseSpotlightIds();
		}

		static hasMessagesAtLeast(minQuantity)
		{
			return Condition.#createQuantityChecker(minQuantity, OnboardingRest.getMessagesAmountFromServer);
		}

		static hasFilesAtLeast(minQuantity)
		{
			return Condition.#createQuantityChecker(minQuantity, OnboardingRest.getFilesQuantityByChatId);
		}

		static canCreateVote()
		{
			return (context) => {
				return Feature.isVoteMessageAvailable && !DialogHelper.createByDialogId(context?.dialogId)?.isDirect;
			};
		}

		static hasParticipantsMoreThan(minQuantity)
		{
			return (context) => {
				const dialogHelper = DialogHelper.createByDialogId(context?.dialogId);

				if (!dialogHelper?.dialogModel)
				{
					return false;
				}

				return dialogHelper.dialogModel?.userCounter >= minQuantity;
			};
		}

		static #resolveChatId(chatId)
		{
			return Type.isNumber(chatId) ? chatId : null;
		}

		static #getDialogHelperFromContext(context)
		{
			const dialogHelper = DialogHelper.createByDialogId(context?.dialogId);

			if (!dialogHelper?.dialogModel || dialogHelper?.dialogModel?.role === UserRole.guest)
			{
				return null;
			}

			return dialogHelper;
		}

		static #createQuantityChecker(minQuantity, fetcher)
		{
			return async (context) => {
				if (!Condition.#resolveChatId(context?.chatId))
				{
					return false;
				}

				try
				{
					const quantity = await fetcher(context.chatId);

					if (!Type.isNumber(quantity))
					{
						return false;
					}

					return quantity >= minQuantity;
				}
				catch
				{
					return false;
				}
			};
		}
	}

	module.exports = {
		Condition,
	};
});

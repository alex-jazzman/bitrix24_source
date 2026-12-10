/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_application_core, im_v2_const, im_v2_lib_permission, im_v2_lib_logger, im_v2_lib_rest) {
	'use strict';

	class ReactionService {
		setReaction(messageId, reaction) {
			im_v2_lib_logger.Logger.warn('ReactionService: setReaction', messageId, reaction);
			const payload = {
				data: {
					messageId,
					reaction
				}
			};
			void im_v2_application_core.Core.getStore().dispatch('messages/reactions/setReaction', {
				messageId,
				reaction,
				userId: im_v2_application_core.Core.getUserId()
			});
			im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMessageReactionAdd, payload).catch(([error]) => {
				console.error('ReactionService: error setting reaction', error);
			});
		}
		removeReaction(messageId, reaction) {
			im_v2_lib_logger.Logger.warn('ReactionService: removeReaction', messageId, reaction);
			const payload = {
				data: {
					messageId,
					reaction
				}
			};
			void im_v2_application_core.Core.getStore().dispatch('messages/reactions/removeReaction', {
				messageId,
				reaction,
				userId: im_v2_application_core.Core.getUserId()
			});
			im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMessageReactionDelete, payload).catch(([error]) => {
				console.error('ReactionService: error removing reaction', error);
			});
		}
	}

	const reactionService = new ReactionService();
	const ReactionManager = {
		toggleReaction(messageId, reaction) {
			if (!ReactionManager.canSetReactions(messageId)) {
				return;
			}
			const ownReactions = im_v2_application_core.Core.getStore().getters['messages/reactions/getByMessageId'](messageId)?.ownReactions;
			if (ownReactions?.has(reaction)) {
				reactionService.removeReaction(messageId, reaction);
				return;
			}
			reactionService.setReaction(messageId, reaction);
		},
		canSetReactions(messageId) {
			const {
				getters
			} = im_v2_application_core.Core.getStore();
			const message = getters['messages/getById'](messageId);
			if (!message || message.error || !getters['messages/isRealMessage'](messageId)) {
				return false;
			}
			const dialog = getters['chats/getByChatId'](message.chatId);
			const canSetByRole = im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.setReaction, dialog.dialogId);
			if (!canSetByRole) {
				return false;
			}
			const user = getters['users/get'](dialog.dialogId);
			if (user?.type !== im_v2_const.UserType.bot) {
				return true;
			}
			const bot = getters['users/bots/getByUserId'](dialog.dialogId);
			return Boolean(bot?.reactionsEnabled);
		}
	};

	exports.ReactionManager = ReactionManager;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=reaction.bundle.js.map

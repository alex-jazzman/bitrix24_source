/**
 * @module im/messenger/controller/sidebar-v2/controller/base/src/permission-manager
 */
jn.define('im/messenger/controller/sidebar-v2/controller/base/src/permission-manager', (require, exports, module) => {
	const { Type } = require('type');
	const { ActionByUserType } = require('im/messenger/const');
	const { ChatPermission, UserPermission } = require('im/messenger/lib/permission-manager');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Loc } = require('im/messenger/controller/sidebar-v2/loc');

	class SidebarPermissionManager
	{
		constructor({ dialogId, dialogHelper })
		{
			this.dialogId = dialogId;
			this.dialogHelper = dialogHelper;
			this.chatPermission = ChatPermission;
			this.userPermission = UserPermission;
			this.userId = serviceLocator.get('core').getUserId();
		}

		canPin()
		{
			const store = serviceLocator.get('core').getStore();
			const recentItem = store.getters['recentModel/getById'](this.dialogId);

			return Type.isObject(recentItem);
		}

		canCall()
		{
			return this.chatPermission.canCall(this.dialogId);
		}

		canEdit()
		{
			if (!this.userPermission.canPerformActionByUserType(ActionByUserType.editChat))
			{
				return false;
			}

			return this.chatPermission.canEditDialog(this.dialogId);
		}

		canLeave()
		{
			return this.chatPermission.canLeaveFromChat(this.dialogId);
		}

		canDelete()
		{
			return this.dialogHelper.canBeDeleted;
		}

		/**
		 * @return {boolean}
		 */
		canClearHistoryForSelf()
		{
			if (this.dialogHelper.isBot || this.dialogHelper.isNotes || this.dialogHelper.isCopilotDirect)
			{
				return false;
			}

			return this.dialogHelper.canClearHistoryForSelf;
		}

		/**
		 * @return {boolean}
		 */
		canClearHistoryForAll()
		{
			if (this.dialogHelper.isBot || this.dialogHelper.isNotes || this.dialogHelper.isCopilotDirect)
			{
				return false;
			}

			return this.dialogHelper.canClearHistoryForAll;
		}

		/**
		 * @return {boolean}
		 */
		canClearHistory()
		{
			return this.canClearHistoryForAll() || this.canClearHistoryForSelf();
		}

		canCopyLink()
		{
			return this.dialogHelper.canCopyChatLink;
		}

		/**
		 * @return {boolean}
		 */
		canDeleteOwnMessage()
		{
			const dialogModel = this.dialogHelper?.dialogModel;
			if (!dialogModel)
			{
				return false;
			}

			// the model, not the dialog id: the shared ChatPermission keeps the dialog of its previous call
			// when it gets a numeric dialog id
			return this.chatPermission.canDeleteOwnMessage(dialogModel);
		}

		/**
		 * Removal of an own file or link from the sidebar: only a copilot chat asks for the right to delete
		 * own messages, elsewhere authorship alone decides.
		 *
		 * @return {boolean}
		 */
		canDeleteOwnSidebarItem()
		{
			if (!this.dialogHelper?.isCopilot)
			{
				return true;
			}

			return this.canDeleteOwnMessage();
		}

		canRemoveUserById(userId, dialogData)
		{
			return ChatPermission.canRemoveUserById(userId, dialogData);
		}

		canRemoveParticipants()
		{
			return ChatPermission.canRemoveParticipants(this.dialogId);
		}

		canMention()
		{
			return ChatPermission.canMention(this.dialogId);
		}

		canAddParticipants()
		{
			if (!this.userPermission.canPerformActionByUserType(ActionByUserType.joinChat))
			{
				return false;
			}

			if (this.dialogHelper.isDirect
				&& !this.userPermission.canPerformActionByUserType(ActionByUserType.joinChat, Number(this.dialogId)))
			{
				return false;
			}

			return this.chatPermission.canAddParticipants(this.dialogId);
		}

		canChangeOwner()
		{
			return this.chatPermission.canChangeOwner();
		}

		canChangeManagers(userId)
		{
			if (!this.userPermission.canPerformActionByUserType(ActionByUserType.beChatManager, userId))
			{
				return false;
			}

			return this.chatPermission.canChangeManagers(this.dialogId);
		}

		canHide()
		{
			return this.dialogHelper.isBot && !this.dialogHelper.isAiAssistant;
		}

		canMute()
		{
			return this.chatPermission.canMute(this.dialogId);
		}

		/**
		 * @return {string|null}
		 */
		getCallForbiddenReason()
		{
			const currentContext = this.chatPermission.canCall(this.dialogId, true);

			if (currentContext)
			{
				if (currentContext.isMoreOne === false)
				{
					return Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_CALL_ERROR_MOREONE');
				}

				if (currentContext.isLimit === true)
				{
					return Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_CALL_ERROR_LIMIT');
				}
			}

			return null;
		}
	}

	module.exports = { SidebarPermissionManager };
});

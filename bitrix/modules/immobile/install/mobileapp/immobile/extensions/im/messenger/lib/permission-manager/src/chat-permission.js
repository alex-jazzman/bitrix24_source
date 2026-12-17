/**
 * @module im/messenger/lib/permission-manager/chat-permission
 */
jn.define('im/messenger/lib/permission-manager/chat-permission', (require, exports, module) => {
	const { Type } = require('type');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Feature } = require('im/messenger/lib/feature');
	const { MessengerParams } = require('im/messenger/lib/params');
	const {
		UserRole,
		DialogActionType,
		DialogType,
		UserType,
		OpenlineStatus,
		ReactionType,
	} = require('im/messenger/const');

	const NETWORK_CONNECTOR_ID = 'network';

	const SoloCallDialogTypes = new Set([
		DialogType.chat,
		DialogType.open,
		DialogType.calendar,
	]);

	/**
	 * @typedef {'answer'|'skip'|'spam'|'finish'|'transfer'} OpenlineOperatorAction
	 */

	const MinimalRoleForAction = {
		[DialogActionType.readMessage]: UserRole.member,
		[DialogActionType.partialQuote]: UserRole.member,
		[DialogActionType.setReaction]: UserRole.member,
		[DialogActionType.openMessageMenu]: UserRole.member,
		[DialogActionType.openAvatarMenu]: UserRole.member,
		[DialogActionType.openSidebarMenu]: UserRole.member,
		[DialogActionType.followComments]: UserRole.member,
		// a thread rule is never below MEMBER on the server, so the floor never argues with the
		// threshold the chat sends - it refuses a reader with no membership
		[DialogActionType.createThread]: UserRole.member,
		[DialogActionType.postInThread]: UserRole.member,
		[DialogActionType.reply]: UserRole.member,
		[DialogActionType.mention]: UserRole.member,
		[DialogActionType.mute]: UserRole.guest,

		[DialogActionType.openComments]: UserRole.guest,
		[DialogActionType.openSidebar]: UserRole.guest,
	};

	class ChatPermission
	{
		constructor()
		{
			/**
			 * @type {DialoguesModelState}
			 */
			this.dialogData = Object.create(null);
		}

		/**
		 * @desc check is can call by dialog data (use id dialog "chat#" or dialog state object)
		 * @desc a guest starts a call only while the portal allows it (verbose mode then returns a flat false)
		 * @param {DialoguesModelState|string} dialogData
		 * @param {boolean} [verbose=false] - prop for verbose response, returns an object with a key
		 * @return {boolean|object}
		 */
		canCall(dialogData, verbose = false)
		{
			// client-side counterpart of the server-side guest start-call gate
			if (this.isCurrentUserGuest() && !this.isGuestOutgoingCallAvailable())
			{
				return false;
			}

			if (!this.setDialogData(dialogData))
			{
				return false;
			}

			const dialog = this.dialogData;
			const userLimit = this.getCallUsersLimit();
			const isLimit = dialog.userCounter > userLimit;
			const isEntityType = this.canCallByEntityType(dialog.entityType);
			const isDialogType = this.canCallByDialogType(dialog.type);
			const isMoreOne = dialog.userCounter > 1 || this.canStartSoloCall(dialog);
			const canCall = isMoreOne && !isLimit && isEntityType && isDialogType;

			if (verbose)
			{
				return {
					canCall,
					isMoreOne,
					isLimit,
					isEntityType,
					isDialogType,
				};
			}

			return canCall;
		}

		/**
		 * @desc Check a group call may start in a chat with the current user as its only member:
		 * the starter shares the guest link and the call waits for the sync invite period
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canStartSoloCall(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}

			const dialog = this.dialogData;
			if (dialog.userCounter !== 1 || dialog.parentChatId > 0)
			{
				return false;
			}

			if (!SoloCallDialogTypes.has(dialog.type))
			{
				return false;
			}

			if (this.isCurrentUserGuest() || !Feature.isChatWithGuestsAvailable)
			{
				return false;
			}

			return this.getSyncCallInvitePeriod() !== null && this.canInviteGuests(dialog);
		}

		/**
		 * @desc Returns the time a call started by the only chat member waits for the invited, in ms
		 * @return {?number}
		 */
		getSyncCallInvitePeriod()
		{
			const period = jnExtensionData.get('im:messenger/lib/permission-manager')?.call_sync_invite_period;

			return Number.isInteger(period) && period > 0 ? period : null;
		}

		/**
		 * @desc Check the current user (not the interlocutor) is a guest
		 * @return {boolean}
		 */
		isCurrentUserGuest()
		{
			return MessengerParams.getUserInfo()?.type === UserType.guest;
		}

		/**
		 * @desc Whether the portal lets a guest start a call
		 * @return {boolean}
		 */
		isGuestOutgoingCallAvailable()
		{
			return MessengerParams.getImFeatures().isGuestOutgoingCallAvailable === true;
		}

		/**
		 * @return {boolean}
		 */
		canHideChat()
		{
			return !this.isCurrentUserGuest();
		}

		/**
		 * @desc Check is can add participants to chat
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canAddParticipants(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}

			if (this.dialogData.permissions)
			{
				return this.iaCanAddBySettingChat() && this.canAddByChatType();
			}

			return this.isOwner();
		}

		/**
		 * @desc Check is can add participant by role setting chat
		 * @return {boolean}
		 */
		iaCanAddBySettingChat()
		{
			const installedRole = this.dialogData.permissions.manageUsersAdd;

			return this.getRightByLowRole(installedRole);
		}

		/**
		 * @desc Check is can add participant by role type chat
		 * @return {boolean}
		 */
		canAddByChatType()
		{
			const rolesByChatType = this.getDefaultRolesByChatType();
			const installedMinimalRole = rolesByChatType[DialogActionType.extend];

			return this.getRightByLowRole(installedMinimalRole);
		}

		/**
		 * @desc Get object with minimal installed roles by chat type
		 * @return {object}
		 */
		getDefaultRolesByChatType()
		{
			return this.getPermissionByChatType(this.dialogData.type);
		}

		getPermissionByChatType(chatType)
		{
			const chatPermissions = this.getChatPermissions();
			if (!chatPermissions?.byChatType)
			{
				return {};
			}

			// we can have a "user" type for "private" chats
			const currentChatType = chatType === DialogType.user ? DialogType.private : chatType;

			return chatPermissions.byChatType[currentChatType] ?? chatPermissions.byChatType[DialogType.default];
		}

		getActionGroupsByChatType(chatType)
		{
			const chatPermissions = this.getChatPermissions();
			if (!chatPermissions?.actionGroupsDefaults)
			{
				return {};
			}

			return chatPermissions.actionGroupsDefaults[chatType] ?? chatPermissions.actionGroupsDefaults[DialogType.default];
		}

		/**
		 * @desc Check is can manage the chat guest link. Mirrors web `manageGuestLink` gate:
		 * the three-layer role check honors the per-chat-type table, so chat types that keep the
		 * guest link at its ROLE_NONE default (e.g. collab) hide the option, consistent with the
		 * backend `Chat::canDo(ManageGuestLink)`. Regular chats override it to member and stay open.
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canInviteGuests(dialogData)
		{
			return this.canPerformActionByRole(DialogActionType.manageGuestLink, dialogData);
		}

		/**
		 * @desc Check is can link an org structure node to the chat. The action has no chat setting of
		 * its own, so only the per-chat-type table decides. A chat type the server takes no nodes in
		 * carries no row for the action at all, and a missing minimal role means "not available":
		 * getRightByLowRole() would answer true to the owner on it, which the server then refuses.
		 * That single reading is why canPerformActionByRole() is not used here: its #canByChatType()
		 * reads a missing row as "allowed", and it is shared by every other action, which relies on it.
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canLinkStructureNode(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}

			const rolesByChatType = this.getDefaultRolesByChatType();
			const installedMinimalRole = rolesByChatType?.[DialogActionType.linkStructureNode];
			if (Type.isUndefined(installedMinimalRole))
			{
				return false;
			}

			return this.getRightByLowRole(installedMinimalRole);
		}

		/**
		 * @desc Check is can remove participants to chat
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canRemoveParticipants(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}

			if (this.dialogData.permissions)
			{
				return this.canRemoveBySettingChat() && this.canRemoveByChatType();
			}

			return this.isOwner();
		}

		/**
		 * @desc Universal permission check by action. Mirrors web `PermissionManager.canPerformActionByRole`.
		 * Three layers AND-ed: static minimal role + per-chat-type default + per-chat actionGroup override.
		 * Use this for new permission checks; existing named methods are migrated to thin aliases.
		 * @param {string} action — DialogActionType value
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canPerformActionByRole(action, dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}

			return this.#canByRole(action)
				&& this.#canByChatType(action)
				&& this.#canByChatSettings(action);
		}

		/**
		 * @param {string} action
		 * @return {boolean}
		 */
		#canByRole(action)
		{
			const minimalRole = MinimalRoleForAction[action];
			if (Type.isUndefined(minimalRole))
			{
				return true;
			}

			return this.#checkMinimalRole(minimalRole, this.dialogData.role);
		}

		/**
		 * @param {string} action
		 * @return {boolean}
		 */
		#canByChatType(action)
		{
			const effectiveAction = this.#remapKickAndLeaveAction(action);
			const rolesByChatType = this.getDefaultRolesByChatType();
			const minimalRole = rolesByChatType?.[effectiveAction];
			if (Type.isUndefined(minimalRole))
			{
				return true;
			}

			return this.getRightByLowRole(minimalRole);
		}

		/**
		 * @param {string} action
		 * @return {boolean}
		 */
		#canByChatSettings(action)
		{
			if (this.dialogData.type === DialogType.user)
			{
				return true;
			}

			const groupName = this.#getGroupByAction(action);
			if (!groupName)
			{
				return true;
			}

			const minimalRole = this.dialogData.permissions?.[groupName] || UserRole.member;

			return this.#checkMinimalRole(minimalRole, this.dialogData.role);
		}

		/**
		 * @param {string} action
		 * @return {?string} actionGroup key (camelCase) or null if action is not in any group
		 */
		#getGroupByAction(action)
		{
			const actionGroups = this.getChatPermissions()?.actionGroups;
			if (!actionGroups)
			{
				return null;
			}

			const entry = Object.entries(actionGroups).find(([, actions]) => actions.includes(action));

			return entry ? entry[0] : null;
		}

		/**
		 * @param {string} action
		 * @return {string} effective action after kick → leave / leave → leaveOwner remap
		 */
		#remapKickAndLeaveAction(action)
		{
			if (action === DialogActionType.kick)
			{
				return DialogActionType.leave;
			}

			if (action === DialogActionType.leave && this.isOwner())
			{
				return DialogActionType.leaveOwner;
			}

			return action;
		}

		/**
		 * @desc Check is can change owner for chat
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canChangeOwner(dialogData)
		{
			return this.canPerformActionByRole(DialogActionType.changeOwner, dialogData);
		}

		/**
		 * @desc Check is can change managers (admins) for chat
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canChangeManagers(dialogData)
		{
			return this.canPerformActionByRole(DialogActionType.changeManagers, dialogData);
		}

		/**
		 * @desc Check is can remove participants by setting chat
		 * @return {boolean}
		 */
		canRemoveBySettingChat()
		{
			const installedRole = this.dialogData.permissions.manageUsersDelete;

			return this.getRightByLowRole(installedRole);
		}

		/**
		 * @desc Check is can remove participant by role type chat
		 * @return {boolean}
		 */
		canRemoveByChatType()
		{
			const rolesByChatType = this.getDefaultRolesByChatType();
			const installedMinimalRole = rolesByChatType[DialogActionType.kick];

			return this.getRightByLowRole(installedMinimalRole);
		}

		/**
		 * @desc Check is can edit chat
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canEditDialog(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}
			const rolesByChatType = this.getDefaultRolesByChatType();
			const installedMinimalRoleForEdit = rolesByChatType[DialogActionType.rename];
			if (installedMinimalRoleForEdit === UserRole.none)
			{
				return false;
			}

			if (this.canUpdateDialogByRole(dialogData))
			{
				return true;
			}

			return this.canManageUIDialog(dialogData);
		}

		/**
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canUpdateDialogByRole(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}
			const rolesByChatType = this.getDefaultRolesByChatType();
			const installedMinimalRole = rolesByChatType[DialogActionType.update];

			return this.getRightByLowRole(installedMinimalRole);
		}

		/**
		 * @desc Check is can edit dialog UI
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canManageUIDialog(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}

			const editUIRole = this.dialogData?.permissions.manageUi;

			return this.getRightByLowRole(editUIRole);
		}

		/**
		 * @desc Check is can leave from chat
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canLeaveFromChat(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}

			if (this.dialogData)
			{
				return this.canLeaveByChatType();
			}

			return false;
		}

		/**
		 * @desc Check is can remove participant by role type chat
		 * @return {boolean}
		 * @private
		 */
		canLeaveByChatType()
		{
			const rolesByChatType = this.getDefaultRolesByChatType();
			let actionType = DialogActionType.leave;

			const isOwner = this.isOwner();
			if (isOwner)
			{
				actionType = DialogActionType.leaveOwner;
			}
			const installedMinimalRole = rolesByChatType[actionType];

			return this.getRightByLowRole(installedMinimalRole);
		}

		/**
		 * @desc Check is can remove participants to chat
		 * @param {number|string} userId
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canRemoveUserById(userId, dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}

			if (this.dialogData.permissions)
			{
				const deletingUserRole = this.findRoleById(userId, this.dialogData);

				return this.getRightByLowRole(deletingUserRole);
			}

			return this.isOwner();
		}

		/**
		 * @desc Get right by lower role
		 * @param {string} compareRole
		 * @return {boolean}
		 */
		getRightByLowRole(compareRole)
		{
			if (compareRole === UserRole.none)
			{
				return false;
			}

			const currentRole = this.dialogData.role;

			switch (currentRole)
			{
				case UserRole.owner:
					return true;
				case UserRole.manager:
					return [UserRole.manager, UserRole.member, UserRole.guest].includes(compareRole);
				case UserRole.member:
					return [UserRole.member, UserRole.guest].includes(compareRole);
				default:
					return false;
			}
		}

		/**
		 * @desc Get role user by id from dialog data
		 * @param {number} userId
		 * @param {DialoguesModelState} dialogData
		 * @return {string}
		 */
		findRoleById(userId, dialogData)
		{
			if (Type.isUndefined(dialogData))
			{
				return UserRole.none;
			}

			if (userId === dialogData.owner)
			{
				return UserRole.owner;
			}

			if (dialogData.managerList.includes(userId))
			{
				return UserRole.manager;
			}

			return UserRole.member;
		}

		/**
		 * @desc Set data dialog
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 * @private
		 */
		setDialogData(dialogData)
		{
			if (Type.isString(dialogData))
			{
				this.store = serviceLocator.get('core').getStore();
				const dialogState = this.store.getters['dialoguesModel/getById'](dialogData);
				if (Type.isUndefined(dialogState))
				{
					return false;
				}

				this.dialogData = dialogState;

				return true;
			}

			if (Type.isObject(dialogData))
			{
				if (Type.isUndefined(dialogData.permissions))
				{
					return false;
				}

				this.dialogData = dialogData;

				return true;
			}

			// Without a dialog the data of the previously checked chat must not be reused.
			return false;
		}

		/**
		 * @desc Returns count max user for call
		 * @return {number} userLimit
		 */
		getCallUsersLimit()
		{
			// eslint-disable-next-line no-undef
			const userLimit = MessengerParams.get('CALL_SERVER_MAX_USERS', null)
				?? jnExtensionData.get('im:messenger/lib/permission-manager').call_server_max_users
			;
			return userLimit;
		}

		getChatOptions()
		{
			// eslint-disable-next-line no-undef
			const { userChatOptions } = jnExtensionData.get('im:messenger/lib/permission-manager');

			return userChatOptions;
		}

		/**
		 * @return {MessengerPermissions}
		 */
		getChatPermissions()
		{
			return MessengerParams.getPermissions();
		}

		/**
		 * @desc check is can call by entity type dialog ( chat )
		 * @param {string} entityType
		 * @return {boolean}
		 */
		canCallByEntityType(entityType)
		{
			const userChatOptions = this.getChatOptions();
			if (entityType in userChatOptions)
			{
				return userChatOptions[entityType].CALL;
			}

			return userChatOptions.DEFAULT.CALL;
		}

		/**
		 * @desc Check is can change message auto delete delay
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canChangeMessagesAutoDeleteDelay(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}

			const rolesByChatType = this.getDefaultRolesByChatType();
			const installedMinimalRole = rolesByChatType[DialogActionType.changeMessagesAutoDeleteDelay];

			return this.getRightByLowRole(installedMinimalRole);
		}

		/**
		 * @desc check is can call by dialog type ( chat )
		 * @param {string} type
		 * @return {boolean}
		 */
		canCallByDialogType(type)
		{
			return ![
				DialogType.copilot,
				DialogType.channel,
				DialogType.openChannel,
				DialogType.generalChannel,
				DialogType.comment,
			].includes(type);
		}

		/**
		 * @desc Returns is owner chat
		 * @param {?DialoguesModelState} dialogData
		 * @return {boolean}
		 */
		isOwner(dialogData = null)
		{
			const currentUserId = MessengerParams.getUserId();
			const dialogModelState = dialogData || this.dialogData;

			return dialogModelState.owner === currentUserId;
		}

		/**
		 * @desc Check is can post message to current chat
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canPost(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}

			if (
				Feature.isVibecodeAppChatSendPermissionAvailable
				&& this.dialogData.type === DialogType.vibecodeApp
				&& !this.#canByChatType(DialogActionType.send)
			)
			{
				return false;
			}

			const canPostByRole = (
				Type.isUndefined(this.dialogData.permissions)
				|| Type.isUndefined(this.dialogData.permissions.manageMessages)
				|| this.getRightByLowRole(this.dialogData.permissions.manageMessages)
			);

			if (this.dialogData.type === DialogType.lines)
			{
				return canPostByRole && this.#canPostInOpenline();
			}

			return canPostByRole;
		}

		/**
		 * @desc Operator actions of the openline list row: they depend on the chat owner only
		 * @param {DialoguesModelState|string} dialogData
		 * @return {Array<'answer'|'skip'|'spam'|'finish'>}
		 */
		getOpenlineActionsByOwner(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return [];
			}

			const owner = Number(this.dialogData.owner);
			if (owner === 0)
			{
				return ['answer', 'skip', 'spam'];
			}

			if (owner === MessengerParams.getUserId())
			{
				return ['finish', 'spam'];
			}

			return [];
		}

		/**
		 * @desc Operator actions of the openline chat: the list rules refined by the session state.
		 * An unanswered session may also be transferred, as in the web ChatControlPanel.
		 * @param {DialoguesModelState|string} dialogData
		 * @return {Array<OpenlineOperatorAction>}
		 */
		getOpenlineActions(dialogData)
		{
			if (!this.setDialogData(dialogData) || this.dialogData.type !== DialogType.lines)
			{
				return [];
			}

			const { isUnassigned, isOwner, isClosed, isBlocked } = this.#getOpenlineState();
			if (isClosed)
			{
				return [];
			}

			if (isUnassigned)
			{
				return isBlocked ? ['skip'] : ['answer', 'skip', 'transfer', 'spam'];
			}

			if (isOwner)
			{
				// Spam closes the session on the server without a reply to the client, so the reply window does not limit it.
				return isBlocked ? ['finish', 'spam'] : ['transfer', ...this.getOpenlineActionsByOwner(dialogData)];
			}

			return [];
		}

		/**
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canOperatorAnswer(dialogData)
		{
			return this.getOpenlineActions(dialogData).includes('answer');
		}

		/**
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canOperatorSkip(dialogData)
		{
			return this.getOpenlineActions(dialogData).includes('skip');
		}

		/**
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canOperatorSpam(dialogData)
		{
			return this.getOpenlineActions(dialogData).includes('spam');
		}

		/**
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canOperatorFinish(dialogData)
		{
			return this.getOpenlineActions(dialogData).includes('finish');
		}

		/**
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canOperatorTransfer(dialogData)
		{
			return this.getOpenlineActions(dialogData).includes('transfer');
		}

		/**
		 * @return {boolean}
		 */
		#canPostInOpenline()
		{
			const { isUnassigned, isMine, isClosed, isBlocked } = this.#getOpenlineState();

			return isMine && !isUnassigned && !isClosed && !isBlocked;
		}

		/**
		 * @return {string}
		 */
		#getOpenlineConnectorId()
		{
			const store = serviceLocator.get('core').getStore();
			const session = store.getters['dialoguesModel/openlinesModel/getSession'](this.dialogData.chatId);
			if (Type.isStringFilled(session?.connectorId))
			{
				return session.connectorId;
			}

			const { entityId } = this.dialogData;
			if (Type.isStringFilled(entityId))
			{
				return entityId.split('|')[0];
			}

			return '';
		}

		/**
		 * @return {{ isUnassigned: boolean, isOwner: boolean, isMine: boolean, isClosed: boolean, isBlocked: boolean }}
		 */
		#getOpenlineState()
		{
			const store = serviceLocator.get('core').getStore();
			const { chatId } = this.dialogData;
			const session = store.getters['dialoguesModel/openlinesModel/getSession'](chatId);
			const currentUserId = MessengerParams.getUserId();
			const owner = Number(this.dialogData.owner);

			const isOwner = owner === currentUserId;

			return {
				isUnassigned: owner === 0,
				isOwner,
				isMine: isOwner || (session !== null && Number(session.operatorId) === currentUserId),
				isClosed: session !== null && session.isClosed === true && session.status === OpenlineStatus.answered,
				isBlocked: store.getters['dialoguesModel/openlinesModel/isBlocked'](chatId),
			};
		}

		canReply(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}
			const minimalRole = MinimalRoleForAction[DialogActionType.reply];
			if (!this.#checkMinimalRole(minimalRole, this.dialogData.role))
			{
				return false;
			}

			return this.canPost(dialogData);
		}

		canMention(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}
			const minimalRole = MinimalRoleForAction[DialogActionType.mention];
			if (!this.#checkMinimalRole(minimalRole, this.dialogData.role))
			{
				return false;
			}

			return this.canPost(dialogData);
		}

		canOpenMessageMenu(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}
			const minimalRole = MinimalRoleForAction[DialogActionType.openMessageMenu];

			return this.#checkMinimalRole(minimalRole, this.dialogData.role);
		}

		canOpenAvatarMenu(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}
			const minimalRole = MinimalRoleForAction[DialogActionType.openAvatarMenu];

			return this.#checkMinimalRole(minimalRole, this.dialogData.role);
		}

		canDeleteOtherMessage(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}

			const rolesByChatType = this.getDefaultRolesByChatType();
			const installedMinimalRole = rolesByChatType[DialogActionType.deleteOthersMessage];

			return this.getRightByLowRole(installedMinimalRole);
		}

		/**
		 * @desc Check is can delete own messages (including unread ones)
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canDeleteOwnMessage(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}

			const rolesByChatType = this.getDefaultRolesByChatType();
			const installedMinimalRole = rolesByChatType[DialogActionType.deleteOwnMessage];

			if (Type.isUndefined(installedMinimalRole))
			{
				return true;
			}

			return this.getRightByLowRole(installedMinimalRole);
		}

		canDeleteChat(dialogData)
		{
			return this.canPerformActionByRole(DialogActionType.delete, dialogData);
		}

		/**
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canClearHistoryForSelf(dialogData)
		{
			return this.#canClearHistoryByType(dialogData, DialogActionType.deleteHistoryForSelf);
		}

		/**
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canClearHistoryForAll(dialogData)
		{
			return this.#canClearHistoryByType(dialogData, DialogActionType.deleteHistoryForAll);
		}

		/**
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canSetReaction(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}
			const minimalRole = MinimalRoleForAction[DialogActionType.setReaction];

			return this.#checkMinimalRole(minimalRole, this.dialogData.role);
		}

		/**
		 * @desc Reactions allowed in the chat; null means no restriction
		 * @param {DialoguesModelState|string} dialogData
		 * @return {Array<string>|null}
		 */
		getAllowedReactions(dialogData)
		{
			if (!this.setDialogData(dialogData) || this.dialogData.type !== DialogType.lines)
			{
				return null;
			}

			if (this.#getOpenlineConnectorId() === NETWORK_CONNECTOR_ID)
			{
				return null;
			}

			return [ReactionType.like];
		}

		/**
		 * @param {DialoguesModelState|string} dialogData
		 * @param {string} reactionId
		 * @return {boolean}
		 */
		isReactionAllowed(dialogData, reactionId)
		{
			const allowedReactions = this.getAllowedReactions(dialogData);

			return allowedReactions === null || allowedReactions.includes(reactionId);
		}

		/**
		 * @param {DialoguesModelState|string} dialogData
		 * @return {boolean}
		 */
		canMute(dialogData)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}
			const minimalRole = MinimalRoleForAction[DialogActionType.mute];

			return this.#checkMinimalRole(minimalRole, this.dialogData.role);
		}

		/**
		 * @param {DialoguesModelState|string} dialogData
		 * @param {string} dialogActionType
		 * @return {boolean}
		 */
		#canClearHistoryByType(dialogData, dialogActionType)
		{
			if (!this.setDialogData(dialogData))
			{
				return false;
			}

			const rolesByChatType = this.getDefaultRolesByChatType();
			const installedMinimalRole = rolesByChatType[dialogActionType];
			if (Type.isNil(installedMinimalRole))
			{
				// No role from the server means no right, whatever the role of the user: the server decides.
				return false;
			}

			return this.getRightByLowRole(installedMinimalRole);
		}

		#checkMinimalRole(minimalRole, roleToCheck)
		{
			if (minimalRole === UserRole.none)
			{
				return false;
			}

			const roleWeights = {};
			Object.values(UserRole).forEach((role, index) => {
				roleWeights[role] = index;
			});

			return roleWeights[roleToCheck] >= roleWeights[minimalRole];
		}
	}

	module.exports = {
		ChatPermission: new ChatPermission(),
	};
});

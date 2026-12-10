/**
 * @module im/messenger/model/dialogues/validator
 */

jn.define('im/messenger/model/dialogues/validator', (require, exports, module) => {
	const { Type } = require('type');
	const { DateHelper, Url } = require('im/messenger/lib/helper');
	const { UserRole, DialogBackgroundId, CopilotGenerationStatus } = require('im/messenger/const');
	const { mergeImmutable } = require('utils/object');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');

	const { LoggerManager } = require('im/messenger/lib/logger');
	const logger = LoggerManager.getInstance().getLogger('model--dialogues');

	/**
	 * @param {object} fields
	 * @param {{fromLocalDatabase: boolean}} options
	 * @returns {object}
	 */
	function validate(fields, options = {})
	{
		const result = {};
		const {
			fromLocalDatabase = false,
		} = options;

		if (!Type.isUndefined(fields.dialog_id))
		{
			fields.dialogId = fields.dialog_id;
		}

		if (Type.isNumber(fields.dialogId) || Type.isStringFilled(fields.dialogId))
		{
			result.dialogId = fields.dialogId.toString();
		}

		if (!Type.isUndefined(fields.chat_id))
		{
			fields.chatId = fields.chat_id;
		}
		else if (!Type.isUndefined(fields.id))
		{
			fields.chatId = fields.id;
		}

		if (Type.isNumber(fields.chatId) || Type.isStringFilled(fields.chatId))
		{
			result.chatId = Number.parseInt(fields.chatId, 10);
		}

		if (Type.isStringFilled(fields.type))
		{
			result.type = fields.type.toString();
		}

		if (Type.isNumber(fields.quoteId))
		{
			result.quoteId = Number.parseInt(fields.quoteId, 10);
		}

		if (Type.isNumber(fields.counter) || Type.isStringFilled(fields.counter))
		{
			result.counter = Number.parseInt(fields.counter, 10);
		}

		if (!Type.isUndefined(fields.user_counter))
		{
			result.userCounter = fields.user_counter;
		}

		if (!Type.isUndefined(fields.participants))
		{
			result.participants = fields.participants.map(
				(userId) => (Type.isString(userId) ? parseInt(userId, 10) : userId),
			);
		}

		if (Type.isNumber(fields.userCounter) || Type.isStringFilled(fields.userCounter))
		{
			result.userCounter = Number.parseInt(fields.userCounter, 10);
		}

		if (!Type.isUndefined(fields.last_id))
		{
			fields.lastId = fields.last_id;
		}

		if (Type.isNumber(fields.lastId) || Type.isStringFilled(fields.lastId))
		{
			result.lastReadId = Number.parseInt(fields.lastId, 10);
		}

		if (Type.isNumber(fields.lastReadId) || Type.isStringFilled(fields.lastReadId))
		{
			result.lastReadId = Number.parseInt(fields.lastReadId, 10);
		}

		if (!Type.isUndefined(fields.marked_id))
		{
			fields.markedId = fields.marked_id;
		}

		if (Type.isNumber(fields.markedId))
		{
			result.markedId = fields.markedId;
		}

		// written by the client alone - the server has no such field, so a loaded chat leaves it as it is
		if (Type.isNumber(fields.localMarkedId))
		{
			result.localMarkedId = fields.localMarkedId;
		}

		if (!Type.isUndefined(fields.last_message_id))
		{
			fields.lastMessageId = fields.last_message_id;
		}

		if (Type.isNumber(fields.lastLoadParticipantId))
		{
			result.lastLoadParticipantId = fields.lastLoadParticipantId;
		}

		if (Type.isPlainObject(fields.participantsCursor))
		{
			result.participantsCursor = fields.participantsCursor;
		}
		else if (Type.isNull(fields.participantsCursor))
		{
			result.participantsCursor = null;
		}

		if (Type.isNumber(fields.lastMessageId) || Type.isStringFilled(fields.lastMessageId))
		{
			result.lastMessageId = Number.parseInt(fields.lastMessageId, 10);
		}

		if (Type.isPlainObject(fields.last_message_views))
		{
			fields.lastMessageViews = fields.last_message_views;
		}

		if (Type.isPlainObject(fields.lastMessageViews))
		{
			result.lastMessageViews = prepareLastMessageViews(fields.lastMessageViews);
		}

		if (Type.isBoolean(fields.hasPrevPage))
		{
			result.hasPrevPage = fields.hasPrevPage;
		}

		if (Type.isBoolean(fields.hasNextPage))
		{
			result.hasNextPage = fields.hasNextPage;
		}

		if (!Type.isUndefined(fields.textareaMessage))
		{
			result.textareaMessage = fields.textareaMessage.toString();
		}

		if (!Type.isUndefined(fields.title))
		{
			fields.name = fields.title;
		}

		if (Type.isNumber(fields.name) || Type.isStringFilled(fields.name))
		{
			result.name = jnComponent.convertHtmlEntities(fields.name.toString());
		}

		if (!Type.isUndefined(fields.owner))
		{
			fields.ownerId = fields.owner;
		}

		if (Type.isNumber(fields.ownerId) || Type.isStringFilled(fields.ownerId))
		{
			result.owner = Number.parseInt(fields.ownerId, 10);
		}

		if (Type.isStringFilled(fields.avatar))
		{
			const urlHelper = new Url(fields.avatar);
			result.avatar = fromLocalDatabase ? fields.avatar : urlHelper.getPreparedAvatarUrl();
		}

		if (Type.isStringFilled(fields.color))
		{
			result.color = fields.color;
		}

		if (Type.isBoolean(fields.extranet))
		{
			result.extranet = fields.extranet;
		}

		if (Type.isStringFilled(fields.entity_data_1))
		{
			result.entityData1 = fields.entity_data_1;
		}

		if (Type.isStringFilled(fields.entity_data_2))
		{
			result.entityData2 = fields.entity_data_2;
		}

		if (Type.isStringFilled(fields.entity_data_3))
		{
			result.entityData3 = fields.entity_data_3;
		}

		if (!Type.isUndefined(fields.entity_type))
		{
			fields.entityType = fields.entity_type;
		}

		if (Type.isStringFilled(fields.entityType))
		{
			result.entityType = fields.entityType;
		}

		if (!Type.isUndefined(fields.entity_id))
		{
			fields.entityId = fields.entity_id;
		}

		if (Type.isNumber(fields.entityId) || Type.isStringFilled(fields.entityId))
		{
			result.entityId = fields.entityId.toString();
		}

		if (Type.isStringFilled(fields.entityData1))
		{
			result.entityData1 = fields.entityData1;
		}

		if (Type.isStringFilled(fields.entityData2))
		{
			result.entityData2 = fields.entityData2;
		}

		if (Type.isStringFilled(fields.entityData3))
		{
			result.entityData3 = fields.entityData3;
		}

		if (Type.isPlainObject(fields.entityLink))
		{
			result.entityLink = fields.entityLink;
		}

		if (!Type.isUndefined(fields.date_create))
		{
			fields.dateCreate = fields.date_create;
		}

		if (!Type.isUndefined(fields.dateCreate))
		{
			result.dateCreate = DateHelper.cast(fields.dateCreate);
		}

		if (Type.isPlainObject(fields.public))
		{
			result.public = {};

			if (Type.isStringFilled(fields.public.code))
			{
				result.public.code = fields.public.code;
			}

			if (Type.isStringFilled(fields.public.link))
			{
				result.public.link = fields.public.link;
			}
		}

		// if (!Type.isUndefined(fields.readed_list))
		// {
		// 	fields.readList = fields.readed_list;
		// }
		// if (Type.isArray(fields.readList))
		// {
		// 	result.readList = this.prepareReadList(fields.readList);
		// }

		if (!Type.isUndefined(fields.writing_list))
		{
			fields.writingList = fields.writing_list;
		}

		if (Type.isArray(fields.inputActions))
		{
			result.inputActions = prepareInputActions(fields.inputActions);
		}

		if (!Type.isUndefined(fields.manager_list))
		{
			fields.managerList = fields.manager_list;
		}

		if (Type.isArray(fields.managerList))
		{
			result.managerList = [];

			fields.managerList.forEach((userId) => {
				userId = Number.parseInt(userId, 10);
				if (userId > 0)
				{
					result.managerList.push(userId);
				}
			});
		}

		if (!Type.isUndefined(fields.mute_list))
		{
			fields.muteList = fields.mute_list;
		}

		if (Type.isArray(fields.muteList) || Type.isPlainObject(fields.muteList))
		{
			result.muteList = prepareMuteList(fields.muteList);
		}

		if (Type.isBoolean(fields.inited))
		{
			result.inited = fields.inited;
		}

		if (Type.isBoolean(fields.hasMoreUnreadToLoad))
		{
			result.hasMoreUnreadToLoad = fields.hasMoreUnreadToLoad;
		}

		if (Type.isString(fields.description))
		{
			result.description = fields.description;
		}

		if (Type.isNumber(fields.disk_folder_id))
		{
			result.diskFolderId = fields.disk_folder_id;
		}
		else if (Type.isNumber(fields.diskFolderId))
		{
			result.diskFolderId = fields.diskFolderId;
		}

		fields.role = fields.role?.toString().toLowerCase();
		if (UserRole[fields.role])
		{
			result.role = fields.role;
		}

		if (!Type.isUndefined(fields.permissions))
		{
			result.permissions = {};
			if (Type.isObject(fields.permissions))
			{
				result.permissions = preparePermissions(fields.permissions);
			}

			result.permissions = mergeImmutable(ChatPermission.getActionGroupsByChatType(result.type), result.permissions);
		}

		if (Type.isBoolean(fields.text_field_enabled) || Type.isBoolean(fields.textFieldEnabled))
		{
			result.textFieldEnabled = fields.text_field_enabled ?? fields.textFieldEnabled;
		}

		if (Type.isStringFilled(fields.background_id) || Type.isStringFilled(fields.backgroundId))
		{
			result.backgroundId = fields.background_id ?? fields.backgroundId;
		}

		if (Type.isNull(fields.background_id) || Type.isNull(fields.backgroundId))
		{
			result.backgroundId = DialogBackgroundId.default;
		}

		if (Type.isStringFilled(fields.aiProvider))
		{
			result.aiProvider = fields.aiProvider;
		}

		if (Type.isStringFilled(fields.ai_provider))
		{
			result.aiProvider = fields.ai_provider;
		}

		if (Type.isNumber(fields.parentChatId) || Type.isNumber(fields.parent_chat_id))
		{
			result.parentChatId = fields.parent_chat_id ?? fields.parentChatId;
		}

		if (Type.isNumber(fields.parentMessageId) || Type.isNumber(fields.parent_message_id))
		{
			result.parentMessageId = fields.parent_message_id ?? fields.parentMessageId;
		}

		if (Type.isBoolean(fields.canHaveThreads))
		{
			result.canHaveThreads = fields.canHaveThreads;
		}

		if (Type.isBoolean(fields.threadsEnabled))
		{
			result.threadsEnabled = fields.threadsEnabled;
		}

		if (fields.tariffRestrictions)
		{
			result.tariffRestrictions = fields.tariffRestrictions;
		}

		if (Type.isNumber(fields.messagesAutoDeleteDelay))
		{
			result.messagesAutoDeleteDelay = fields.messagesAutoDeleteDelay;
		}

		if (Type.isPlainObject(fields.recentConfig))
		{
			result.recentConfig = fields.recentConfig;
		}

		if (Type.isBoolean(fields.contains_collaber))
		{
			result.containsCollaber = fields.contains_collaber;
		}

		if (Type.isBoolean(fields.containsCollaber))
		{
			result.containsCollaber = fields.containsCollaber;
		}

		if (Type.isNumber(fields.guestCount))
		{
			result.guestCount = fields.guestCount;
		}

		if (Type.isPlainObject(fields.copilotGenerationState))
		{
			result.copilotGenerationState = prepareCopilotGenerationState(fields.copilotGenerationState);
		}
		else if (Type.isNull(fields.copilotGenerationState))
		{
			// server data is the source of truth: an explicit null resets the local state
			result.copilotGenerationState = null;
		}

		if (Type.isPlainObject(fields.copilotRegenerateLock))
		{
			result.copilotRegenerateLock = prepareCopilotRegenerateLock(fields.copilotRegenerateLock);
		}
		else if (Type.isNull(fields.copilotRegenerateLock))
		{
			result.copilotRegenerateLock = null;
		}

		return result;
	}

	/**
	 * @param {LastMessageViews} rawLastMessageViews
	 */
	function prepareLastMessageViews(rawLastMessageViews)
	{
		if (Type.isObject(rawLastMessageViews.firstViewer) || rawLastMessageViews.firstViewer === null)
		{
			return rawLastMessageViews;
		}

		let countOfViewers = rawLastMessageViews.countOfViewers;
		let rawFirstViewers = rawLastMessageViews.firstViewers;
		let messageId = rawLastMessageViews.messageId;
		let firstViewer = null;

		try
		{
			if (
				Type.isUndefined(countOfViewers)
				&& !Type.isUndefined(rawLastMessageViews.count_of_viewers)
			) // old rest response
			{
				countOfViewers = rawLastMessageViews.count_of_viewers;
				rawFirstViewers = rawLastMessageViews.first_viewers;
				messageId = rawLastMessageViews.message_id;

				for (const rawFirstViewer of rawFirstViewers)
				{
					if (rawFirstViewer.user_id === MessengerParams.getUserId())
					{
						continue;
					}

					firstViewer = {
						userId: rawFirstViewer.user_id,
						userName: rawFirstViewer.user_name,
						date: DateHelper.cast(rawFirstViewer.date),
					};
					break;
				}
			}
			else
			{
				if (Type.isNil(rawFirstViewers))
				{
					// case for get data from local db (lastMessageViews is empty object)
					return {
						countOfViewers: 0,
						firstViewer: null,
						messageId: 0,
					};
				}

				for (const rawFirstViewer of rawFirstViewers)
				{
					if (rawFirstViewer.userId === MessengerParams.getUserId())
					{
						continue;
					}

					firstViewer = {
						userId: rawFirstViewer.userId,
						userName: rawFirstViewer.userName,
						date: DateHelper.cast(rawFirstViewer.date),
					};
					break;
				}
			}
		}
		catch (error)
		{
			logger.error('dialoguesModel.prepareLastMessageViews.catch:', error);
		}

		if (countOfViewers > 0 && !firstViewer)
		{
			throw new Error('dialoguesModel: no first viewer for message');
		}

		return {
			countOfViewers,
			firstViewer,
			messageId,
		};
	}

	/**
	 * @param muteList
	 * @return {Array<number>}
	 */
	function prepareMuteList(muteList)
	{
		const result = [];

		if (Type.isArray(muteList))
		{
			muteList.forEach((userId) => {
				userId = Number.parseInt(userId, 10);
				if (userId > 0)
				{
					result.push(userId);
				}
			});
		}
		else if (Type.isPlainObject(muteList))
		{
			Object.entries(muteList).forEach(([key, value]) => {
				if (!value)
				{
					return;
				}
				const userId = Number.parseInt(key, 10);
				if (userId > 0)
				{
					result.push(userId);
				}
			});
		}

		return result;
	}

	/**
	 * @param {Array<InputActionNotify>} inputActions
	 * @return {Array<InputActionNotify>}
	 */
	function prepareInputActions(inputActions)
	{
		const isValidAction = (action) => {
			if (
				!Type.isNumber(action.userId)
				|| !Type.isString(action.userFirstName)
				|| !Type.isObject(action.action)
			)
			{
				return false;
			}

			const { type, statusMessageCode } = action.action;

			return Type.isString(type) && (Type.isString(statusMessageCode) || Type.isNull(statusMessageCode));
		};

		return inputActions
			.filter((element) => isValidAction(element))
			.map(({ userId, userFirstName, action }) => ({
				userId,
				userFirstName,
				action,
			}));
	}

	/**
	 * The model keeps only an active generation: any terminal status
	 * (stopped/completed/error) is normalized to null.
	 * The server chat-load returns only { status: 'generating', initiatorId } or null.
	 *
	 * @param {CopilotGenerationState} rawState
	 * @return {CopilotGenerationState | null}
	 */
	function prepareCopilotGenerationState(rawState)
	{
		if (rawState.status !== CopilotGenerationStatus.generating)
		{
			return null;
		}

		const messageId = Number(rawState.messageId);

		return {
			status: CopilotGenerationStatus.generating,
			initiatorId: Number.parseInt(rawState.initiatorId, 10) || 0,
			messageId: Number.isInteger(messageId) && messageId > 0 ? messageId : null,
		};
	}

	/**
	 * Both fields of the lock are normalized to numbers. An unparsable value gives no lock at all:
	 * neither the answer of the subscriber nor the upper bound of the waiting could release a lock
	 * whose attempt number is not a number, and the chat would stay shut until a restart.
	 *
	 * @param {CopilotRegenerateLock} rawLock
	 * @return {CopilotRegenerateLock|null}
	 */
	function prepareCopilotRegenerateLock(rawLock)
	{
		const messageId = Number.parseInt(rawLock.messageId, 10);
		const attemptId = Number.parseInt(rawLock.attemptId, 10);

		if (Number.isNaN(messageId) || Number.isNaN(attemptId))
		{
			return null;
		}

		return { messageId, attemptId };
	}

	/**
	 * @param fields
	 * @return {DialogPermissions}
	 */
	function preparePermissions(fields)
	{
		const result = {};
		if (Type.isStringFilled(fields.manage_users_add) || Type.isStringFilled(fields.manageUsersAdd))
		{
			result.manageUsersAdd = fields.manage_users_add || fields.manageUsersAdd;
		}

		if (Type.isStringFilled(fields.manage_users_delete) || Type.isStringFilled(fields.manageUsersDelete))
		{
			result.manageUsersDelete = fields.manage_users_delete || fields.manageUsersDelete;
		}

		if (Type.isStringFilled(fields.manage_ui) || Type.isStringFilled(fields.manageUi))
		{
			result.manageUi = fields.manage_ui || fields.manageUi;
		}

		if (Type.isStringFilled(fields.manage_settings) || Type.isStringFilled(fields.manageSettings))
		{
			result.manageSettings = fields.manage_settings || fields.manageSettings;
		}

		if (Type.isStringFilled(fields.manage_messages) || Type.isStringFilled(fields.manageMessages))
		{
			result.manageMessages = fields.manage_messages || fields.manageMessages;
		}

		if (Type.isStringFilled(fields.manage_guest_invites) || Type.isStringFilled(fields.manageGuestInvites))
		{
			result.manageGuestInvites = fields.manage_guest_invites || fields.manageGuestInvites;
		}

		if (Type.isStringFilled(fields.manage_delete) || Type.isStringFilled(fields.manageDelete))
		{
			result.manageDelete = fields.manage_delete || fields.manageDelete;
		}

		// the thread rules come in camelCase only, both in the rest and in the pull format: the legacy
		// snake_case serializer of a chat carries no thread rules at all
		if (Type.isStringFilled(fields.manageThreadCreate))
		{
			result.manageThreadCreate = fields.manageThreadCreate;
		}

		if (Type.isStringFilled(fields.manageThreadPost))
		{
			result.manageThreadPost = fields.manageThreadPost;
		}

		return result;
	}

	module.exports = {
		validate,
		preparePermissions,
	};
});

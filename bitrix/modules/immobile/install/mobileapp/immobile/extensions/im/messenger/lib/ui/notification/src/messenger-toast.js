/**
 * @module im/messenger/lib/ui/notification/messenger-toast
 */
jn.define('im/messenger/lib/ui/notification/messenger-toast', (require, exports, module) => {
	const { Type } = require('type');
	const { Theme } = require('im/lib/theme');
	const { Loc } = require('im/messenger/loc');
	const { Icon } = require('assets/icons');
	const { showSafeToast, showOfflineToast, showErrorToast, Position } = require('toast');
	const { Color } = require('tokens');
	const { mergeImmutable } = require('utils/object');

	const { getLogger } = require('im/messenger/lib/logger');

	const logger = getLogger('notifications');

	const ToastType = {
		unsubscribeFromComments: 'unsubscribeFromComments',
		subscribeToComments: 'subscribeToComments',
		deleteChat: 'deleteChat',
		deleteCollab: 'deleteCollab',
		deleteChannel: 'deleteChannel',
		chatAccessDenied: 'chatAccessDenied',
		messageNotFound: 'messageNotFound',
		selectMessageLimit: 'selectMessageLimit',
		sendFilesGalleryLimitExceeded: 'sendFilesGalleryLimitExceeded',
		autoDeleteActive: 'autoDeleteActive',
		autoDeleteNotActive: 'autoDeleteNotActive',
		messagesAutoDeleteDisabled: 'messagesAutoDeleteDisabled',
		clearMessagesHistory: 'clearMessagesHistory',
		errorConvertRoundVideo: 'errorConvertRoundVideo',
		reasoningDisabled: 'reasoningDisabled',
		copilotEngineChanged: 'copilotEngineChanged',
		forwardMessage: 'forwardMessage',
		forwardMessages: 'forwardMessages',
		sharingLinkCopied: 'sharingLinkCopied',
		sharingLinkRegenerated: 'sharingLinkRegenerated',
		sharingLinkRegenerateError: 'sharingLinkRegenerateError',
		sharingLinkInvalid: 'sharingLinkInvalid',
		sharingLinkChatNotFound: 'sharingLinkChatNotFound',
		folderUpdated: 'folderUpdated',
		folderCreated: 'folderCreated',
		folderDeleted: 'folderDeleted',
		folderSorted: 'folderSorted',
		folderSetChat: 'folderSetChat',
		folderHidden: 'folderHidden',
		folderHiddenChatsInAll: 'folderHiddenChatsInAll',
		marketAppsEmpty: 'marketAppsEmpty',
		aiTaskNotFound: 'aiTaskNotFound',
		personalPinAdded: 'personalPinAdded',
		personalPinRemoved: 'personalPinRemoved',
	};

	const ToastIconName = {
		[ToastType.subscribeToComments]: Icon.OBSERVER.getIconName(),
		[ToastType.unsubscribeFromComments]: Icon.CROSSED_EYE.getIconName(),
		[ToastType.autoDeleteActive]: Icon.TIMER.getIconName(),
		[ToastType.autoDeleteNotActive]: Icon.TIMER.getIconName(),
		[ToastType.sharingLinkCopied]: Icon.CHECK.getIconName(),
		[ToastType.sharingLinkRegenerated]: Icon.CHECK.getIconName(),
		[ToastType.sharingLinkInvalid]: Icon.LOCK.getIconName(),
		[ToastType.sharingLinkChatNotFound]: Icon.LOCK.getIconName(),
		[ToastType.folderUpdated]: Icon.CIRCLE_CHECK.getIconName(),
		[ToastType.folderCreated]: Icon.CIRCLE_CHECK.getIconName(),
		[ToastType.folderDeleted]: Icon.CIRCLE_CHECK.getIconName(),
		[ToastType.folderSorted]: Icon.CIRCLE_CHECK.getIconName(),
		[ToastType.folderSetChat]: Icon.CIRCLE_CHECK.getIconName(),
		[ToastType.folderHidden]: Icon.CIRCLE_CHECK.getIconName(),
		[ToastType.folderHiddenChatsInAll]: Icon.CIRCLE_CHECK.getIconName(),
		[ToastType.marketAppsEmpty]: Icon.APPS.getIconName(),
		[ToastType.personalPinAdded]: Icon.CHECK.getIconName(),
		[ToastType.personalPinRemoved]: Icon.CHECK.getIconName(),
	};

	const ToastPhrase = {
		get errorConvertRoundVideo()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_ERROR_CONVERT_ROUND_VIDEO');
		},
		get unsubscribeFromComments()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_UNSUBSCRIBE_COMMENTS');
		},
		get subscribeToComments()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_SUBSCRIBE_COMMENTS');
		},
		get deleteChat()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_DELETE_CHAT');
		},
		get deleteCollab()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_DELETE_PROJECT');
		},
		get deleteChannel()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_DELETE_CHANNEL');
		},
		get chatAccessDenied()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_CHAT_ACCESS_DENIED');
		},
		get messageNotFound()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_MESSAGE_NOT_FOUND');
		},
		get sendFilesGalleryLimitExceeded()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_SEND_FILES_GALLERY_LIMIT_EXCEEDED');
		},
		get selectMessageLimit()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_SELECT_MESSAGE_LIMIT');
		},
		get autoDeleteActive()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_AUTO_DELETE_ENABLED');
		},
		get autoDeleteNotActive()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_AUTO_DELETE_DISABLED');
		},
		get messagesAutoDeleteDisabled()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_MESSAGES_AUTO_DELETE_DISABLED');
		},
		get clearMessagesHistory()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_MESSAGES_CLEAR_HISTORY');
		},
		get reasoningDisabled()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_REASONING_DISABLED');
		},
		get copilotEngineChanged()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_COPILOT_MODEL_CHANGED');
		},
		get forwardMessage()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_FORWARD_MESSAGE');
		},
		get forwardMessages()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_FORWARD_MESSAGES');
		},
		get sharingLinkCopied()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_SHARING_LINK_COPIED');
		},
		get sharingLinkRegenerated()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_SHARING_LINK_REGENERATED');
		},
		get sharingLinkRegenerateError()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_SHARING_LINK_REGENERATE_ERROR');
		},
		get sharingLinkInvalid()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_SHARING_LINK_INVALID');
		},
		get sharingLinkChatNotFound()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_SHARING_LINK_CHAT_NOT_FOUND');
		},
		get folderUpdated()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_FOLDER_UPDATED');
		},
		get folderCreated()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_FOLDER_CREATED');
		},
		get folderDeleted()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_FOLDER_DELETED');
		},
		get folderSorted()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_FOLDER_SORTED');
		},
		get folderSetChat()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_FOLDER_SET_CHAT');
		},
		get folderHidden()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_FOLDER_HIDDEN');
		},
		get folderHiddenChatsInAll()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_FOLDER_HIDDEN_CHATS_IN_ALL');
		},
		get marketAppsEmpty()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_MARKET_APPS_EMPTY');
		},
		get aiTaskNotFound()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_AI_TASK_NOT_FOUND');
		},
		get personalPinAdded()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_PERSONAL_PIN_ADDED');
		},
		get personalPinRemoved()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_PERSONAL_PIN_REMOVED');
		},
	};

	const ToastButtonText = {
		get forwardMessage()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_BUTTON_GOTO');
		},
		get forwardMessages()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_BUTTON_GOTO');
		},
		get folderHiddenChatsInAll()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_BUTTON_UNDO');
		},
	};

	const ErrorToastType = {
		forwardMessage: 'forwardMessage',
		forwardMessages: 'forwardMessages',
	};

	const ErrorToastPhrase = {
		get forwardMessage()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_FORWARD_MESSAGE_ERROR');
		},
		get forwardMessages()
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_FORWARD_MESSAGES_ERROR');
		},
	};

	const DEFAULT_MESSENGER_TOAST_OFFSET = 75;

	const customToastStyles = {
		chatAccessDenied: {
			iconName: Icon.BAN.getIconName(),
		},
		messageNotFound: {
			iconName: Icon.BAN.getIconName(),
		},
		deleteChannel: {
			iconName: Icon.TRASHCAN.getIconName(),
		},
		deleteChat: {
			iconName: Icon.TRASHCAN.getIconName(),
		},
		selectMessageLimit: {
			iconName: Icon.CIRCLE_CHECK.getIconName(),
		},
		sendFilesGalleryLimitExceeded: {
			iconName: Icon.ALERT.getIconName(),
		},
		copilotEngineChanged: {
			iconName: Icon.COPILOT.getIconName(),
			offset: 30,
		},
		sharingLinkCopied: {
			position: Position.TOP,
			offset: 0,
		},
		sharingLinkRegenerated: {
			position: Position.TOP,
			offset: 0,
		},
		sharingLinkRegenerateError: {
			position: Position.TOP,
			offset: 0,
			backgroundColor: Color.accentMainAlert.toHex(),
		},
		sharingLinkInvalid: {
			position: Position.TOP,
			offset: 50,
			backgroundColor: Color.accentMainAlert.toHex(),
		},
		sharingLinkChatNotFound: {
			position: Position.TOP,
			offset: 50,
			backgroundColor: Color.accentMainAlert.toHex(),
		},
		aiTaskNotFound: {
			iconName: Icon.ALERT.getIconName(),
			backgroundColor: Color.accentMainAlert.toHex(),
		},
		folderHiddenChatsInAll: {
			// A second over the standing four: this one has to be read and its button reached.
			time: 5,
		},
	};

	/**
	 * @class MessengerToast
	 */
	class MessengerToast
	{
		/**
		 *
		 * @param {ToastType} toastType
		 * @param layoutWidget
		 * @param {ShowToastParams} params
		 */
		static show(toastType, layoutWidget = null, params = {})
		{
			if (!(toastType in ToastType))
			{
				logger.error('MessengerToast.show error: unknown toast type', toastType);

				return;
			}

			let toastParams = {
				message: ToastPhrase[toastType],
				offset: DEFAULT_MESSENGER_TOAST_OFFSET,
			};

			if (customToastStyles[toastType])
			{
				toastParams = { ...toastParams, ...customToastStyles[toastType] };
			}

			if (ToastIconName[toastType])
			{
				toastParams.iconName = ToastIconName[toastType];
			}

			if (ToastButtonText[toastType])
			{
				toastParams.buttonText = ToastButtonText[toastType];
			}

			toastParams = { ...toastParams, ...params };

			showSafeToast(
				toastParams,
				layoutWidget,
			);
		}

		/**
		 * @param {ShowToastParams} params
		 * @param layoutWidget
		 */
		static showWithParams(params, layoutWidget = null)
		{
			if (!params.message)
			{
				logger.error(`${this.constructor.name}.showWithParams error: message not found`);

				return;
			}

			const toastParams = {
				...params,
				offset: params.offset ?? 75,
				position: params.position ?? 'bottom',
			};

			if (params.svg)
			{
				toastParams.svg = {
					content: params.svg,
				};
			}

			if (params.icon && params.icon instanceof Icon)
			{
				toastParams.iconName = params.icon.getIconName();
			}

			if (params.backgroundColor)
			{
				toastParams.backgroundColor = params.backgroundColor;
			}

			if (params.backgroundOpacity !== undefined)
			{
				toastParams.backgroundOpacity = params.backgroundOpacity;
			}

			showSafeToast(
				toastParams,
				layoutWidget,
			);
		}

		/**
		 * @param {ShowToastParams} params
		 * @param layoutWidget
		 */
		static showOfflineToast(params, layoutWidget = null)
		{
			showOfflineToast(params, layoutWidget);
		}

		/**
		 *
		 * @param {ShowToastParams|ErrorToastType} paramsOrType
		 * @param layoutWidget
		 */
		static showErrorToast(paramsOrType = {}, layoutWidget = null)
		{
			let params = paramsOrType;
			if (Type.isStringFilled(paramsOrType) && paramsOrType in ErrorToastType)
			{
				params = { message: ErrorToastPhrase[paramsOrType] };
			}

			const toastParams = mergeImmutable(
				{
					message: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_TOAST_ERROR'),
					position: Position.BOTTOM,
					offset: DEFAULT_MESSENGER_TOAST_OFFSET,
				},
				params,
			);

			showErrorToast(toastParams, layoutWidget);
		}
	}

	module.exports = { MessengerToast, ToastType, ErrorToastType };
});

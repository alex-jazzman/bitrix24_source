/**
 * @module im/messenger/lib/ui/alert
 */
jn.define('im/messenger/lib/ui/alert', (require, exports, module) => {
	const { confirmDestructiveAction, confirmDefaultAction } = require('alert');
	const { Loc } = require('im/messenger/loc');

	/**
	 * @param {function} deleteCallback
	 * @param {function} cancelCallback
	 */
	function showDeleteChannelAlert({ deleteCallback, cancelCallback })
	{
		confirmDestructiveAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_CHANNEL_TITLE_MSGVER_1'),
			description: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_CHANNEL_DESCRIPTION'),
			onDestruct: deleteCallback,
			onCancel: cancelCallback,
		});
	}

	/**
	 * @param {function} deleteCallback
	 * @param {function} cancelCallback
	 */
	function showDeleteChatAlert({ deleteCallback, cancelCallback })
	{
		confirmDestructiveAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_CHAT_TITLE_MSGVER_1'),
			description: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_CHAT_DESCRIPTION'),
			onDestruct: deleteCallback,
			onCancel: cancelCallback,
		});
	}

	/**
	 * @param {function} deleteCallback
	 * @param {function} cancelCallback
	 */
	function showDeleteCollabAlert({ deleteCallback, cancelCallback })
	{
		confirmDestructiveAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_PROJECT_TITLE'),
			description: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_PROJECT_DESCRIPTION'),
			actionButtonText: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_COLLAB_CONFIRM_YES'),
			onDestruct: deleteCallback,
			onCancel: cancelCallback,
		});
	}

	/**
	 * @param {function} deleteCallback
	 * @param {function} cancelCallback
	 * @param {?boolean} forAll
	 */
	function showClearHistoryChatAlert({ deleteCallback, cancelCallback, forAll = true })
	{
		confirmDestructiveAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_CLEAR_HISTORY_CHAT_TITLE'),
			description: clearHistoryDescription(forAll),
			destructionText: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_CLEAR_HISTORY_CHAT_CONFIRM_YES'),
			onDestruct: deleteCallback,
			onCancel: cancelCallback,
		});
	}

	/**
	 * @param {function} leaveCallback
	 * @param {function} cancelCallback
	 */
	function showLeaveCollabAlert({ leaveCallback, cancelCallback })
	{
		confirmDefaultAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_LEAVE_PROJECT_TITLE'),
			description: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_LEAVE_PROJECT_DESCRIPTION'),
			actionButtonText: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_LEAVE_COLLAB_CONFIRM_YES'),
			onAction: leaveCallback,
			onCancel: cancelCallback,
		});
	}

	/**
	 * @param {function} leaveCallback
	 * @param {function} cancelCallback
	 */
	function showLeaveChannelAlert({ leaveCallback, cancelCallback })
	{
		confirmDefaultAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_LEAVE_CHANNEL_CONFIRM_TITLE'),
			actionButtonText: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_LEAVE_CHANNEL_CONFIRM_YES'),
			onAction: leaveCallback,
			onCancel: cancelCallback,
		});
	}

	/**
	 * @param {function} leaveCallback
	 * @param {function} cancelCallback
	 */
	function showLeaveChatAlert({ leaveCallback, cancelCallback })
	{
		confirmDefaultAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_LEAVE_CHAT_CONFIRM_TITLE'),
			actionButtonText: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_LEAVE_CHAT_CONFIRM_YES'),
			onAction: leaveCallback,
			onCancel: cancelCallback,
		});
	}

	/**
	 * @param {function} leaveCallback
	 * @param {function} cancelCallback
	 */
	function showLeaveVibecodeAppAlert({ leaveCallback, cancelCallback })
	{
		confirmDefaultAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_LEAVE_VIBECODE_APP_CONFIRM_TITLE'),
			actionButtonText: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_LEAVE_CHAT_CONFIRM_YES'),
			onAction: leaveCallback,
			onCancel: cancelCallback,
		});
	}

	/**
	 * @param {function} removeCallback
	 * @param {function} cancelCallback
	 */
	function showRemoveParticipantCollabAlert({ removeCallback, cancelCallback })
	{
		confirmDefaultAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_REMOVE_PROJECT_TITLE'),
			description: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_REMOVE_PROJECT_DESCRIPTION'),
			actionButtonText: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_REMOVE_COLLAB_CONFIRM_YES'),
			onAction: removeCallback,
			onCancel: cancelCallback,
		});
	}

	/**
	 * @param {function} addCallback
	 * @param {function} cancelCallback
	 */
	function showAddParticipantsToProjectAlert({ addCallback, cancelCallback })
	{
		confirmDefaultAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_ADD_PARTICIPANTS_PROJECT_TITLE'),
			description: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_ADD_PARTICIPANTS_PROJECT_DESCRIPTION'),
			actionButtonText: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_ADD_PARTICIPANTS_PROJECT_CONFIRM_YES'),
			onAction: addCallback,
			onCancel: cancelCallback,
		});
	}

	/**
	 * @param {function} deleteCallback
	 * @param {function} cancelCallback
	 */
	function showDeleteChannelPostAlert({ deleteCallback, cancelCallback })
	{
		confirmDestructiveAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_CHANNEL_POST_TITLE'),
			description: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_CHANNEL_POST_DESCRIPTION'),
			onDestruct: deleteCallback,
			onCancel: cancelCallback,
		});
	}

	/**
	 * @param {function} deleteCallback
	 * @param {function} [cancelCallback]
	 */
	function showDeleteGalleryAlert({ deleteCallback, cancelCallback })
	{
		confirmDestructiveAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_GALLERY_TITLE'),
			description: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_GALLERY_DESCRIPTION'),
			destructionText: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_GALLERY_CONFIRM_YES'),
			onDestruct: deleteCallback,
			onCancel: cancelCallback,
		});
	}

	/**
	 * @param {function} deleteCallback
	 * @param {function} [cancelCallback]
	 */
	function showDeleteFileAlert({ deleteCallback, cancelCallback })
	{
		confirmDestructiveAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_FILE_TITLE'),
			description: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_FILE_DESCRIPTION'),
			destructionText: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_FILE_CONFIRM_YES'),
			onDestruct: deleteCallback,
			onCancel: cancelCallback,
		});
	}

	/**
	 * @param {function} deleteCallback
	 * @param {function} cancelCallback
	 */
	function showDeleteChannelPostsAlert({ deleteCallback, cancelCallback })
	{
		confirmDestructiveAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_CHANNEL_POSTS_TITLE'),
			description: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_CHANNEL_POST_DESCRIPTION'),
			onDestruct: deleteCallback,
			onCancel: cancelCallback,
		});
	}

	/**
	 * @param {function} deleteCallback
	 * @param {function} cancelCallback
	 */
	function showDeleteMessagesAlert({ deleteCallback, cancelCallback })
	{
		confirmDestructiveAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_DELETE_MESSAGES_TITLE'),
			onDestruct: deleteCallback,
			onCancel: cancelCallback,
		});
	}

	/**
	 * @param {object} params
	 * @param {boolean} params.forGuests
	 * @param {function} params.onConfirm
	 * @param {function} [params.onCancel]
	 */
	function showRegenerateSharingLinkAlert({ forGuests, onConfirm, onCancel })
	{
		const descriptionKey = forGuests
			? 'IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_REGENERATE_SHARING_LINK_DESCRIPTION_GUEST'
			: 'IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_REGENERATE_SHARING_LINK_DESCRIPTION_EMPLOYEE';

		confirmDestructiveAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_REGENERATE_SHARING_LINK_TITLE'),
			description: Loc.getMessage(descriptionKey),
			destructionText: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_REGENERATE_SHARING_LINK_CONFIRM_YES'),
			onDestruct: onConfirm,
			onCancel,
		});
	}

	function clearHistoryDescription(forAll)
	{
		return forAll
			? Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_CLEAR_HISTORY_CHAT_FOR_ALL_DESCRIPTION')
			: Loc.getMessage('IMMOBILE_MESSENGER_UI_NOTIFY_ALERT_CLEAR_HISTORY_CHAT_FOR_ME_DESCRIPTION');
	}

	module.exports = {
		showDeleteChatAlert,
		showDeleteChannelAlert,
		showDeleteGalleryAlert,
		showDeleteFileAlert,
		showDeleteChannelPostAlert,
		showDeleteChannelPostsAlert,
		showDeleteMessagesAlert,
		showRemoveParticipantCollabAlert,
		showAddParticipantsToProjectAlert,
		showDeleteCollabAlert,
		showLeaveCollabAlert,
		showLeaveChatAlert,
		showLeaveChannelAlert,
		showLeaveVibecodeAppAlert,
		showClearHistoryChatAlert,
		showRegenerateSharingLinkAlert,
	};
});

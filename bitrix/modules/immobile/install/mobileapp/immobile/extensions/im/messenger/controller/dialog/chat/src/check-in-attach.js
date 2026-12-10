/**
 * @module im/messenger/controller/dialog/chat/check-in-attach
 */
jn.define('im/messenger/controller/dialog/chat/check-in-attach', (require, exports, module) => {
	const { requireLazy } = require('require-lazy');
	const { PerfPoint } = require('debug/prism');

	const { DialogType } = require('im/messenger/const/dialog-type');
	const { ChatTitle } = require('im/messenger/lib/element/chat-title');
	const { getLogger } = require('im/messenger/lib/logger');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');

	const logger = getLogger('dialog--check-in-attach');

	/** SRC-01: the path the drawer was opened by, the analytics funnel is built on it. */
	const CHECK_IN_ATTACH_SOURCE = 'chat_attach';

	/**
	 * Chats a check-in may be sent from: private conversations, group chats - the ones visible in search
	 * among them - and channels (BRIEF, P-4). Collabs, open lines and copilot chats are absent from the
	 * list, and that absence is what keeps the item out of them (BRIEF, P-5); so are comment chats and
	 * threads (Q-2) and both places of the portal that hold the whole company - the general chat and the
	 * general channel - where an attendance mark of one person would reach everyone. The general channel
	 * is named here next to the general chat on purpose: an ordinary channel lets only its managers write
	 * and loses the item to the permission check, but the general one is open to every member by default
	 * (`GeneralChannel::getDefaultManageMessages()`), so the permission check would let it through.
	 * A chat with a bot is not kept out this way either - it shares the type of a private conversation -
	 * so it is refused by a verdict of its own below.
	 * @type {Set<string>}
	 */
	const checkInSupportedDialogTypes = new Set([
		DialogType.user,
		DialogType.private,
		DialogType.chat,
		DialogType.open,
		DialogType.channel,
		DialogType.openChannel,
	]);

	/**
	 * The extranet flag decides, not the user type alone: a collaber is typed `collaber` while being
	 * external. The server refuses the same people by dropping isCheckInAvailable, so this check only
	 * spares the menu an item the server has already closed.
	 * @param {UserHelper} currentUser
	 * @return {boolean}
	 */
	const isExternalUser = (currentUser) => {
		return currentUser.isGuest || currentUser.isCollaber || currentUser.hasExtranetFlag;
	};

	/**
	 * @param {object} options
	 * @param {boolean} options.isCheckInAvailable server verdict on the check-in gates (FLAG-01)
	 * @param {?string} options.dialogType
	 * @param {?UserHelper} options.currentUser
	 * @param {boolean} options.canWriteToChat whether the chat gives the person a text field to write in
	 * @param {boolean} options.isChatWithPeople whether the other side of the chat is people and not a bot
	 * @return {boolean}
	 */
	const isCheckInAttachItemVisible = ({
		isCheckInAvailable,
		dialogType,
		currentUser,
		canWriteToChat,
		isChatWithPeople,
	}) => {
		// An unknown user counts as external: the item must not be offered to one the server would refuse.
		if (isCheckInAvailable !== true || !currentUser || isExternalUser(currentUser))
		{
			return false;
		}

		// A check-in is sent as a message, and the paperclip stands in the text field: a channel a
		// subscriber may only read takes the field away and the paperclip with it. Without this the hint
		// that follows the item would spend its single show pointing at nothing (BRIEF, R-11).
		if (canWriteToChat !== true)
		{
			return false;
		}

		// A mark of being on the spot is sent to people: in a chat with a bot there is nobody to read it,
		// and the hint that follows the item would spend its single show on the same nobody. The verdict is
		// asked for, so an unanswered question is a refusal - as with the gates above.
		if (isChatWithPeople !== true)
		{
			return false;
		}

		return checkInSupportedDialogTypes.has(dialogType);
	};

	/**
	 * The check-in module is optional on a portal, so its entry is taken lazily: without the module the
	 * attach menu keeps working and the tap is answered by a log alone.
	 * @param {DialogId} dialogId
	 * @return {Promise<void>}
	 */
	const openCheckInDrawer = async (dialogId) => {
		// R-12 counts the choice of the item, so it is reported before anything that may fail: a portal
		// without the module and a drawer that refuses to open are attempts, not absences of a choice
		AnalyticsService.getInstance().sendOpenCreateCheckIn(dialogId);

		const point = new PerfPoint('IM Check-in Attach Open', `dialog ${dialogId}`).start();

		try
		{
			point.startPoint('Load Entry');
			const { Entry } = await requireLazy('stafftrack:entry') ?? {};
			point.endPoint('Load Entry', { available: Boolean(Entry) });

			if (!Entry)
			{
				logger.warn('openCheckInDrawer: check-in entry is not available');

				return;
			}

			// the drawer answers only after the check-in generation is resolved on the server
			point.startPoint('Open Drawer');
			await Entry.openCheckIn({
				dialogId,
				dialogName: ChatTitle.createFromDialogId(dialogId).getTitle(),
				source: CHECK_IN_ATTACH_SOURCE,
				// SRC-01: a parameter of its own, not derived from the source, and ERR-3 is keyed off it.
				chatExpected: true,
			});
			point.endPoint('Open Drawer');
		}
		catch (error)
		{
			logger.error('openCheckInDrawer error', error);
		}
		finally
		{
			point.end();
		}
	};

	module.exports = {
		CHECK_IN_ATTACH_SOURCE,
		isCheckInAttachItemVisible,
		openCheckInDrawer,
	};
});

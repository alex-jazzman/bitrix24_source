/**
 * @module call/callList/syncCallChoice
 */
jn.define('call/callList/syncCallChoice', (require, exports, module) => {
	const { syncEntryLoader, SYNC_AVAILABILITY_CHANGED_EVENT } = require('syncconnector-loader');
	const { getSyncOnlyStart, requestSyncOnly, requestSyncOnlyOnEvent } = require('call/sync-only');

	const IS_ANDROID_PLATFORM = Application.getPlatform() === 'android';

	/**
	 * Whether a call offers the call of Sync beside the previous call. The answer of the loader is read at the
	 * moment of the call, so the caller asks once per tap.
	 *
	 * A call to a chat never offers Sync.
	 *
	 * @param {{ userId?: number|string, chatId?: number|string }} target the person of a one-to-one call or the chat
	 * @return {boolean}
	 */
	function isSyncCallOffered(target)
	{
		const userId = Number(target?.userId) || 0;
		if (userId <= 0)
		{
			return false;
		}

		return syncEntryLoader.isCallAvailable();
	}

	/**
	 * Whether Sync takes the place of the previous call to the target: the mode "outgoing calls through Sync only" is
	 * on, and Sync can call this person or this chat (call/sync-only). Read at the moment of the call, like
	 * isSyncCallOffered. The previous call of such a target turns into the call of Sync in the call controller,
	 * which also keeps joining a call already going on there.
	 *
	 * @param {{ userId?: number|string, chatId?: number|string, userCounter?: number|string }} target
	 * @return {boolean}
	 */
	function isSyncOnlyCall(target)
	{
		return getSyncOnlyStart(target) !== null;
	}

	/**
	 * @param {{ userId?: number|string, chatId?: number|string }} target
	 */
	function startSyncCall(target)
	{
		const userId = Number(target?.userId) || 0;
		if (userId > 0)
		{
			syncEntryLoader.startCall(userId);
		}
	}

	/**
	 * Native menu of a call. Its buttons are built for the platform, and a pressed position is read from that very
	 * list: iOS - the previous call, Sync, the chat, cancel; Android - the previous call, the chat, cancel, Sync.
	 * A tap outside the menu reads as cancel.
	 *
	 * @param {Object} options
	 * @param {function(): void} options.onPreviousCall
	 * @param {?function(): void} [options.onSyncCall] the menu offers Sync only with it
	 * @param {?{ title: string, onSelect: function(): void }} [options.openChat]
	 * @param {?function(): void} [options.onCancel]
	 */
	function showCallChoiceMenu({ onPreviousCall, onSyncCall = null, openChat = null, onCancel = null })
	{
		const previousCall = {
			title: BX.message('MOBILEAPP_CALL_LIST_CALL_CHOICE_VIDEO_CALL'),
			onSelect: onPreviousCall,
		};
		const syncCall = onSyncCall
			? { title: BX.message('MOBILEAPP_CALL_LIST_CALL_CHOICE_SYNC_CALL'), onSelect: onSyncCall }
			: null;
		const cancel = { title: BX.message('MOBILEAPP_CALL_LIST_CALL_CHOICE_CANCEL'), onSelect: onCancel };

		const actions = (
			IS_ANDROID_PLATFORM
				? [previousCall, openChat, cancel, syncCall]
				: [previousCall, syncCall, openChat, cancel]
		).filter(Boolean);

		navigator.notification.confirm(
			'',
			(button) => {
				const action = actions[Number(button) - 1] ?? cancel;

				action.onSelect?.();
			},
			BX.message('MOBILEAPP_CALL_LIST_CALL_CHOICE_TITLE'),
			actions.map(({ title }) => title),
		);
	}

	/**
	 * Choice or a straight call: while Sync is offered, the menu lets the user choose between the previous call
	 * and the call of Sync; otherwise the previous call starts at once. In the mode "outgoing calls through Sync only"
	 * there is nothing to choose: the call starts at once, and the call controller makes it the call of Sync.
	 *
	 * @param {Object} options
	 * @param {number|string} [options.userId] the person of a one-to-one call
	 * @param {number|string} [options.chatId] the chat of a call to a chat
	 * @param {number|string} [options.userCounter] the people of that chat
	 * @param {function(): void} options.onPreviousCall
	 * @param {?function(function(): void): void} [options.onSyncCall] gets the start of the call of Sync, to run it
	 * in its own order; without it the call starts at once
	 * @param {?function(): void} [options.onCancel]
	 * @return {boolean} whether the choice was shown
	 */
	function callWithSyncChoice({
		userId = 0,
		chatId = 0,
		userCounter = 0,
		onPreviousCall,
		onSyncCall = null,
		onCancel = null,
	})
	{
		const target = { userId, chatId, userCounter };
		if (!isSyncCallOffered(target) || isSyncOnlyCall(target))
		{
			onPreviousCall();

			return false;
		}

		const start = () => startSyncCall(target);

		showCallChoiceMenu({
			onPreviousCall,
			onSyncCall: () => (onSyncCall ? onSyncCall(start) : start()),
			onCancel,
		});

		return true;
	}

	/**
	 * The first attempt to load the entry of Sync in this JS context; later calls do not load it again. The loaded
	 * entry also answers the mode "outgoing calls through Sync only" (call/sync-only).
	 */
	function requestSyncEntry()
	{
		void requestSyncOnly();
	}

	/**
	 * A new attempt to load the entry of Sync: the handler of the change of its availability.
	 */
	function requestSyncEntryOnEvent()
	{
		void requestSyncOnlyOnEvent();
	}

	module.exports = {
		isSyncCallOffered,
		isSyncOnlyCall,
		startSyncCall,
		showCallChoiceMenu,
		callWithSyncChoice,
		requestSyncEntry,
		requestSyncEntryOnEvent,
		SYNC_AVAILABILITY_CHANGED_EVENT,
	};
});

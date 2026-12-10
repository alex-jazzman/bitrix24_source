/**
 * @module call/sync-only
 */
jn.define('call/sync-only', (require, exports, module) => {
	const { syncEntryLoader, SYNC_AVAILABILITY_CHANGED_EVENT } = require('syncconnector-loader');

	const VIDEOCONF = 'videoconf';

	/** The start card of a call of Sync in its chat (syncconnector), as the messenger hands its params over. */
	const START_CARD = Object.freeze({ component: 'CallMessage', provider: 'Sync', type: 'START' });
	const ROOM_URL_PATTERN = /^https?:\/\/[^\s"<>]+$/i;
	/** Sync tells the portal of the start, and the portal posts the start card, seconds after the call is up. */
	const ROOM_LINK_ATTEMPTS = 8;
	const ROOM_LINK_DELAY_MS = 1500;
	const ROOM_LINK_PAGE = 20;
	/** How long the start of a call of Sync that shares its room link waits for the newest message of its chat. */
	const ROOM_LINK_CURSOR_TIMEOUT_MS = 2000;

	/** The entry of Sync this JS context loaded, kept for the synchronous answers below. */
	let loadedEntry = null;

	const remember = (entry) => {
		if (entry !== null && typeof entry === 'object')
		{
			loadedEntry = entry;
		}
	};

	const run = (start) => {
		void new Promise((resolve) => {
			resolve(start());
		}).catch(() => {});
	};

	/**
	 * Whether the outgoing calls of the app go through Sync only at this moment: the portal turned them over to Sync
	 * for the current user and the SDK of the launch is connected. The answer of the entry of Sync this JS context
	 * loaded; no entry, or an entry of an older version, answers "no".
	 *
	 * @return {boolean}
	 */
	function isSyncOnly()
	{
		try
		{
			return typeof loadedEntry?.isSyncOnly === 'function' && loadedEntry.isSyncOnly() === true;
		}
		catch
		{
			return false;
		}
	}

	/**
	 * @return {boolean}
	 */
	function isChatCallAvailable()
	{
		try
		{
			return typeof loadedEntry?.isChatCallAvailable === 'function' && loadedEntry.isChatCallAvailable() === true;
		}
		catch
		{
			return false;
		}
	}

	/**
	 * The call of Sync that takes the place of a new previous call to the target, or null when the previous call stays.
	 * A person is called through Sync whenever Sync is the only way; a chat - when the number of its people is known,
	 * the caller alone included (the room of Sync waits for the invited), and the app is able to call a chat.
	 * A conference keeps the previous call. Calls of a person and a chat take the camera of the previous call (`video`).
	 *
	 * @param {{
	 *     userId?: number|string,
	 *     chatId?: number|string,
	 *     userCounter?: number|string,
	 *     chatType?: string,
	 *     video?: boolean,
	 * }} target
	 * @return {?function(): void}
	 */
	function getSyncOnlyStart(target)
	{
		if (target?.chatType === VIDEOCONF || !isSyncOnly())
		{
			return null;
		}

		const entry = loadedEntry;
		const userId = Number(target?.userId) || 0;
		if (userId > 0)
		{
			const video = target?.video === true;

			return () => run(() => entry.startCall({ userId, video }));
		}

		const chatId = Number(target?.chatId) || 0;
		if (chatId > 0 && Number(target?.userCounter) >= 1 && isChatCallAvailable())
		{
			const video = target?.video === true;

			return () => run(() => entry.startChatCall({ chatId, video }));
		}

		return null;
	}

	const messagesOf = (chatId, filter, order, limit) => new Promise((resolve) => {
		resolve(BX.ajax.runAction('im.v2.Chat.Message.tail', { data: { chatId, filter, order, limit } }));
	}).then((response) => response?.data?.messages ?? []);

	const isStartCard = (message) => {
		const card = message?.params?.COMPONENT_PARAMS;

		return message?.params?.COMPONENT_ID === START_CARD.component
			&& card?.provider === START_CARD.provider
			&& card?.messageType === START_CARD.type
		;
	};

	const roomUrlOf = (startCard) => {
		const roomUrl = startCard.params.COMPONENT_PARAMS.roomUrl;

		return typeof roomUrl === 'string' && ROOM_URL_PATTERN.test(roomUrl) ? roomUrl : null;
	};

	/**
	 * The room link of the first start card of Sync after the message, or null; the start card ends the wait even
	 * without a link of its own, as the card of the call is not posted twice.
	 */
	const waitForRoomUrl = (chatId, afterId, attemptsLeft, delayMs) => {
		if (attemptsLeft <= 0)
		{
			return Promise.resolve(null);
		}

		return new Promise((resolve) => {
			setTimeout(resolve, delayMs);
		})
			.then(() => messagesOf(chatId, { lastId: afterId }, { id: 'ASC' }, ROOM_LINK_PAGE))
			.then((messages) => messages.find((message) => isStartCard(message)) ?? null, () => null)
			.then((startCard) => (
				startCard ? roomUrlOf(startCard) : waitForRoomUrl(chatId, afterId, attemptsLeft - 1, delayMs)
			))
		;
	};

	const copyRoomLink = (chatId, afterId, attempts, delayMs) => async () => {
		const roomUrl = await waitForRoomUrl(chatId, afterId, attempts, delayMs);
		if (!roomUrl)
		{
			return false;
		}

		try
		{
			await Application.copyToClipboard(roomUrl);

			return true;
		}
		catch
		{
			return false;
		}
	};

	/**
	 * Prepares the room link of a call of Sync about to start in the chat by its only member: a solo start or the start
	 * of the sync screen, which share their call by a link in the clipboard. Resolves once the newest message of the
	 * chat is known, which the call must wait for: the start card of Sync after it is the card of this call - nobody
	 * else is in the chat to start one. Resolves with the function that puts the room link of that card into the
	 * clipboard once the card is there and answers whether it did; with null when there is no chat or its newest
	 * message is not known in time, and the call starts without a link. No toast: the screen of Sync covers the app.
	 *
	 * @param {number} chatId
	 * @param {{ attempts?: number, delayMs?: number, cursorTimeoutMs?: number }} [options]
	 * @return {Promise<?function(): Promise<boolean>>}
	 */
	function watchSyncRoomLink(chatId, {
		attempts = ROOM_LINK_ATTEMPTS,
		delayMs = ROOM_LINK_DELAY_MS,
		cursorTimeoutMs = ROOM_LINK_CURSOR_TIMEOUT_MS,
	} = {})
	{
		const id = Number(chatId) || 0;
		if (id <= 0)
		{
			return Promise.resolve(null);
		}

		let timer = null;
		const late = new Promise((resolve) => {
			timer = setTimeout(() => resolve(null), cursorTimeoutMs);
		});
		const newestId = messagesOf(id, {}, { id: 'DESC' }, 1).then(
			(messages) => Number(messages[0]?.id) || 0,
			() => null,
		);

		return Promise.race([newestId, late]).then((afterId) => {
			clearTimeout(timer);

			return afterId === null ? null : copyRoomLink(id, afterId, attempts, delayMs);
		});
	}

	/**
	 * The first attempt to load the entry of Sync in this JS context; later calls do not load it again.
	 *
	 * @return {Promise<void>}
	 */
	function requestSyncOnly()
	{
		return syncEntryLoader.request().then(remember);
	}

	/**
	 * A new attempt to load the entry of Sync: the handler of the change of its availability.
	 *
	 * @return {Promise<void>}
	 */
	function requestSyncOnlyOnEvent()
	{
		return syncEntryLoader.requestOnEvent().then(remember);
	}

	module.exports = {
		isSyncOnly,
		getSyncOnlyStart,
		watchSyncRoomLink,
		requestSyncOnly,
		requestSyncOnlyOnEvent,
		SYNC_AVAILABILITY_CHANGED_EVENT,
	};
});

/**
 * @module im/messenger/lib/integration/syncconnector/active-calls
 */
jn.define('im/messenger/lib/integration/syncconnector/active-calls', (require, exports, module) => {
	const { Type } = require('type');
	const { syncEntryLoader, SYNC_AVAILABILITY_CHANGED_EVENT } = require('syncconnector-loader');
	const { CallJoinStatus } = require('im/messenger/const/call-join-status');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLogger } = require('im/messenger/lib/logger');

	const SYNC_CALL_PROVIDER = 'Sync';

	const KIND_CHAT = 'chat';
	const KIND_DIRECT = 'direct';

	/**
	 * The record that stands in a dialog first wins: this is the order of the participation.
	 * @type {Array<string>}
	 */
	const PARTICIPATION_ORDER = ['here', 'joined', 'left', 'invited'];
	const KNOWN_PARTICIPATION = new Set(['joined', 'left', 'invited']);

	/**
	 * @param {object} record
	 * @return {number}
	 */
	const getParticipationRank = (record) => {
		const key = record.here === true ? 'here' : record.participation;

		return PARTICIPATION_ORDER.indexOf(key);
	};

	/**
	 * @param {object} record
	 * @return {RecentCallStatus}
	 */
	const getCallStatus = (record) => {
		if (record.here === true)
		{
			return CallJoinStatus.local;
		}

		return record.participation === 'joined' ? CallJoinStatus.otherDevice : CallJoinStatus.none;
	};

	/**
	 * The bridge is not trusted: a record without a call id, of an unknown participation or without a dialog
	 * to show is dropped, the rest stays.
	 * @param {*} record
	 * @return {boolean}
	 */
	const isValidRecord = (record) => {
		if (!Type.isObject(record) || !Type.isStringFilled(record.callId))
		{
			return false;
		}

		if (!KNOWN_PARTICIPATION.has(record.participation))
		{
			return false;
		}

		if (record.kind === KIND_CHAT)
		{
			return Type.isStringFilled(String(record.chatId ?? ''));
		}

		return record.kind === KIND_DIRECT && Type.isStringFilled(String(record.peerId ?? ''));
	};

	/**
	 * @desc The rows of the calls of Sync for the list of recent chats. It stands beside CallManager and has the
	 * same device (list, subscription to changes), but the set is its own: these calls do not go through the
	 * global events of the old calls. The module of Sync may become available after the start (the record of
	 * availability is erased on every launch and written again after the answer of the portal), so the source
	 * watches the availability event as long as it has a subscriber.
	 * @class SyncActiveCalls
	 */
	class SyncActiveCalls
	{
		/** @type {Array<function(Array<CallItemData>): void>} */
		#handlers = [];
		#entry = null;
		/** @type {Array<object>} */
		#records = [];
		/** @type {?function(): void} */
		#unsubscribeNative = null;
		#isAttached = false;
		#lastSnapshot = '[]';
		#logger = getLogger('sync-active-calls');

		/**
		 * @return {SyncActiveCalls}
		 */
		static getInstance()
		{
			if (!this.instance)
			{
				this.instance = new this();
			}

			return this.instance;
		}

		/**
		 * @desc The list is built anew on every read, so a consumer does not hold the state of the source.
		 * @return {Array<CallItemData>}
		 */
		getActiveCallList()
		{
			return this.#buildList();
		}

		/**
		 * @desc A permanent subscription: the current list is not replayed, read it with getActiveCallList().
		 * @param {function(Array<CallItemData>): void} handler
		 * @return {void}
		 */
		subscribeCallListChange(handler)
		{
			if (this.#handlers.includes(handler))
			{
				return;
			}

			this.#handlers.push(handler);
			if (this.#handlers.length === 1)
			{
				this.#attach();
			}
		}

		/**
		 * @param {function(Array<CallItemData>): void} handler
		 * @return {void}
		 */
		unsubscribeCallListChange(handler)
		{
			this.#handlers = this.#handlers.filter((item) => item !== handler);
			if (this.#handlers.length === 0)
			{
				this.#detach();
			}
		}

		/**
		 * @desc Opens the call of a row: the native card (or the screen of the call this phone is in).
		 * Never rejects, the entry shows its own messages.
		 * @param {RecentCallData} call
		 * @return {Promise<?{outcome: string, reason?: string}>}
		 */
		async open(call)
		{
			try
			{
				const entry = this.#entry ?? await syncEntryLoader.request();
				if (!entry || typeof entry.openActiveCall !== 'function')
				{
					this.#logger.warn('open: no entry');

					return null;
				}

				return await entry.openActiveCall({ callId: call.id });
			}
			catch
			{
				this.#logger.warn('open: failed');

				return null;
			}
		}

		/**
		 * @desc Loads the entry of Sync. The subscription does not: a cold start would import the module of Sync
		 * for everybody ahead of the list. The recent asks after its first page; before that only the availability
		 * event loads the entry. Does nothing while nobody is subscribed.
		 * @return {void}
		 */
		requestEntry()
		{
			if (!this.#isAttached || this.#entry)
			{
				return;
			}

			this.#loadEntry(() => syncEntryLoader.request());
		}

		#attach()
		{
			this.#isAttached = true;
			// always, not only when the availability is true now: it becomes true after the start
			BX.addCustomEvent(SYNC_AVAILABILITY_CHANGED_EVENT, this.#onAvailabilityChanged);

			// a list subscribes again after the last one left: the entry is loaded, so the rows come back now
			if (this.#entry)
			{
				this.#evaluate();
			}
		}

		#detach()
		{
			this.#isAttached = false;
			BX.removeCustomEvent(SYNC_AVAILABILITY_CHANGED_EVENT, this.#onAvailabilityChanged);
			this.#stopNative();
			this.#records = [];
			this.#lastSnapshot = '[]';
		}

		#onAvailabilityChanged = () => {
			if (!this.#isAttached)
			{
				return;
			}

			if (this.#entry)
			{
				this.#evaluate();

				return;
			}

			// request() gives nothing after the first attempt, the retry goes by the event only; the loader gives
			// one new attempt per dispatch, even while the first request() is still running
			this.#loadEntry(() => syncEntryLoader.requestOnEvent());
		};

		/**
		 * @param {function(): Promise} request
		 */
		#loadEntry(request)
		{
			void Promise.resolve(request())
				.then((entry) => {
					if (entry && this.#isAttached)
					{
						this.#entry = entry;
						this.#evaluate();
					}
				})
				.catch(() => {
					this.#logger.warn('loadEntry: failed');
				})
			;
		}

		/**
		 * @desc Counts the support anew: on the creation and on every availability event.
		 */
		#evaluate()
		{
			const isSupported = this.#isSupported();
			if (isSupported && !this.#unsubscribeNative)
			{
				this.#startNative();
			}
			else if (!isSupported && this.#unsubscribeNative)
			{
				this.#stopNative();
				this.#records = [];
				this.#logger.info('evaluate: not supported any more');
			}

			if (isSupported)
			{
				this.#records = this.#readRecords(this.#readNative());
			}

			this.#notifyIfChanged();
		}

		/**
		 * @return {boolean}
		 */
		#isSupported()
		{
			try
			{
				return Boolean(this.#entry)
					&& typeof this.#entry.onActiveCallsChange === 'function'
					&& this.#entry.isActiveCallListAvailable() === true;
			}
			catch
			{
				return false;
			}
		}

		#startNative()
		{
			try
			{
				const unsubscribe = this.#entry.onActiveCallsChange(this.#onNativeChange);
				this.#unsubscribeNative = Type.isFunction(unsubscribe) ? unsubscribe : () => {};
			}
			catch
			{
				this.#logger.warn('startNative: failed');
			}
		}

		#stopNative()
		{
			const unsubscribe = this.#unsubscribeNative;
			this.#unsubscribeNative = null;
			if (unsubscribe)
			{
				try
				{
					unsubscribe();
				}
				catch
				{
					this.#logger.warn('stopNative: failed');
				}
			}
		}

		/**
		 * @return {Array}
		 */
		#readNative()
		{
			try
			{
				return this.#entry.activeCalls();
			}
			catch
			{
				return [];
			}
		}

		/**
		 * @param {Array<object>} calls
		 */
		#onNativeChange = (calls) => {
			if (!this.#isAttached || !this.#unsubscribeNative)
			{
				return;
			}

			this.#records = this.#readRecords(Array.isArray(calls) ? calls : this.#readNative());
			this.#notifyIfChanged();
		};

		/**
		 * @param {*} calls
		 * @return {Array<object>}
		 */
		#readRecords(calls)
		{
			if (!Array.isArray(calls))
			{
				return [];
			}

			const records = calls.filter((record) => isValidRecord(record));
			this.#logger.info('records', calls.length, records.length);

			return records;
		}

		#notifyIfChanged()
		{
			const list = this.#buildList();
			const snapshot = JSON.stringify(list);
			if (snapshot === this.#lastSnapshot)
			{
				return;
			}

			this.#lastSnapshot = snapshot;
			this.#logger.info('rows', list.length);
			// a handler leaving during the pass replaces the array, so the pass goes on over the old one
			for (const handler of this.#handlers)
			{
				try
				{
					handler(list);
				}
				catch
				{
					this.#logger.error('handler failed');
				}
			}
		}

		/**
		 * @return {Array<CallItemData>}
		 */
		#buildList()
		{
			/** @type {Map<string, {rank: number, item: CallItemData}>} one row per dialog */
			const rowsByItemId = new Map();
			for (const record of this.#records)
			{
				const item = this.#buildItem(record);
				const rank = getParticipationRank(record);
				const known = rowsByItemId.get(item.id);
				if (!known || rank < known.rank)
				{
					rowsByItemId.set(item.id, { rank, item });
				}
			}

			return [...rowsByItemId.values()].map(({ item }) => item);
		}

		/**
		 * @param {object} record
		 * @return {{dialogId: string, dialog: ?object}}
		 */
		#findDialog(record)
		{
			const store = serviceLocator.get('core').getStore();
			if (record.kind === KIND_CHAT)
			{
				const dialog = store.getters['dialoguesModel/getByChatId'](Number(record.chatId));

				return { dialogId: String(dialog?.dialogId ?? `chat${record.chatId}`), dialog };
			}

			const dialogId = String(record.peerId);

			return { dialogId, dialog: store.getters['dialoguesModel/getById'](dialogId) };
		}

		/**
		 * @param {object} record
		 * @return {CallItemData}
		 */
		#buildItem(record)
		{
			const { dialogId, dialog } = this.#findDialog(record);

			return {
				type: 'call',
				id: `call${dialogId}`,
				call: {
					id: record.callId,
					uuid: null,
					provider: SYNC_CALL_PROVIDER,
					associatedEntity: {
						id: dialogId,
						name: dialog?.name || String(record.title ?? ''),
						avatar: dialog?.avatar || String(record.avatarRef ?? ''),
						// the old call of a chat puts 'chat' for a dialog of two as well
						type: 'chat',
					},
				},
				callStatus: getCallStatus(record),
			};
		}
	}

	module.exports = {
		SyncActiveCalls,
		SYNC_CALL_PROVIDER,
	};
});

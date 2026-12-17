/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
(function (exports, main_core, ui_vue3, ui_vue3_pinia, call_lib_embeddedChatHost, call_plugin_loc, call_component_view_syncCallsPage, main_date, call_adapter_imConst, call_adapter_logger, ui_a11y, ui_notification, im_public, pull_client) {
	'use strict';

	function observeFeed(feed, onRecord) {
		return {
			subscribe: handlers => feed.subscribe({
				onRowAdded: row => {
					handlers.onRowAdded(row);
					onRecord(row);
				},
				onRowUpdated: row => {
					handlers.onRowUpdated(row);
					onRecord(row);
				},
				onCounterUpdate: handlers.onCounterUpdate,
				onRowsDeleted: handlers.onRowsDeleted
			})
		};
	}

	function isRowOfCall(row, key) {
		if (key.uuid !== null && row.callUuid !== null) {
			return row.callUuid === key.uuid;
		}
		return key.id !== null && row.kind !== call_component_view_syncCallsPage.CallKind.Telephony && row.sourceCallId === key.id;
	}
	function findRowOfCall(rows, key) {
		return rows.find(row => isRowOfCall(row, key)) ?? null;
	}
	function selectionOf(store) {
		return {
			rowId: store.selectedRowId,
			dialogId: store.selectedDialogId
		};
	}
	function isSameSelection(left, right) {
		return left.rowId === right.rowId && left.dialogId === right.dialogId;
	}
	function isListRefused(store) {
		return store.hasError || store.hasReloadError;
	}
	function hasStoreSettled(store) {
		return !store.isLoading && !store.isReloading && !store.isRefreshingFromFeed && !store.needsRefreshAfterNextPage && store.feedQueue.length === 0;
	}
	class PageChatHostAdapter {
		#pinia;
		#isPageCovered;
		#watches = new Set();
		#stopObserving = null;
		#isTakenDown = false;
		constructor(pinia, options) {
			this.#pinia = pinia;
			this.#isPageCovered = options.isPageCovered;
		}
		getEmbeddedDialogId() {
			return this.#isTakenDown ? null : this.#pageStore().selectedDialogId;
		}
		isEmbeddedChatVisible() {
			return !this.#isTakenDown && !this.#isPageCovered();
		}
		showCall(key) {
			if (this.#isTakenDown) {
				return false;
			}
			const row = findRowOfCall(this.#historyStore().rows, key);
			if (row === null || !main_core.Type.isStringFilled(row.dialogId)) {
				return false;
			}
			this.#selectRowOfCall(row);
			return true;
		}
		watchCall(key, onOutcome) {
			if (this.#isTakenDown) {
				onOutcome('refused');
				return () => {};
			}
			const watch = {
				key,
				onOutcome,
				knownSelection: selectionOf(this.#pageStore()),
				hasRecord: false
			};
			this.#watches.add(watch);
			this.#settle(watch);
			if (this.#watches.has(watch)) {
				this.#observe();
			}
			return () => {
				this.#forget(watch);
			};
		}
		onRecord(row) {
			for (const watch of this.#watches) {
				if (isRowOfCall(row, watch.key)) {
					watch.hasRecord = true;
				}
			}
			this.#settleAll();
		}
		takeDown() {
			this.#isTakenDown = true;
			[...this.#watches].forEach(watch => this.#finish(watch, 'refused'));
		}
		#pageStore() {
			return call_component_view_syncCallsPage.useSyncCallsPageStore(this.#pinia);
		}
		#historyStore() {
			return call_component_view_syncCallsPage.useCallHistoryStore(this.#pinia);
		}
		#selectRowOfCall(row) {
			const store = this.#pageStore();
			store.selectRow(row.id, row.dialogId);
			const selection = selectionOf(store);
			for (const watch of this.#watches) {
				watch.knownSelection = selection;
			}
		}
		#settle(watch) {
			if (!isSameSelection(selectionOf(this.#pageStore()), watch.knownSelection)) {
				this.#finish(watch, 'refused');
				return;
			}
			const history = this.#historyStore();
			const row = findRowOfCall(history.rows, watch.key);
			if (row !== null) {
				this.#finishOnRow(watch, row);
				return;
			}
			if (isListRefused(history)) {
				this.#finish(watch, 'refused');
				return;
			}
			if (watch.hasRecord && hasStoreSettled(history)) {
				this.#finish(watch, 'refused');
			}
		}
		#finishOnRow(watch, row) {
			if (!main_core.Type.isStringFilled(row.dialogId)) {
				this.#finish(watch, 'refused');
				return;
			}
			this.#selectRowOfCall(row);
			this.#finish(watch, 'shown');
		}
		#settleAll() {
			[...this.#watches].forEach(watch => {
				if (this.#watches.has(watch)) {
					this.#settle(watch);
				}
			});
		}
		#finish(watch, outcome) {
			if (this.#forget(watch)) {
				watch.onOutcome(outcome);
			}
		}
		#forget(watch) {
			if (!this.#watches.delete(watch)) {
				return false;
			}
			if (this.#watches.size === 0) {
				this.#stopObserving?.();
				this.#stopObserving = null;
			}
			return true;
		}
		#observe() {
			if (this.#stopObserving !== null) {
				return;
			}
			const options = {
				detached: true
			};
			const settleAll = () => this.#settleAll();
			const drops = [this.#historyStore().$subscribe(settleAll, options), this.#pageStore().$subscribe(settleAll, options)];
			this.#stopObserving = () => {
				drops.forEach(drop => drop());
			};
		}
	}
	function createPageChatHost(pinia, options) {
		const adapter = new PageChatHostAdapter(pinia, options);
		return {
			port: {
				getEmbeddedDialogId: () => adapter.getEmbeddedDialogId(),
				isEmbeddedChatVisible: () => adapter.isEmbeddedChatVisible(),
				showCall: key => adapter.showCall(key),
				watchCall: (key, onOutcome) => {
					return adapter.watchCall(key, onOutcome);
				}
			},
			onRecord: row => adapter.onRecord(row),
			dispose: () => adapter.takeDown()
		};
	}

	const SHORT_TIME = main_date.DateTimeFormat.getFormat('SHORT_TIME_FORMAT');
	const DAY_SHORT_MONTH = main_date.DateTimeFormat.getFormat('DAY_SHORT_MONTH_FORMAT');
	const MEDIUM_DATE = main_date.DateTimeFormat.getFormat('MEDIUM_DATE_FORMAT');
	const DAY_OF_WEEK = 'D';
	const DAYS_IN_WEEK = 7;
	function startOfDay(date) {
		const start = new Date(date.getTime());
		start.setHours(0, 0, 0, 0);
		return start;
	}
	function startOfWeek(date) {
		const start = startOfDay(date);
		const daysFromMonday = (start.getDay() + DAYS_IN_WEEK - 1) % DAYS_IN_WEEK;
		start.setDate(start.getDate() - daysFromMonday);
		return start;
	}
	function startOfYear(date) {
		const start = startOfDay(date);
		start.setMonth(0, 1);
		return start;
	}
	function formatCallTime(date, now = new Date()) {
		if (date === null) {
			return '';
		}
		if (date >= startOfDay(now)) {
			return main_date.DateTimeFormat.format(SHORT_TIME, date);
		}
		if (date >= startOfWeek(now)) {
			return main_date.DateTimeFormat.format(DAY_OF_WEEK, date);
		}
		if (date >= startOfYear(now)) {
			return main_date.DateTimeFormat.format(DAY_SHORT_MONTH, date);
		}
		return main_date.DateTimeFormat.format(MEDIUM_DATE, date);
	}

	const NOTIFICATION_TEST_ID = 'call-sync-calls-notification';
	function buildPhrase(phraseCode, replacements) {
		return main_core.Loc.getMessage(phraseCode, replacements) || phraseCode;
	}
	function encodeValues(replacements) {
		return Object.fromEntries(Object.entries(replacements).map(([marker, value]) => {
			return [marker, main_core.Text.encode(value)];
		}));
	}
	function notifyPhrase(phraseCode, replacements = {}) {
		ui_notification.Center.notify({
			content: buildPhrase(phraseCode, encodeValues(replacements)),
			testId: NOTIFICATION_TEST_ID,
			announce: false
		});
		ui_a11y.LiveAnnouncer.announce(buildPhrase(phraseCode, replacements));
	}

	const UNAVAILABLE_PHRASE_CODE$1 = 'CALL_SYNC_CALLS_CHAT_UNAVAILABLE';
	const NO_CHAT_PHRASE_CODE = 'CALL_SYNC_CALLS_NO_CHAT';
	const LOG_PREFIX$2 = 'SyncCallsPage: chat panel';
	const SILENT_CODES = new Set([call_adapter_imConst.ErrorCode.chat.notFound, call_adapter_imConst.ErrorCode.chat.accessDenied]);
	function errorCodeOf(error) {
		const code = error?.code;
		return main_core.Type.isString(code) ? code : '';
	}
	class ImChatPanelDriver {
		#loadApplication;
		#queue = Promise.resolve();
		#requestId = 0;
		#application = null;
		#mountedContainer = null;
		constructor(loadApplication) {
			this.#loadApplication = loadApplication;
		}
		mount(payload) {
			this.#requestId += 1;
			const id = this.#requestId;
			return this.#enqueue(() => this.#runMount(id, payload));
		}
		unmount() {
			this.#requestId += 1;
			return this.#enqueue(() => {
				this.#takeDown();
			});
		}
		#enqueue(task) {
			this.#queue = this.#queue.then(task).catch(error => {
				call_adapter_logger.Logger.error(`${LOG_PREFIX$2}: an operation of the queue failed`, error);
			});
			return this.#queue;
		}
		async #runMount(id, payload) {
			if (id !== this.#requestId) {
				return;
			}
			if (!payload.dialogId) {
				this.#announceUnavailable(id, payload, 'the row carries no dialog', NO_CHAT_PHRASE_CODE);
				return;
			}
			const onLoadRefused = (refusedDialogId, error) => {
				this.#handleLoadRefusal(id, payload, refusedDialogId, error);
			};
			try {
				const application = await this.#loadApplication();
				this.#application = application;
				if (id !== this.#requestId) {
					return;
				}
				const isChanged = this.#mountedContainer === payload.container && application.changeDialog({
					dialogId: payload.dialogId,
					onLoadRefused
				});
				if (!isChanged) {
					this.#takeDown();
					await application.mount({
						rootContainer: payload.container,
						dialogId: payload.dialogId,
						onLoadRefused
					});
					this.#mountedContainer = payload.container;
				}
			} catch (error) {
				this.#announceUnavailable(id, payload, 'the chat could not be opened', UNAVAILABLE_PHRASE_CODE$1, error);
				return;
			}
			if (id !== this.#requestId) {
				this.#takeDown();
			}
		}
		#takeDown() {
			this.#application?.unmount();
			this.#mountedContainer = null;
		}
		#announceUnavailable(id, payload, reason, phraseCode, error) {
			call_adapter_logger.Logger.error(`${LOG_PREFIX$2}: ${reason}`, payload.dialogId, error);
			if (id !== this.#requestId) {
				return;
			}
			notifyPhrase(phraseCode);
			payload.onUnavailable();
		}
		#handleLoadRefusal(id, payload, refusedDialogId, error) {
			call_adapter_logger.Logger.error(`${LOG_PREFIX$2}: the chat did not load`, refusedDialogId, errorCodeOf(error), error);
			if (id !== this.#requestId || refusedDialogId !== payload.dialogId) {
				return;
			}
			if (!SILENT_CODES.has(errorCodeOf(error))) {
				notifyPhrase(UNAVAILABLE_PHRASE_CODE$1);
			}
			payload.onUnavailable();
		}
	}
	function createImChatPanel(options) {
		const driver = new ImChatPanelDriver(options.loadApplication);
		return {
			mount: payload => driver.mount(payload),
			unmount: () => driver.unmount()
		};
	}

	const APPLICATION_EXTENSION = 'im.v2.application.integration.sync-calls';
	const APPLICATION_NAME = 'syncCalls';
	function startSyncCallsApplication() {
		return main_core.Runtime.loadExtension(APPLICATION_EXTENSION).then(() => {
			return im_public.Messenger.initApplication(APPLICATION_NAME);
		});
	}
	function createSyncCallsApplicationResource() {
		let started = null;
		return () => {
			if (started === null) {
				const starting = startSyncCallsApplication();
				started = starting;
				starting.catch(() => {
					if (started === starting) {
						started = null;
					}
				});
			}
			return started;
		};
	}

	const NO_NUMBER_PHRASE_CODE = 'CALL_SYNC_CALLS_PHONE_NO_NUMBER';
	const UNAVAILABLE_PHRASE_CODE = 'CALL_SYNC_CALLS_PHONE_UNAVAILABLE';
	const FAILED_PHRASE_CODE = 'CALL_SYNC_CALLS_PHONE_FAILED';
	const LOG_PREFIX$1 = 'SyncCallsPage: phone call';
	const CORE_EXTENSION = 'im.v2.application.core';
	const PHONE_EXTENSION = 'im.v2.lib.phone';
	const OPENER_EXTENSION = 'im.v2.lib.opener';
	function loadMessengerExtension(extension) {
		return main_core.Runtime.loadExtension(extension);
	}
	function startPhoneCallOfMessenger(phoneNumber) {
		return im_public.Messenger.startPhoneCall(phoneNumber, {});
	}
	function createImPhoneCallStarter(options) {
		const loadExtension = options.loadExtension ?? loadMessengerExtension;
		const startPhoneCall = options.startPhoneCall ?? startPhoneCallOfMessenger;
		async function canCall() {
			const [coreExports, phoneExports] = await Promise.all([loadExtension(CORE_EXTENSION), loadExtension(PHONE_EXTENSION), loadExtension(OPENER_EXTENSION)]);
			const core = coreExports.Core;
			const phone = phoneExports.PhoneManager;
			core.setApplicationData({
				phoneSettings: options.phoneSettings
			});
			await core.ready();
			return phone.getInstance().canCall();
		}
		async function start(phoneNumber) {
			if (!phoneNumber) {
				notifyPhrase(NO_NUMBER_PHRASE_CODE);
				return;
			}
			try {
				if (!(await canCall())) {
					notifyPhrase(UNAVAILABLE_PHRASE_CODE);
					return;
				}
				await startPhoneCall(phoneNumber);
			} catch (error) {
				call_adapter_logger.Logger.error(`${LOG_PREFIX$1}: the call could not be started`, error);
				notifyPhrase(FAILED_PHRASE_CODE);
			}
		}
		return {
			start
		};
	}

	const LOG_PREFIX = 'SyncCallsPage: user profile';
	const PROFILE_PATH = '/company/personal/user/';
	const SLIDER_OPTIONS = {
		loader: 'intranet:profile',
		cacheable: false,
		allowChangeHistory: true,
		contentClassName: 'bitrix24-profile-slider-content',
		width: 1100
	};
	function isProfileOwner(userId) {
		return Number.isInteger(userId) && userId > 0;
	}
	function openInSidePanel(url, options) {
		const sidePanel = main_core.Reflection.getClass('BX.SidePanel.Instance');
		if (!main_core.Type.isFunction(sidePanel?.open)) {
			call_adapter_logger.Logger.error(`${LOG_PREFIX}: the slider of the portal is not there`);
			return;
		}
		sidePanel.open(url, options);
	}
	function createImUserProfileOpener(options = {}) {
		const openSlider = options.openSlider ?? openInSidePanel;
		const linkOf = userId => {
			return isProfileOwner(userId) ? `${PROFILE_PATH}${userId}/` : '';
		};
		return {
			linkOf,
			open: userId => {
				const url = linkOf(userId);
				if (url !== '') {
					openSlider(url, SLIDER_OPTIONS);
				}
			}
		};
	}

	const SERVICE_CHAT_TITLE = 'Untitled Chat';
	const SERVICE_DISPLAY_NAME = 'Unknown';
	const OUTGOING = 'outgoing';
	const BLANK_AVATAR_FILES = new Set(['blank.gif', 'blank.svg']);
	const AVATAR_CONTROL_CHARS = /[\t\n\r]/g;
	const AVATAR_PATH_PATTERN = /^\/(?![/\\])/;
	const AVATAR_HTTPS_PATTERN = /^https:\/\//;
	const AVATAR_PATH_BASE = 'https://portal.invalid';
	const COLOR_PATTERN = /^#[\da-f]{6}$/i;
	function mapDirection(item) {
		return item.type === OUTGOING ? call_component_view_syncCallsPage.CallDirection.Outgoing : call_component_view_syncCallsPage.CallDirection.Incoming;
	}
	function rawDuration(item) {
		return 'duration' in item.callData ? item.callData.duration : 0;
	}
	function mapTalkedOutcome(isOutgoing) {
		return isOutgoing ? call_component_view_syncCallsPage.CallOutcome.Completed : call_component_view_syncCallsPage.CallOutcome.Answered;
	}
	function mapOutcome(item, direction) {
		const isOutgoing = direction === call_component_view_syncCallsPage.CallDirection.Outgoing;
		switch (item.status) {
			case 'initiated':
				if (!isOutgoing) {
					return call_component_view_syncCallsPage.CallOutcome.Answered;
				}
				return rawDuration(item) > 0 ? call_component_view_syncCallsPage.CallOutcome.Completed : call_component_view_syncCallsPage.CallOutcome.NoAnswer;
			case 'missed':
				return call_component_view_syncCallsPage.CallOutcome.Missed;
			case 'declined':
				return call_component_view_syncCallsPage.CallOutcome.Declined;
			default:
				return mapTalkedOutcome(isOutgoing);
		}
	}
	function mapDuration(outcome, duration) {
		const hasTakenPlace = outcome === call_component_view_syncCallsPage.CallOutcome.Answered || outcome === call_component_view_syncCallsPage.CallOutcome.Completed;
		return hasTakenPlace && duration > 0 ? duration : null;
	}
	function mapTitle(item, untitledPhrase) {
		if (item.sourceType === 'voximplant') {
			const data = item.callData;
			if (!('phoneNumber' in data)) {
				return untitledPhrase;
			}
			if (data.displayName && data.displayName !== SERVICE_DISPLAY_NAME) {
				return data.displayName;
			}
			return data.phoneNumber || untitledPhrase;
		}
		const data = item.callData;
		if (!('chatId' in data) || !data.title || data.title === SERVICE_CHAT_TITLE) {
			return untitledPhrase;
		}
		return data.title;
	}
	function parseAvatarAddress(address) {
		const isHttpsAddress = AVATAR_HTTPS_PATTERN.test(address) && !address.includes('\\');
		if (!isHttpsAddress && !AVATAR_PATH_PATTERN.test(address)) {
			return null;
		}
		try {
			const url = new URL(address, AVATAR_PATH_BASE);
			const hasCredentials = url.username !== '' || url.password !== '';
			return hasCredentials ? null : url;
		} catch {
			return null;
		}
	}
	function canBeRecoded(address) {
		try {
			encodeURI(decodeURI(address));
			return true;
		} catch {
			return false;
		}
	}
	function mapAvatar(avatar) {
		if (!main_core.Type.isString(avatar)) {
			return null;
		}
		const address = avatar.replaceAll(AVATAR_CONTROL_CHARS, '');
		const url = parseAvatarAddress(address);
		if (!url || !canBeRecoded(address)) {
			return null;
		}
		const fileName = url.pathname.toLowerCase().split('/').pop();
		if (!fileName || BLANK_AVATAR_FILES.has(fileName)) {
			return null;
		}
		return address;
	}
	function mapColor(color) {
		if (!main_core.Type.isString(color)) {
			return null;
		}
		return COLOR_PATTERN.test(color) ? color : null;
	}
	function mapId(id) {
		return Number(id);
	}
	function mapStatusTime(statusTime) {
		const parsed = new Date(statusTime);
		return Number.isNaN(parsed.getTime()) ? null : parsed;
	}
	function mapCallUuid(item) {
		if (item.sourceType !== 'call') {
			return null;
		}
		return main_core.Type.isStringFilled(item.callUuid) ? item.callUuid : null;
	}
	function mapKind(item) {
		if (item.sourceType === 'voximplant') {
			return call_component_view_syncCallsPage.CallKind.Telephony;
		}
		const isConference = 'chatType' in item.callData && item.callData.chatType === 'videoconf';
		return isConference ? call_component_view_syncCallsPage.CallKind.Conference : call_component_view_syncCallsPage.CallKind.Chat;
	}
	function mapParticipants(participants) {
		if (!participants) {
			return [];
		}
		return participants.map(participant => {
			return {
				id: participant.id,
				name: participant.name,
				avatar: mapAvatar(participant.avatar),
				color: mapColor(participant.color)
			};
		});
	}
	function mapCallLogRow(item, untitledPhrase) {
		const direction = mapDirection(item);
		const outcome = mapOutcome(item, direction);
		const chatData = item.sourceType === 'call' && 'chatId' in item.callData ? item.callData : null;
		const telephonyData = item.sourceType === 'voximplant' && 'phoneNumber' in item.callData ? item.callData : null;
		return {
			id: mapId(item.id),
			kind: mapKind(item),
			direction,
			outcome,
			title: mapTitle(item, untitledPhrase),
			statusTime: mapStatusTime(item.statusTime),
			duration: mapDuration(outcome, rawDuration(item)),
			avatar: chatData ? mapAvatar(chatData.avatar) : null,
			color: chatData ? mapColor(chatData.color) : null,
			participants: mapParticipants(chatData?.participants),
			participantsTotal: chatData?.participantsTotal ?? 0,
			hasFollowUp: chatData?.hasFollowUp ?? false,
			isUnseen: item.isUnseen === true,
			dialogId: chatData?.dialogId || null,
			phoneNumber: telephonyData?.phoneNumber || null,
			sourceCallId: item.sourceCallId,
			callUuid: mapCallUuid(item)
		};
	}

	const PULL_MODULE_ID = 'call';
	const COMMAND_ROW_ADDED = 'Call::callLogAdd';
	const COMMAND_ROW_UPDATED = 'Call::callLogUpdate';
	const COMMAND_COUNTER_UPDATED = 'Call::callLogCounterUpdate';
	const COMMAND_ROWS_DELETED = 'Call::callLogDelete';
	const SOURCE_TYPE_CALL = 'call';
	const SOURCE_TYPE_TELEPHONY = 'voximplant';
	function globalPullClient() {
		const pullClient = main_core.Reflection.getClass('BX.PULL');
		if (!main_core.Type.isObjectLike(pullClient) || !main_core.Type.isFunction(pullClient.subscribe)) {
			return null;
		}
		return pullClient;
	}
	function isIdentifier(value) {
		if (main_core.Type.isNumber(value)) {
			return Number.isFinite(value);
		}
		return main_core.Type.isStringFilled(value) && Number.isFinite(Number(value));
	}
	function pushItemOf(params) {
		if (!main_core.Type.isPlainObject(params)) {
			return null;
		}
		const isRecord = (params.sourceType === SOURCE_TYPE_CALL || params.sourceType === SOURCE_TYPE_TELEPHONY) && isIdentifier(params.id) && main_core.Type.isNumber(params.sourceCallId) && main_core.Type.isString(params.status) && main_core.Type.isString(params.statusTime) && main_core.Type.isString(params.type) && main_core.Type.isBoolean(params.isUnseen)
		&& main_core.Type.isObject(params.callData);
		return isRecord ? params : null;
	}
	function rowIdsOf(callIds) {
		return callIds.filter(callId => isIdentifier(callId)).map(callId => {
			return mapId(callId);
		});
	}
	function counterUpdateOf(params) {
		if (!main_core.Type.isPlainObject(params)) {
			return null;
		}
		const {
			counterValue,
			callIds
		} = params;
		if (!main_core.Type.isNumber(counterValue) || !Number.isFinite(counterValue) || !main_core.Type.isArray(callIds)) {
			return null;
		}
		return {
			counterValue,
			rowIds: rowIdsOf(callIds)
		};
	}
	function deletedRowIdsOf(params) {
		if (!main_core.Type.isPlainObject(params) || !main_core.Type.isArray(params.callIds)) {
			return null;
		}
		const rowIds = rowIdsOf(params.callIds);
		return rowIds.length > 0 ? rowIds : null;
	}
	function createPullCallLogFeed(options) {
		const getPullClient = options.getPullClient ?? globalPullClient;
		const rowOf = params => {
			const item = pushItemOf(params);
			return item === null ? null : mapCallLogRow(item, options.untitledPhrase);
		};
		return {
			subscribe: handlers => {
				const pullClient = getPullClient();
				if (pullClient === null) {
					return () => {};
				}
				const subscribeToCommand = (command, read, handle) => {
					return pullClient.subscribe({
						type: pull_client.PullClient.SubscriptionType.Server,
						moduleId: PULL_MODULE_ID,
						command,
						callback: params => {
							const payload = read(params);
							if (payload !== null) {
								handle(payload);
							}
						}
					});
				};
				const drops = [subscribeToCommand(COMMAND_ROW_ADDED, rowOf, handlers.onRowAdded), subscribeToCommand(COMMAND_ROW_UPDATED, rowOf, handlers.onRowUpdated), subscribeToCommand(COMMAND_COUNTER_UPDATED, counterUpdateOf, handlers.onCounterUpdate), subscribeToCommand(COMMAND_ROWS_DELETED, deletedRowIdsOf, handlers.onRowsDeleted)];
				return () => {
					drops.forEach(drop => drop());
				};
			}
		};
	}

	const GET_PARTICIPANTS_ACTION = 'call.CallLog.getParticipants';
	const ROSTER_MEMORY_LIMIT = 32;
	function isEnvelope$2(value) {
		return main_core.Type.isObjectLike(value) && main_core.Type.isString(value.status) && main_core.Type.isArray(value.errors);
	}
	function reasonOf$2(envelope) {
		const [firstError] = envelope.errors;
		return firstError ? String(firstError.code) : envelope.status;
	}
	function refusalOf$2(reason) {
		if (reason instanceof Error) {
			return reason;
		}
		const said = isEnvelope$2(reason) ? reasonOf$2(reason) : String(reason);
		return new Error(`${GET_PARTICIPANTS_ACTION}: the journal refused the request (${said})`);
	}
	function createRestCallParticipantsGateway(options = {}) {
		const runAction = options.runAction ?? ((action, config) => {
			return main_core.ajax.runAction(action, config);
		});
		const remembered = new Map();
		function remember(sourceCallId, record) {
			remembered.delete(sourceCallId);
			if (remembered.size >= ROSTER_MEMORY_LIMIT) {
				const [leastRecentCallId] = remembered.keys();
				remembered.delete(leastRecentCallId);
			}
			remembered.set(sourceCallId, record);
		}
		async function read(sourceCallId) {
			let response = null;
			try {
				response = await runAction(GET_PARTICIPANTS_ACTION, {
					data: {
						sourceCallId
					}
				});
			} catch (reason) {
				throw refusalOf$2(reason);
			}
			if (response.status !== 'success' || response.errors.length > 0) {
				throw refusalOf$2(response);
			}
			return mapParticipants(response.data?.participants);
		}
		function forget(sourceCallId, roster) {
			if (remembered.get(sourceCallId)?.roster === roster) {
				remembered.delete(sourceCallId);
			}
		}
		function forgetRefused(sourceCallId, roster) {
			roster.catch(() => forget(sourceCallId, roster));
		}
		function forgetSettled(sourceCallId, roster) {
			const forgetRoster = () => forget(sourceCallId, roster);
			roster.then(forgetRoster).catch(forgetRoster);
		}
		return {
			fetchParticipants: request => {
				const {
					sourceCallId,
					participantsTotal
				} = request;
				const kept = remembered.get(sourceCallId);
				const isRosterKept = kept !== undefined && kept.participantsTotal === participantsTotal;
				if (isRosterKept) {
					remember(sourceCallId, kept);
					return kept.roster;
				}
				const roster = read(sourceCallId);
				remember(sourceCallId, {
					participantsTotal,
					roster
				});
				if (sourceCallId < 0) {
					forgetSettled(sourceCallId, roster);
				} else {
					forgetRefused(sourceCallId, roster);
				}
				return roster;
			}
		};
	}

	const LIST_ACTION = 'call.CallLog.list';
	const SOURCE_MAX_LIMIT = 100;
	const FIRST_PAGE_LAST_ID = 0;
	const WIRE_TYPE_INCOMING = 'incoming';
	const WIRE_TYPE_OUTGOING = 'outgoing';
	const WIRE_STATUS_MISSED = 'missed';
	function sideOf(type) {
		return {
			TYPE: type,
			EXCLUDE_STATUS: WIRE_STATUS_MISSED
		};
	}
	function filterOfItem(item) {
		switch (item) {
			case call_component_view_syncCallsPage.CallListFilter.Incoming:
				return sideOf(WIRE_TYPE_INCOMING);
			case call_component_view_syncCallsPage.CallListFilter.Outgoing:
				return sideOf(WIRE_TYPE_OUTGOING);
			case call_component_view_syncCallsPage.CallListFilter.Missed:
				return {
					STATUS: WIRE_STATUS_MISSED
				};
			default:
				return {};
		}
	}
	function filterOf(query) {
		const filter = filterOfItem(query.filter);
		if (query.search !== '') {
			filter.SEARCH = query.search;
		}
		return filter;
	}
	function dataOf(query, count) {
		const filter = filterOf(query);
		if (query.cursor === null) {
			return {
				filter,
				lastId: FIRST_PAGE_LAST_ID,
				count
			};
		}
		return {
			filter,
			lastId: query.cursor.lastId,
			lastStatusTime: query.cursor.lastStatusTime,
			count
		};
	}
	function pathOf(query) {
		return query.cursor === null ? 'reload' : 'nextPage';
	}
	function isEnvelope$1(value) {
		return main_core.Type.isObjectLike(value) && main_core.Type.isString(value.status) && main_core.Type.isArray(value.errors);
	}
	function reasonOf$1(envelope) {
		const [firstError] = envelope.errors;
		return firstError ? String(firstError.code) : envelope.status;
	}
	function refusalOf$1(reason) {
		if (reason instanceof Error) {
			return reason;
		}
		const said = isEnvelope$1(reason) ? reasonOf$1(reason) : String(reason);
		return new Error(`${LIST_ACTION}: the journal refused the request (${said})`);
	}
	function cursorOf(items) {
		const last = items[items.length - 1];
		return {
			lastId: last.id,
			lastStatusTime: last.statusTime
		};
	}
	function unanswered() {
		return new Promise(() => {});
	}
	function createRestCallHistoryGateway(options) {
		const runAction = options.runAction ?? ((action, config) => {
			return main_core.ajax.runAction(action, config);
		});
		const pending = {
			reload: null,
			nextPage: null
		};
		function closePending(path) {
			const request = pending[path];
			if (request === null) {
				return;
			}
			request.isClosed = true;
			request.xhr?.abort();
			pending[path] = null;
		}
		function forget(path, request) {
			if (pending[path] === request) {
				pending[path] = null;
			}
		}
		return {
			maxPageSize: SOURCE_MAX_LIMIT,
			closePendingRequests: () => {
				closePending('reload');
				closePending('nextPage');
			},
			fetchPage: async query => {
				const path = pathOf(query);
				closePending(path);
				const request = {
					xhr: null,
					isClosed: false
				};
				pending[path] = request;
				const count = Math.min(query.limit, SOURCE_MAX_LIMIT);
				let response = null;
				try {
					response = await runAction(LIST_ACTION, {
						data: dataOf(query, count),
						onrequeststart: xhr => {
							request.xhr = xhr;
						}
					});
				} catch (reason) {
					if (request.isClosed) {
						return unanswered();
					}
					throw refusalOf$1(reason);
				} finally {
					forget(path, request);
				}
				if (request.isClosed) {
					return unanswered();
				}
				if (response.status !== 'success' || response.errors.length > 0) {
					throw refusalOf$1(response);
				}
				const items = response.data.calls;
				const rows = items.map(item => mapCallLogRow(item, options.untitledPhrase));
				const hasMore = items.length > 0 && items.length === count;
				return {
					rows,
					cursor: hasMore ? cursorOf(items) : null,
					hasMore
				};
			}
		};
	}

	const MARK_AS_SEEN_ACTION = 'call.CallLog.markAsSeen';
	function isEnvelope(value) {
		return main_core.Type.isObjectLike(value) && main_core.Type.isString(value.status) && main_core.Type.isArray(value.errors);
	}
	function reasonOf(envelope) {
		const [firstError] = envelope.errors;
		return firstError ? String(firstError.code) : envelope.status;
	}
	function refusalOf(reason) {
		if (reason instanceof Error) {
			return reason;
		}
		const said = isEnvelope(reason) ? reasonOf(reason) : String(reason);
		return new Error(`${MARK_AS_SEEN_ACTION}: the journal refused the request (${said})`);
	}
	function createRestCallSeenGateway(options = {}) {
		const runAction = options.runAction ?? ((action, config) => {
			return main_core.ajax.runAction(action, config);
		});
		return {
			markAsSeen: async rowIds => {
				let response = null;
				try {
					response = await runAction(MARK_AS_SEEN_ACTION, {
						data: {
							callIds: rowIds
						}
					});
				} catch (reason) {
					throw refusalOf(reason);
				}
				if (response.status !== 'success' || response.errors.length > 0) {
					throw refusalOf(response);
				}
			}
		};
	}

	function rootSliderStack() {
		const stack = main_core.Page.getRootWindow().BX?.SidePanel?.Instance;
		if (!main_core.Type.isFunction(stack?.getTopSlider) || !main_core.Type.isFunction(stack?.getSliderByWindow)) {
			return null;
		}
		return stack;
	}
	function createSidePanelPageCover(options = {}) {
		const getSliderStack = options.getSliderStack ?? rootSliderStack;
		const pageWindow = options.pageWindow ?? window;
		return () => {
			const stack = getSliderStack();
			if (stack === null) {
				return false;
			}
			const topSlider = stack.getTopSlider() ?? null;
			return topSlider !== null && topSlider !== stack.getSliderByWindow(pageWindow);
		};
	}

	const POLITENESS = 'polite';
	function createLiveScreenReaderAnnouncer() {
		return {
			announce: message => {
				ui_a11y.LiveAnnouncer.announce(message, POLITENESS);
			}
		};
	}

	const UNTITLED_PHRASE_CODE = 'CALL_SYNC_CALLS_ROW_UNTITLED';
	function disabledPhoneSettings() {
		return {
			phoneEnabled: false,
			deviceActive: false,
			defaultLineId: '',
			availableLines: [],
			canInterceptCall: false,
			canPerformCallsByUser: false,
			canPerformCallsByLimits: false,
			canCallUserNumber: false,
			restApps: []
		};
	}
	function toPhoneSettings(settings) {
		return settings ?? disabledPhoneSettings();
	}
	function createUserProfileOpener(isGuest) {
		return isGuest ? null : createImUserProfileOpener();
	}
	const rootComponent = ui_vue3.defineComponent({
		name: 'CallSyncCallsPageApplication',
		components: {
			ChatPanelHost: call_component_view_syncCallsPage.ChatPanelHost,
			SyncCallsPageView: call_component_view_syncCallsPage.SyncCallsPage
		},
		props: {
			pageTitle: {
				type: String,
				required: true
			}
		},
		template: `
		<SyncCallsPageView :page-title="pageTitle">
			<template #detail>
				<ChatPanelHost/>
			</template>
		</SyncCallsPageView>
	`
	});
	const mountedApplications = new WeakMap();
	let applicationCount = 0;
	function unmountAt(container) {
		const mounted = mountedApplications.get(container);
		if (!mounted) {
			return;
		}
		mounted.removeHost();
		mounted.application.unmount();
		mountedApplications.delete(container);
	}
	function provideGiven(application, key, port) {
		if (port) {
			application.provide(key, port);
		}
	}
	function assembleApp(dependencies, pinia) {
		const application = ui_vue3.BitrixVue.createApp(rootComponent, {
			pageTitle: dependencies.pageTitle
		});
		applicationCount += 1;
		application.config.idPrefix = `call-sync-calls-${applicationCount}`;
		application.use(call_plugin_loc.LocPlugin, {
			getMessage: (messageId, replacements) => {
				return main_core.Loc.getMessage(messageId, replacements) || messageId;
			},
			languageId: main_core.Loc.getMessage('LANGUAGE_ID') || 'en'
		});
		application.use(pinia);
		application.provide(call_component_view_syncCallsPage.CallTimeFormatKey, dependencies.timeFormat);
		provideGiven(application, call_component_view_syncCallsPage.ScreenReaderAnnouncerKey, dependencies.screenReaderAnnouncer);
		provideGiven(application, call_component_view_syncCallsPage.CopilotNameKey, dependencies.copilotName);
		provideGiven(application, call_component_view_syncCallsPage.ChatPanelKey, dependencies.chatPanel);
		provideGiven(application, call_component_view_syncCallsPage.PhoneCallStarterKey, dependencies.phoneCallStarter);
		provideGiven(application, call_component_view_syncCallsPage.CallParticipantsGatewayKey, dependencies.participantsGateway);
		provideGiven(application, call_component_view_syncCallsPage.UserProfileOpenerKey, dependencies.userProfileOpener);
		const callHistoryStore = call_component_view_syncCallsPage.useCallHistoryStore(pinia);
		callHistoryStore.setGateway(dependencies.gateway);
		callHistoryStore.setFeed(dependencies.feed ?? null);
		callHistoryStore.setSeenGateway(dependencies.seenGateway ?? null);
		return application;
	}
	class SyncCallsPage {
		static createApp(dependencies) {
			return assembleApp(dependencies, ui_vue3_pinia.createPinia());
		}
		static mount(container, props) {
			if (!container) {
				return {
					unmount: () => {}
				};
			}
			unmountAt(container);
			const untitledPhrase = main_core.Loc.getMessage(UNTITLED_PHRASE_CODE) || UNTITLED_PHRASE_CODE;
			const pinia = ui_vue3_pinia.createPinia();
			const host = createPageChatHost(pinia, {
				isPageCovered: createSidePanelPageCover()
			});
			const application = assembleApp({
				pageTitle: props.pageTitle,
				gateway: createRestCallHistoryGateway({
					untitledPhrase
				}),
				feed: observeFeed(createPullCallLogFeed({
					untitledPhrase
				}), host.onRecord),
				seenGateway: createRestCallSeenGateway(),
				timeFormat: formatCallTime,
				screenReaderAnnouncer: createLiveScreenReaderAnnouncer(),
				copilotName: props.copilotName,
				chatPanel: createImChatPanel({
					loadApplication: createSyncCallsApplicationResource()
				}),
				phoneCallStarter: createImPhoneCallStarter({
					phoneSettings: toPhoneSettings(props.phoneSettings)
				}),
				participantsGateway: createRestCallParticipantsGateway(),
				userProfileOpener: createUserProfileOpener(props.isGuest ?? false)
			}, pinia);
			application.mount(container);
			const unregisterHost = call_lib_embeddedChatHost.EmbeddedChatHostRegistry.register(host.port);
			mountedApplications.set(container, {
				application,
				removeHost: () => {
					unregisterHost();
					host.dispose();
				}
			});
			return {
				unmount: () => {
					if (mountedApplications.get(container)?.application === application) {
						unmountAt(container);
					}
				}
			};
		}
	}

	exports.SyncCallsPage = SyncCallsPage;
	exports.createUserProfileOpener = createUserProfileOpener;
	exports.toPhoneSettings = toPhoneSettings;

})(this.BX.Call.Application = this.BX.Call.Application || {}, BX, BX.Vue3, BX.Vue3.Pinia, BX.Call.Lib, BX.Call.Plugin, BX.Call.Component.View, BX.Main, BX.Call.Adapter, BX.Call.Adapter, BX.UI.Accessibility, BX.UI.Notification, BX.Messenger.v2.Lib, BX);
//# sourceMappingURL=sync-calls-page.bundle.js.map

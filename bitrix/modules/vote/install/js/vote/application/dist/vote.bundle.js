/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, ui_vue3_vuex, im_v2_const, im_v2_application_core, vote_store_vote, vote_provider_pull) {
	'use strict';

	const VOTES_COUNT_TO_LOAD = 50;
	const DEADLINE_TIMER_INTERVAL_MS = 10000;
	// Each viewer reads a poll one read at a time: the pulls of the window share the read. While the pulls go on,
	// every next read of the poll doubles the window up to its limit, so a busy poll costs a viewer one read
	// in 8 s instead of one a second; only a quiet time longer than the widest window returns the window to 1 s.
	// The random addition to the window, never shorter than its minimum, spreads the reads of the viewers
	// who get the same pull at the same moment, the first pull after a quiet time too.
	const SNAPSHOT_RELOAD_WINDOW_MS = 1000;
	const SNAPSHOT_RELOAD_MAX_WINDOW_MS = 8000;
	const SNAPSHOT_RELOAD_QUIET_MS = 2 * SNAPSHOT_RELOAD_MAX_WINDOW_MS;
	const SNAPSHOT_RELOAD_JITTER_SHARE = 0.5;
	const SNAPSHOT_RELOAD_MIN_JITTER_MS = 2000;
	// A read without an answer stops holding the poll, and the server gets the widest window before the next one;
	// the service ends the request itself by the same time. A late answer is still ordered by the versions of the store.
	const SNAPSHOT_READ_TIMEOUT_MS = 30000;
	// A read that has failed, timed out or brought a state older than its pulls is repeated for them a few times,
	// each time after a doubled delay with the random addition of the widest window: a degraded server gets no storm.
	const SNAPSHOT_READ_RETRY_DELAY_MS = SNAPSHOT_RELOAD_MAX_WINDOW_MS;
	const SNAPSHOT_READ_RETRY_LIMIT = 3;
	class VoteApplication extends main_core_events.EventEmitter {
		#visibleVotes = [];
		#mountedVotes = new Map();
		#shouldLoadVotes = true;
		#startIndexToLoadVotes = 0;
		#deadlineCardsCount = 0;
		#deadlineTimerId = null;
		#snapshotRequests = new Map();
		#snapshotReloads = new Map();
		#loadRequestedSnapshots = main_core.Runtime.debounce(() => this.#flushSnapshotRequests());
		static init() {
			return VoteApplication.getInstance();
		}
		static getInstance() {
			if (!VoteApplication.instance) {
				VoteApplication.instance = new VoteApplication();
			}
			return VoteApplication.instance;
		}
		constructor() {
			super();
			this.setEventNamespace('BX.VOTE.APPLICATION');
			this.createStore();
			this.initPull();
			this.#subscribeOnEvents();
		}
		#subscribeOnEvents() {
			main_core_events.EventEmitter.subscribe('vote-message-batch', this.#onMessageIsVisible.bind(this));
		}
		#onMessageIsVisible(event) {
			const {
				messageId
			} = event.getData();
			if (this.#visibleVotes.includes(messageId)) {
				return;
			}
			this.#visibleVotes.push(messageId);
			if (!this.#shouldLoadVotes) {
				return;
			}
			main_core.Runtime.debounce(() => this.#prepareToLoadVotes())();
			this.#shouldLoadVotes = false;
		}
		handleLoadError(entityIds) {
			this.#visibleVotes = this.#visibleVotes.filter(id => !entityIds.includes(id));
			this.#startIndexToLoadVotes = 0;
		}
		#prepareToLoadVotes() {
			const entityIds = this.#visibleVotes.slice(this.#startIndexToLoadVotes, this.#visibleVotes.length);
			const requestCount = Math.ceil(entityIds.length / VOTES_COUNT_TO_LOAD);
			this.#startIndexToLoadVotes = this.#visibleVotes.length;
			this.#shouldLoadVotes = true;
			for (let i = 0; i < requestCount; i++) {
				const startIndex = i * VOTES_COUNT_TO_LOAD;
				const batchOfEntities = entityIds.slice(startIndex, Math.min(startIndex + VOTES_COUNT_TO_LOAD, entityIds.length));
				const voteIds = batchOfEntities.map(entityId => {
					const {
						componentParams
					} = im_v2_application_core.Core.getStore().getters['messages/getById'](entityId);
					return componentParams.id;
				});
				this.emit('loadVotes', {
					entityIds: batchOfEntities,
					voteIds
				});
			}
		}
		registerMountedVote(entityId, voteId) {
			const id = Number(voteId);
			const entities = this.#mountedVotes.get(id) ?? new Map();
			entities.set(Number(entityId), (entities.get(Number(entityId)) ?? 0) + 1);
			this.#mountedVotes.set(id, entities);
			const reload = this.#snapshotReloads.get(id);
			if (reload && !reload.isLoading && reload.timerId === null && !this.#snapshotRequests.has(id)) {
				reload.entityId = Number(entityId);
				reload.retryCount = 0;
				this.#scheduleSnapshotReload(id, Date.now());
			}
		}
		unregisterMountedVote(entityId, voteId) {
			const id = Number(voteId);
			const entities = this.#mountedVotes.get(id);
			if (!entities) {
				return;
			}
			const count = entities.get(Number(entityId)) ?? 0;
			if (count > 1) {
				entities.set(Number(entityId), count - 1);
			} else {
				entities.delete(Number(entityId));
			}
			if (entities.size === 0) {
				this.#mountedVotes.delete(id);
			}
		}
		isVoteMounted(voteId) {
			return this.#mountedVotes.has(Number(voteId));
		}
		markVoteSnapshotStale(entityId, voteId, stateVersion = null) {
			this.#getSnapshotReload(Number(voteId)).onlyMounted = true;
			this.requestVoteSnapshot(entityId, voteId, stateVersion);
		}

		// The pulls of the window share one read of the card; the service loads it through the usual event.
		// A poll has one read on the way: the pulls that come meanwhile make one more read after it,
		// unless the read has already brought the state they announce.
		requestVoteSnapshot(entityId, voteId, stateVersion = null) {
			const reload = this.#getSnapshotReload(Number(voteId));
			const now = Date.now();
			if (now - reload.lastPullAt >= SNAPSHOT_RELOAD_QUIET_MS) {
				reload.window = SNAPSHOT_RELOAD_WINDOW_MS;
				reload.hasReadSinceQuiet = false;
			}
			reload.lastPullAt = now;
			reload.entityId = Number(entityId);
			const version = Number.isInteger(stateVersion) && stateVersion >= 0 ? stateVersion : Infinity;
			reload.awaitedVersion = Math.max(reload.awaitedVersion ?? -1, version);
			const isWaiting = reload.isLoading || reload.timerId !== null || this.#snapshotRequests.has(Number(voteId));
			if (!isWaiting) {
				reload.retryCount = 0;
				this.#scheduleSnapshotReload(Number(voteId), now);
			}
		}
		#getSnapshotReload(voteId) {
			let reload = this.#snapshotReloads.get(voteId);
			if (!reload) {
				reload = {
					entityId: 0,
					onlyMounted: false,
					awaitedVersion: null,
					isLoading: false,
					timerId: null,
					startedAt: 0,
					readId: 0,
					readTimeoutId: null,
					readVersion: null,
					retryCount: 0,
					window: SNAPSHOT_RELOAD_WINDOW_MS,
					hasReadSinceQuiet: false,
					lastPullAt: 0
				};
				this.#snapshotReloads.set(voteId, reload);
			}
			return reload;
		}

		// The window counts from the first pull for an idle poll and from the start of the last read for a trailing one.
		#scheduleSnapshotReload(voteId, windowStart, minWait = 0) {
			const reload = this.#getSnapshotReload(voteId);
			if (reload.onlyMounted && !this.isVoteMounted(voteId) || this.#isAwaitedVersionApplied(voteId)) {
				return;
			}
			if (reload.hasReadSinceQuiet) {
				reload.window = Math.min(reload.window * 2, SNAPSHOT_RELOAD_MAX_WINDOW_MS);
			}
			const jitterRange = Math.max(reload.window * SNAPSHOT_RELOAD_JITTER_SHARE, SNAPSHOT_RELOAD_MIN_JITTER_MS);
			const jitter = Math.floor(Math.random() * jitterRange);
			const wait = Math.max(windowStart + reload.window - Date.now(), minWait, 0) + jitter;
			reload.timerId = setTimeout(() => {
				reload.timerId = null;
				if (reload.onlyMounted && !this.isVoteMounted(voteId) || this.#isAwaitedVersionApplied(voteId)) {
					return;
				}
				this.#snapshotRequests.set(voteId, reload.entityId);
				this.#loadRequestedSnapshots();
			}, wait);
		}

		// The own action or a read may have brought the announced state already: the card is not read for it.
		#isAwaitedVersionApplied(voteId) {
			const reload = this.#getSnapshotReload(voteId);
			if (reload.awaitedVersion === null) {
				return true;
			}
			const appliedVersion = this.store?.getters['vote/getRevision']?.(voteId)?.stateVersion;
			if (Number.isInteger(appliedVersion) && appliedVersion >= reload.awaitedVersion) {
				reload.awaitedVersion = null;
				return true;
			}
			return false;
		}
		#flushSnapshotRequests() {
			const requests = [...this.#snapshotRequests.entries()].filter(([voteId]) => {
				const reload = this.#getSnapshotReload(voteId);
				return !reload.onlyMounted || this.isVoteMounted(voteId);
			});
			this.#snapshotRequests.clear();
			for (let startIndex = 0; startIndex < requests.length; startIndex += VOTES_COUNT_TO_LOAD) {
				const batch = requests.slice(startIndex, startIndex + VOTES_COUNT_TO_LOAD);
				const voteIds = batch.map(([voteId]) => voteId);
				const readIds = voteIds.map(voteId => this.#startSnapshotRead(voteId));
				const onLoaded = isFailed => voteIds.forEach((voteId, index) => {
					this.#onSnapshotLoaded(voteId, readIds[index], isFailed);
				});
				this.emitAsync('loadVotes', {
					entityIds: batch.map(([, entityId]) => entityId),
					voteIds,
					isReload: true
				}).then(() => onLoaded(false), error => {
					console.error(error);
					onLoaded(true);
				}).catch(error => console.error(error));
			}
		}
		#startSnapshotRead(voteId) {
			const reload = this.#getSnapshotReload(voteId);
			reload.isLoading = true;
			reload.startedAt = Date.now();
			reload.readVersion = reload.awaitedVersion;
			reload.awaitedVersion = null;
			reload.hasReadSinceQuiet = true;
			reload.readId += 1;
			const readId = reload.readId;
			reload.readTimeoutId = setTimeout(() => this.#onSnapshotLoaded(voteId, readId, true), SNAPSHOT_READ_TIMEOUT_MS);
			return readId;
		}
		#onSnapshotLoaded(voteId, readId, isFailed = false) {
			const reload = this.#getSnapshotReload(voteId);
			if (!reload.isLoading || reload.readId !== readId) {
				return;
			}
			clearTimeout(reload.readTimeoutId);
			reload.readTimeoutId = null;
			reload.isLoading = false;
			const readVersion = reload.readVersion;
			reload.readVersion = null;
			if (isFailed || !this.#isReadVersionApplied(voteId, readVersion)) {
				this.#retrySnapshotRead(voteId, readVersion);
				return;
			}
			reload.retryCount = 0;

			// The pulls of the read time have waited for it already: the next read keeps only the pace of the window.
			this.#scheduleSnapshotReload(voteId, reload.startedAt);
		}

		// A read without a version cannot be checked, nor a card the store has no version for.
		#isReadVersionApplied(voteId, readVersion) {
			if (readVersion === null || readVersion === Infinity) {
				return true;
			}
			const appliedVersion = this.store?.getters['vote/getRevision']?.(voteId)?.stateVersion;
			return !Number.isInteger(appliedVersion) || appliedVersion >= readVersion;
		}
		#retrySnapshotRead(voteId, readVersion) {
			const reload = this.#getSnapshotReload(voteId);
			reload.window = SNAPSHOT_RELOAD_MAX_WINDOW_MS;
			if (readVersion !== null) {
				reload.awaitedVersion = Math.max(reload.awaitedVersion ?? -1, readVersion);
			}

			// The versions stay awaited: the next pull reads the poll for them too.
			if (reload.retryCount >= SNAPSHOT_READ_RETRY_LIMIT) {
				return;
			}
			const delay = SNAPSHOT_READ_RETRY_DELAY_MS * 2 ** reload.retryCount;
			reload.retryCount += 1;
			this.#scheduleSnapshotReload(voteId, Date.now(), delay);
		}
		createStore() {
			this.store = ui_vue3_vuex.createStore({
				modules: {
					vote: {
						namespaced: true,
						...vote_store_vote.VoteModel
					}
				}
			});
		}
		getStore() {
			return this.store;
		}
		startDeadlineTimer() {
			this.#deadlineCardsCount++;
			if (this.#deadlineCardsCount > 1) {
				return;
			}
			this.#updateNow();
			this.#deadlineTimerId = setInterval(() => this.#updateNow(), DEADLINE_TIMER_INTERVAL_MS);
		}
		stopDeadlineTimer() {
			if (this.#deadlineCardsCount === 0) {
				return;
			}
			this.#deadlineCardsCount--;
			if (this.#deadlineCardsCount > 0) {
				return;
			}
			clearInterval(this.#deadlineTimerId);
			this.#deadlineTimerId = null;
		}
		#updateNow() {
			this.store.dispatch('vote/setNow', Date.now());
		}
		initPull() {
			this.pullClient = BX.PULL;
			if (!this.pullClient) {
				return;
			}
			this.pullClient.subscribe(new vote_provider_pull.VotePullHandler({
				store: this.store,
				requestSnapshot: (entityId, voteId, stateVersion) => {
					this.markVoteSnapshotStale(entityId, voteId, stateVersion);
				},
				isCardMounted: voteId => this.isVoteMounted(voteId),
				markSnapshotStale: (entityId, voteId, stateVersion) => {
					this.markVoteSnapshotStale(entityId, voteId, stateVersion);
				}
			}));
		}
		static canCreateVoteInChat(currentChatType) {
			const availableChatTypes = [im_v2_const.ChatType.chat, im_v2_const.ChatType.open, im_v2_const.ChatType.general, im_v2_const.ChatType.call, im_v2_const.ChatType.crm, im_v2_const.ChatType.sonetGroup, im_v2_const.ChatType.calendar, im_v2_const.ChatType.tasks, im_v2_const.ChatType.mail, im_v2_const.ChatType.generalChannel, im_v2_const.ChatType.channel, im_v2_const.ChatType.openChannel, im_v2_const.ChatType.collab];
			return availableChatTypes.includes(currentChatType);
		}
	}

	exports.SNAPSHOT_READ_RETRY_DELAY_MS = SNAPSHOT_READ_RETRY_DELAY_MS;
	exports.SNAPSHOT_READ_RETRY_LIMIT = SNAPSHOT_READ_RETRY_LIMIT;
	exports.SNAPSHOT_READ_TIMEOUT_MS = SNAPSHOT_READ_TIMEOUT_MS;
	exports.SNAPSHOT_RELOAD_JITTER_SHARE = SNAPSHOT_RELOAD_JITTER_SHARE;
	exports.SNAPSHOT_RELOAD_MAX_WINDOW_MS = SNAPSHOT_RELOAD_MAX_WINDOW_MS;
	exports.SNAPSHOT_RELOAD_MIN_JITTER_MS = SNAPSHOT_RELOAD_MIN_JITTER_MS;
	exports.SNAPSHOT_RELOAD_QUIET_MS = SNAPSHOT_RELOAD_QUIET_MS;
	exports.SNAPSHOT_RELOAD_WINDOW_MS = SNAPSHOT_RELOAD_WINDOW_MS;
	exports.VoteApplication = VoteApplication;

})(this.BX.Vote = this.BX.Vote || {}, BX, BX.Event, BX.Vue3.Vuex, BX.Messenger.v2.Const, BX.Messenger.v2.Application, BX.Vote.Store, BX.Vote.Service);
//# sourceMappingURL=vote.bundle.js.map

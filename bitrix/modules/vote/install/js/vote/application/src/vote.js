import { Runtime } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { createStore, type Store } from 'ui.vue3.vuex';
import { ChatType } from 'im.v2.const';

import { Core } from 'im.v2.application.core';
import { VoteModel } from 'vote.store.vote';
import { VotePullHandler } from 'vote.provider.pull';

const VOTES_COUNT_TO_LOAD = 50;
const DEADLINE_TIMER_INTERVAL_MS = 10000;
// Each viewer reads a poll one read at a time: the pulls of the window share the read. While the pulls go on,
// every next read of the poll doubles the window up to its limit, so a busy poll costs a viewer one read
// in 8 s instead of one a second; only a quiet time longer than the widest window returns the window to 1 s.
// The random addition to the window, never shorter than its minimum, spreads the reads of the viewers
// who get the same pull at the same moment, the first pull after a quiet time too.
export const SNAPSHOT_RELOAD_WINDOW_MS = 1000;
export const SNAPSHOT_RELOAD_MAX_WINDOW_MS = 8000;
export const SNAPSHOT_RELOAD_QUIET_MS = 2 * SNAPSHOT_RELOAD_MAX_WINDOW_MS;
export const SNAPSHOT_RELOAD_JITTER_SHARE = 0.5;
export const SNAPSHOT_RELOAD_MIN_JITTER_MS = 2000;
// A read without an answer stops holding the poll, and the server gets the widest window before the next one;
// the service ends the request itself by the same time. A late answer is still ordered by the versions of the store.
export const SNAPSHOT_READ_TIMEOUT_MS = 30000;
// A read that has failed, timed out or brought a state older than its pulls is repeated for them a few times,
// each time after a doubled delay with the random addition of the widest window: a degraded server gets no storm.
export const SNAPSHOT_READ_RETRY_DELAY_MS = SNAPSHOT_RELOAD_MAX_WINDOW_MS;
export const SNAPSHOT_READ_RETRY_LIMIT = 3;

type SnapshotReload = {
	entityId: number,
	onlyMounted: boolean,
	// The highest state version asked for by the pulls since the last read has started; Infinity for a pull
	// without versions, null when nothing is asked for.
	awaitedVersion: number | null,
	isLoading: boolean,
	timerId: ?number,
	startedAt: number,
	readId: number,
	readTimeoutId: ?number,
	// The awaited version the read on the way has taken over; it returns to the poll if the read does not bring it.
	readVersion: number | null,
	retryCount: number,
	window: number,
	hasReadSinceQuiet: boolean,
	lastPullAt: number,
};

export class VoteApplication extends EventEmitter
{
	static instance: VoteApplication;
	store: Store;
	#visibleVotes: Array<number> = [];
	#mountedVotes: Map<number, Map<number, number>> = new Map();
	#shouldLoadVotes: boolean = true;
	#startIndexToLoadVotes: number = 0;
	#deadlineCardsCount: number = 0;
	#deadlineTimerId: ?number = null;
	#snapshotRequests: Map<number, number> = new Map();
	#snapshotReloads: Map<number, SnapshotReload> = new Map();
	#loadRequestedSnapshots: () => void = Runtime.debounce(() => this.#flushSnapshotRequests());

	static init(): VoteApplication
	{
		return VoteApplication.getInstance();
	}

	static getInstance(): VoteApplication
	{
		if (!VoteApplication.instance)
		{
			VoteApplication.instance = new VoteApplication();
		}

		return VoteApplication.instance;
	}

	constructor()
	{
		super();
		this.setEventNamespace('BX.VOTE.APPLICATION');
		this.createStore();
		this.initPull();
		this.#subscribeOnEvents();
	}

	#subscribeOnEvents(): void
	{
		EventEmitter.subscribe('vote-message-batch', this.#onMessageIsVisible.bind(this));
	}

	#onMessageIsVisible(event: BaseEvent): void
	{
		const { messageId } = event.getData();
		if (this.#visibleVotes.includes(messageId))
		{
			return;
		}

		this.#visibleVotes.push(messageId);
		if (!this.#shouldLoadVotes)
		{
			return;
		}

		Runtime.debounce(() => this.#prepareToLoadVotes())();
		this.#shouldLoadVotes = false;
	}

	handleLoadError(entityIds: Array<number>): void
	{
		this.#visibleVotes = this.#visibleVotes.filter((id) => !entityIds.includes(id));
		this.#startIndexToLoadVotes = 0;
	}

	#prepareToLoadVotes(): void
	{
		const entityIds = this.#visibleVotes.slice(this.#startIndexToLoadVotes, this.#visibleVotes.length);
		const requestCount = Math.ceil(entityIds.length / VOTES_COUNT_TO_LOAD);
		this.#startIndexToLoadVotes = this.#visibleVotes.length;
		this.#shouldLoadVotes = true;
		for (let i = 0; i < requestCount; i++)
		{
			const startIndex = i * VOTES_COUNT_TO_LOAD;
			const batchOfEntities = entityIds.slice(startIndex, Math.min(startIndex + VOTES_COUNT_TO_LOAD, entityIds.length));
			const voteIds = batchOfEntities.map((entityId) => {
				const { componentParams } = Core.getStore().getters['messages/getById'](entityId);

				return componentParams.id;
			});
			this.emit('loadVotes', { entityIds: batchOfEntities, voteIds });
		}
	}

	registerMountedVote(entityId: number, voteId: number): void
	{
		const id = Number(voteId);
		const entities = this.#mountedVotes.get(id) ?? new Map();
		entities.set(Number(entityId), (entities.get(Number(entityId)) ?? 0) + 1);
		this.#mountedVotes.set(id, entities);
		const reload = this.#snapshotReloads.get(id);
		if (reload && !reload.isLoading && reload.timerId === null && !this.#snapshotRequests.has(id))
		{
			reload.entityId = Number(entityId);
			reload.retryCount = 0;
			this.#scheduleSnapshotReload(id, Date.now());
		}
	}

	unregisterMountedVote(entityId: number, voteId: number): void
	{
		const id = Number(voteId);
		const entities = this.#mountedVotes.get(id);
		if (!entities)
		{
			return;
		}

		const count = entities.get(Number(entityId)) ?? 0;
		if (count > 1)
		{
			entities.set(Number(entityId), count - 1);
		}
		else
		{
			entities.delete(Number(entityId));
		}

		if (entities.size === 0)
		{
			this.#mountedVotes.delete(id);
		}
	}

	isVoteMounted(voteId: number): boolean
	{
		return this.#mountedVotes.has(Number(voteId));
	}

	markVoteSnapshotStale(entityId: number, voteId: number, stateVersion: ?number = null): void
	{
		this.#getSnapshotReload(Number(voteId)).onlyMounted = true;
		this.requestVoteSnapshot(entityId, voteId, stateVersion);
	}

	// The pulls of the window share one read of the card; the service loads it through the usual event.
	// A poll has one read on the way: the pulls that come meanwhile make one more read after it,
	// unless the read has already brought the state they announce.
	requestVoteSnapshot(entityId: number, voteId: number, stateVersion: ?number = null): void
	{
		const reload = this.#getSnapshotReload(Number(voteId));
		const now = Date.now();
		if (now - reload.lastPullAt >= SNAPSHOT_RELOAD_QUIET_MS)
		{
			reload.window = SNAPSHOT_RELOAD_WINDOW_MS;
			reload.hasReadSinceQuiet = false;
		}
		reload.lastPullAt = now;
		reload.entityId = Number(entityId);
		const version = Number.isInteger(stateVersion) && stateVersion >= 0 ? stateVersion : Infinity;
		reload.awaitedVersion = Math.max(reload.awaitedVersion ?? -1, version);
		const isWaiting = reload.isLoading || reload.timerId !== null || this.#snapshotRequests.has(Number(voteId));
		if (!isWaiting)
		{
			reload.retryCount = 0;
			this.#scheduleSnapshotReload(Number(voteId), now);
		}
	}

	#getSnapshotReload(voteId: number): SnapshotReload
	{
		let reload = this.#snapshotReloads.get(voteId);
		if (!reload)
		{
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
				lastPullAt: 0,
			};
			this.#snapshotReloads.set(voteId, reload);
		}

		return reload;
	}

	// The window counts from the first pull for an idle poll and from the start of the last read for a trailing one.
	#scheduleSnapshotReload(voteId: number, windowStart: number, minWait: number = 0): void
	{
		const reload = this.#getSnapshotReload(voteId);
		if ((reload.onlyMounted && !this.isVoteMounted(voteId)) || this.#isAwaitedVersionApplied(voteId))
		{
			return;
		}

		if (reload.hasReadSinceQuiet)
		{
			reload.window = Math.min(reload.window * 2, SNAPSHOT_RELOAD_MAX_WINDOW_MS);
		}
		const jitterRange = Math.max(reload.window * SNAPSHOT_RELOAD_JITTER_SHARE, SNAPSHOT_RELOAD_MIN_JITTER_MS);
		const jitter = Math.floor(Math.random() * jitterRange);
		const wait = Math.max(windowStart + reload.window - Date.now(), minWait, 0) + jitter;

		reload.timerId = setTimeout(() => {
			reload.timerId = null;
			if ((reload.onlyMounted && !this.isVoteMounted(voteId)) || this.#isAwaitedVersionApplied(voteId))
			{
				return;
			}

			this.#snapshotRequests.set(voteId, reload.entityId);
			this.#loadRequestedSnapshots();
		}, wait);
	}

	// The own action or a read may have brought the announced state already: the card is not read for it.
	#isAwaitedVersionApplied(voteId: number): boolean
	{
		const reload = this.#getSnapshotReload(voteId);
		if (reload.awaitedVersion === null)
		{
			return true;
		}

		const appliedVersion = this.store?.getters['vote/getRevision']?.(voteId)?.stateVersion;
		if (Number.isInteger(appliedVersion) && appliedVersion >= reload.awaitedVersion)
		{
			reload.awaitedVersion = null;

			return true;
		}

		return false;
	}

	#flushSnapshotRequests(): void
	{
		const requests = [...this.#snapshotRequests.entries()].filter(([voteId]) => {
			const reload = this.#getSnapshotReload(voteId);

			return !reload.onlyMounted || this.isVoteMounted(voteId);
		});
		this.#snapshotRequests.clear();
		for (let startIndex = 0; startIndex < requests.length; startIndex += VOTES_COUNT_TO_LOAD)
		{
			const batch = requests.slice(startIndex, startIndex + VOTES_COUNT_TO_LOAD);
			const voteIds = batch.map(([voteId]) => voteId);
			const readIds = voteIds.map((voteId) => this.#startSnapshotRead(voteId));
			const onLoaded = (isFailed: boolean) => voteIds.forEach((voteId, index) => {
				this.#onSnapshotLoaded(voteId, readIds[index], isFailed);
			});
			this.emitAsync('loadVotes', {
				entityIds: batch.map(([, entityId]) => entityId),
				voteIds,
				isReload: true,
			})
				.then(
					() => onLoaded(false),
					(error) => {
						console.error(error);
						onLoaded(true);
					},
				)
				.catch((error) => console.error(error))
			;
		}
	}

	#startSnapshotRead(voteId: number): number
	{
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

	#onSnapshotLoaded(voteId: number, readId: number, isFailed: boolean = false): void
	{
		const reload = this.#getSnapshotReload(voteId);
		if (!reload.isLoading || reload.readId !== readId)
		{
			return;
		}

		clearTimeout(reload.readTimeoutId);
		reload.readTimeoutId = null;
		reload.isLoading = false;
		const readVersion = reload.readVersion;
		reload.readVersion = null;
		if (isFailed || !this.#isReadVersionApplied(voteId, readVersion))
		{
			this.#retrySnapshotRead(voteId, readVersion);

			return;
		}

		reload.retryCount = 0;

		// The pulls of the read time have waited for it already: the next read keeps only the pace of the window.
		this.#scheduleSnapshotReload(voteId, reload.startedAt);
	}

	// A read without a version cannot be checked, nor a card the store has no version for.
	#isReadVersionApplied(voteId: number, readVersion: number | null): boolean
	{
		if (readVersion === null || readVersion === Infinity)
		{
			return true;
		}

		const appliedVersion = this.store?.getters['vote/getRevision']?.(voteId)?.stateVersion;

		return !Number.isInteger(appliedVersion) || appliedVersion >= readVersion;
	}

	#retrySnapshotRead(voteId: number, readVersion: number | null): void
	{
		const reload = this.#getSnapshotReload(voteId);
		reload.window = SNAPSHOT_RELOAD_MAX_WINDOW_MS;
		if (readVersion !== null)
		{
			reload.awaitedVersion = Math.max(reload.awaitedVersion ?? -1, readVersion);
		}

		// The versions stay awaited: the next pull reads the poll for them too.
		if (reload.retryCount >= SNAPSHOT_READ_RETRY_LIMIT)
		{
			return;
		}

		const delay = SNAPSHOT_READ_RETRY_DELAY_MS * (2 ** reload.retryCount);
		reload.retryCount += 1;
		this.#scheduleSnapshotReload(voteId, Date.now(), delay);
	}

	createStore(): void
	{
		this.store = createStore({
			modules: {
				vote: {
					namespaced: true,
					...VoteModel,
				},
			},
		});
	}

	getStore(): Store
	{
		return this.store;
	}

	startDeadlineTimer(): void
	{
		this.#deadlineCardsCount++;
		if (this.#deadlineCardsCount > 1)
		{
			return;
		}

		this.#updateNow();
		this.#deadlineTimerId = setInterval(() => this.#updateNow(), DEADLINE_TIMER_INTERVAL_MS);
	}

	stopDeadlineTimer(): void
	{
		if (this.#deadlineCardsCount === 0)
		{
			return;
		}

		this.#deadlineCardsCount--;
		if (this.#deadlineCardsCount > 0)
		{
			return;
		}

		clearInterval(this.#deadlineTimerId);
		this.#deadlineTimerId = null;
	}

	#updateNow(): void
	{
		this.store.dispatch('vote/setNow', Date.now());
	}

	initPull(): void
	{
		this.pullClient = BX.PULL;
		if (!this.pullClient)
		{
			return;
		}

		this.pullClient.subscribe(new VotePullHandler({
			store: this.store,
			requestSnapshot: (entityId: number, voteId: number, stateVersion: ?number) => {
				this.markVoteSnapshotStale(entityId, voteId, stateVersion);
			},
			isCardMounted: (voteId: number) => this.isVoteMounted(voteId),
			markSnapshotStale: (entityId: number, voteId: number, stateVersion: ?number) => {
				this.markVoteSnapshotStale(entityId, voteId, stateVersion);
			},
		}));
	}

	static canCreateVoteInChat(currentChatType: string): boolean
	{
		const availableChatTypes = [
			ChatType.chat,
			ChatType.open,
			ChatType.general,
			ChatType.call,
			ChatType.crm,
			ChatType.sonetGroup,
			ChatType.calendar,
			ChatType.tasks,
			ChatType.mail,
			ChatType.generalChannel,
			ChatType.channel,
			ChatType.openChannel,
			ChatType.collab,
		];

		return availableChatTypes.includes(currentChatType);
	}
}

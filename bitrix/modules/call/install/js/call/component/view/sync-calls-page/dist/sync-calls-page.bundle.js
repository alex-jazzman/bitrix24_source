/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
this.BX.Call.Component = this.BX.Call.Component || {};
(function (exports, ui_designTokens, ui_designTokens_air, ui_vue3, call_component_ui_avatar, call_component_ui_icon, ui_vue3_pinia) {
	'use strict';

	const CallOutcome = Object.freeze({
		Answered: 'answered',
		Missed: 'missed',
		Declined: 'declined',
		Completed: 'completed',
		NoAnswer: 'noAnswer'
	});

	const CallTimeFormatKey = 'callTimeFormat';

	const CopilotNameKey = 'copilotName';

	const ICON_SIZE = 14;
	const FollowUpMark = ui_vue3.defineComponent({
		name: 'CallSyncCallsRowAvatarFollowUpMark',
		components: {
			CallIcon: call_component_ui_icon.CallIcon
		},
		props: {
			testId: {
				type: String,
				required: true
			}
		},
		setup() {
			return {
				ICON_SIZE
			};
		},
		template: `
		<div class="call-sync-calls-row-avatar__follow-up" :data-testid="testId">
			<CallIcon icon="copilot" color="white" :size="ICON_SIZE"/>
		</div>
	`
	});

	const SILHOUETTE_ICON_SIZE = 24;
	const CallRowAvatar = ui_vue3.defineComponent({
		name: 'CallSyncCallsRowAvatar',
		components: {
			CallAvatar: call_component_ui_avatar.CallAvatar,
			CallIcon: call_component_ui_icon.CallIcon,
			FollowUpMark
		},
		props: {
			testId: {
				type: String,
				required: true
			},
			title: {
				type: String,
				required: true
			},
			avatar: {
				type: String,
				default: null
			},
			color: {
				type: String,
				default: null
			},
			hasFollowUp: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				SILHOUETTE_ICON_SIZE
			};
		},
		computed: {
			hasOwnLook() {
				return this.avatar !== null || this.color !== null;
			},
			followUpTestId() {
				return `${this.testId}-follow-up`;
			}
		},
		template: `
		<CallAvatar
			v-if="hasOwnLook"
			class="call-sync-calls-row-avatar"
			:test-id="testId"
			:label="title"
			:image="avatar"
			:color="color"
			aria-hidden="true"
		>
			<template v-if="hasFollowUp" #corner>
				<FollowUpMark :test-id="followUpTestId"/>
			</template>
		</CallAvatar>
		<div v-else class="call-sync-calls-row-avatar --empty" :data-testid="testId" aria-hidden="true">
			<CallIcon icon="person" color="gray" :size="SILHOUETTE_ICON_SIZE"/>
			<div v-if="hasFollowUp" class="call-sync-calls-row-avatar__corner">
				<FollowUpMark :test-id="followUpTestId"/>
			</div>
		</div>
	`
	});

	const SECONDS_IN_HOUR = 3600;
	const SECONDS_IN_MINUTE = 60;
	const FALLBACK_COPILOT_NAME = 'CoPilot';
	const OUTCOME_PHRASES = {
		[CallOutcome.Answered]: 'CALL_SYNC_CALLS_ROW_OUTCOME_ANSWERED',
		[CallOutcome.Missed]: 'CALL_SYNC_CALLS_ROW_OUTCOME_MISSED',
		[CallOutcome.Declined]: 'CALL_SYNC_CALLS_ROW_OUTCOME_DECLINED',
		[CallOutcome.Completed]: 'CALL_SYNC_CALLS_ROW_OUTCOME_COMPLETED',
		[CallOutcome.NoAnswer]: 'CALL_SYNC_CALLS_ROW_OUTCOME_NO_ANSWER'
	};
	const CallRow = ui_vue3.defineComponent({
		name: 'CallSyncCallsRow',
		components: {
			CallRowAvatar
		},
		inject: {
			loc: {
				default: () => key => key
			},
			timeFormat: {
				from: CallTimeFormatKey,
				default: () => () => ''
			},
			copilotName: {
				from: CopilotNameKey,
				default: ''
			}
		},
		props: {
			row: {
				type: Object,
				required: true
			}
		},
		computed: {
			testId() {
				return `call-sync-calls-row-${this.row.id}`;
			},
			avatarTestId() {
				return `call-sync-calls-row-avatar-${this.row.id}`;
			},
			titleTestId() {
				return `call-sync-calls-row-title-${this.row.id}`;
			},
			followUpTestId() {
				return `call-sync-calls-row-follow-up-${this.row.id}`;
			},
			captionTestId() {
				return `call-sync-calls-row-caption-${this.row.id}`;
			},
			timeTestId() {
				return `call-sync-calls-row-time-${this.row.id}`;
			},
			isMissed() {
				return this.row.outcome === CallOutcome.Missed;
			},
			outcomeLabel() {
				return this.getMessage(OUTCOME_PHRASES[this.row.outcome]);
			},
			durationLabel() {
				const duration = this.row.duration;
				if (duration === null || duration <= 0) {
					return '';
				}
				const hours = Math.floor(duration / SECONDS_IN_HOUR);
				const minutes = Math.floor(duration % SECONDS_IN_HOUR / SECONDS_IN_MINUTE);
				const seconds = duration % SECONDS_IN_MINUTE;
				const parts = [];
				if (hours > 0) {
					parts.push(this.getMessage('CALL_SYNC_CALLS_ROW_DURATION_HOURS', {
						'#VALUE#': String(hours)
					}));
				}
				if (minutes > 0) {
					parts.push(this.getMessage('CALL_SYNC_CALLS_ROW_DURATION_MINUTES', {
						'#VALUE#': String(minutes)
					}));
				}
				if (seconds > 0) {
					parts.push(this.getMessage('CALL_SYNC_CALLS_ROW_DURATION_SECONDS', {
						'#VALUE#': String(seconds)
					}));
				}
				return parts.join(' ');
			},
			followUpLabel() {
				const copilotName = this.copilotName || FALLBACK_COPILOT_NAME;
				return this.getMessage('CALL_SYNC_CALLS_ROW_FOLLOW_UP', {
					'#COPILOT_NAME#': copilotName
				});
			},
			timeLabel() {
				if (this.row.statusTime === null) {
					return '';
				}
				return this.timeFormat(this.row.statusTime);
			}
		},
		methods: {
			getMessage(messageId, replacements) {
				return this.loc(messageId, replacements);
			}
		},
		template: `
		<li class="call-sync-calls-row" :class="{ '--missed': isMissed }" :data-testid="testId">
			<CallRowAvatar
				:test-id="avatarTestId"
				:title="row.title"
				:avatar="row.avatar"
				:color="row.color"
				:has-follow-up="row.hasFollowUp"
			/>
			<div class="call-sync-calls-row__text">
				<span class="call-sync-calls-row__title" :data-testid="titleTestId">{{ row.title }}</span>
				<span v-if="row.hasFollowUp" class="call-sync-calls-row__follow-up" :data-testid="followUpTestId">
					{{ followUpLabel }}
				</span>
				<span class="call-sync-calls-row__caption" :data-testid="captionTestId">
					<span>{{ outcomeLabel }}</span>
					<template v-if="durationLabel">
						<span class="call-sync-calls-row__separator" aria-hidden="true"/>
						<span>{{ durationLabel }}</span>
					</template>
				</span>
			</div>
			<span v-if="timeLabel" class="call-sync-calls-row__time" :data-testid="timeTestId">{{ timeLabel }}</span>
		</li>
	`
	});

	const EmptyState = ui_vue3.defineComponent({
		name: 'CallSyncCallsEmptyState',
		inject: {
			loc: {
				default: () => key => key
			}
		},
		props: {
			title: {
				type: String,
				default: undefined
			},
			description: {
				type: String,
				default: undefined
			},
			testId: {
				type: String,
				default: 'call-sync-calls-empty-state'
			}
		},
		setup() {
			return {
				titleId: ui_vue3.useId()
			};
		},
		computed: {
			shownTitle() {
				return this.title ?? this.getMessage('CALL_SYNC_CALLS_EMPTY_STATE_TITLE');
			},
			shownDescription() {
				return this.description ?? this.getMessage('CALL_SYNC_CALLS_EMPTY_STATE_DESCRIPTION');
			}
		},
		methods: {
			getMessage(messageId) {
				return this.loc(messageId);
			}
		},
		template: `
		<div
			class="call-sync-calls-empty-state"
			:data-testid="testId"
			role="region"
			:aria-labelledby="titleId"
			tabindex="-1"
		>
			<div class="call-sync-calls-empty-state__content">
				<div class="call-sync-calls-empty-state__image"/>
				<p
					:id="titleId"
					class="call-sync-calls-empty-state__title"
					:data-testid="testId + '-title'"
				>{{ shownTitle }}</p>
				<p
					class="call-sync-calls-empty-state__description"
					:data-testid="testId + '-description'"
				>{{ shownDescription }}</p>
			</div>
		</div>
	`
	});

	const ListSkeleton = ui_vue3.defineComponent({
		name: 'CallSyncCallsListSkeleton',
		props: {
			testId: {
				type: String,
				required: true
			}
		},
		template: `
		<div class="call-sync-calls-list-skeleton" :data-testid="testId" aria-hidden="true"/>
	`
	});

	const SHARED_VOICE_BEAT_MS = 1600;
	const PHRASES_IN_FLIGHT = 3;
	const PHRASES_HELD = 2;
	function createAnnounceOutbox(options) {
		const beatMs = options.beatMs ?? SHARED_VOICE_BEAT_MS;
		const held = [];
		let owed = 0;
		let beat = null;
		function handOver(phrase) {
			owed += 1;
			options.speak(phrase);
			if (beat === null) {
				beat = setTimeout(onBeat, beatMs);
			}
		}
		function onBeat() {
			beat = null;
			owed -= 1;
			while (held.length > 0 && owed < PHRASES_IN_FLIGHT) {
				handOver(held.shift());
			}
			if (owed > 0 && beat === null) {
				beat = setTimeout(onBeat, beatMs);
			}
		}
		return {
			write(phrase) {
				if (held.length === 0 && owed < PHRASES_IN_FLIGHT) {
					handOver(phrase);
					return;
				}
				held.push(phrase);
				while (held.length > PHRASES_HELD) {
					held.shift();
				}
			},
			dropHeldPhrases() {
				held.length = 0;
			},
			destroy() {
				held.length = 0;
				owed = 0;
				if (beat !== null) {
					clearTimeout(beat);
					beat = null;
				}
			}
		};
	}

	const CallListFilter = {
		All: 'all',
		Incoming: 'incoming',
		Outgoing: 'outgoing',
		Missed: 'missed'
	};

	function appliedSearch(search) {
		return search.trim();
	}
	function isSameQuery(left, right) {
		return left.filter === right.filter && appliedSearch(left.search) === appliedSearch(right.search);
	}
	function isNarrowedQuery(query) {
		return query.filter !== CallListFilter.All || appliedSearch(query.search) !== '';
	}

	const PAGE_SIZE = 25;
	function isSameCursor(left, right) {
		return left.lastId === right.lastId && left.lastStatusTime === right.lastStatusTime;
	}
	function pageQueryOf(query, cursor) {
		return {
			filter: query.filter,
			search: query.search,
			cursor: cursor === null ? null : {
				...cursor
			},
			limit: PAGE_SIZE
		};
	}
	const useCallHistoryStore = ui_vue3_pinia.defineStore('call-history', {
		state: () => ({
			rows: [],
			cursor: null,
			hasMore: false,
			isLoading: false,
			hasAnswered: false,
			hasError: false,
			isLoadingNextPage: false,
			hasNextPageError: false,
			filter: CallListFilter.All,
			search: '',
			appliedQuery: null,
			loadedQuery: null,
			isReloading: false,
			hasReloadError: false,
			gateway: null
		}),
		getters: {
			canLoadNextPage: state => state.hasMore && state.cursor !== null && !state.isLoading && !state.isLoadingNextPage && !state.hasError
			&& !state.hasNextPageError
			&& !state.isReloading && !state.hasReloadError,
			isEmpty: state => state.hasAnswered && !state.hasError && state.rows.length === 0
		},
		actions: {
			setGateway(gateway) {
				this.gateway = ui_vue3.markRaw(gateway);
			},
			setFilter(filter) {
				this.filter = filter;
			},
			setSearch(search) {
				this.search = search;
			},
			async loadFirstPage() {
				const gateway = this.gateway;
				if (gateway === null) {
					return;
				}
				this.appliedQuery = {
					filter: this.filter,
					search: appliedSearch(this.search)
				};
				const query = this.appliedQuery;
				this.isReloading = false;
				this.hasReloadError = false;
				this.isLoading = true;
				this.hasError = false;
				this.hasNextPageError = false;
				try {
					const page = await gateway.fetchPage(pageQueryOf(query, null));
					if (this.appliedQuery !== query) {
						return;
					}
					this.rows = page.rows;
					this.cursor = page.cursor;
					this.hasMore = page.hasMore;
					this.hasAnswered = true;
					this.loadedQuery = query;
				} catch {
					if (this.appliedQuery !== query) {
						return;
					}
					this.rows = [];
					this.cursor = null;
					this.hasMore = false;
					this.hasError = true;
					this.loadedQuery = null;
				} finally {
					if (this.appliedQuery === query) {
						this.isLoading = false;
					}
				}
			},
			async retryFirstPage() {
				if (!this.hasError) {
					return;
				}
				await this.loadFirstPage();
			},
			async reloadList() {
				const snapshot = {
					filter: this.filter,
					search: appliedSearch(this.search)
				};
				const isRequestOnItsWay = this.isLoading || this.isReloading;
				const awaitedQuery = isRequestOnItsWay ? this.appliedQuery : this.loadedQuery;
				const hasRefusal = this.hasError || this.hasReloadError;
				if (!hasRefusal && awaitedQuery !== null && isSameQuery(snapshot, awaitedQuery)) {
					return;
				}
				if (this.loadedQuery === null) {
					await this.loadFirstPage();
					return;
				}
				const gateway = this.gateway;
				if (gateway === null) {
					return;
				}
				this.appliedQuery = snapshot;
				const query = this.appliedQuery;
				this.isLoading = false;
				this.isReloading = true;
				this.hasReloadError = false;
				this.hasNextPageError = false;
				try {
					const page = await gateway.fetchPage(pageQueryOf(query, null));
					if (this.appliedQuery !== query) {
						return;
					}
					this.rows = page.rows;
					this.cursor = page.cursor;
					this.hasMore = page.hasMore;
					this.hasAnswered = true;
					this.loadedQuery = query;
				} catch {
					if (this.appliedQuery !== query) {
						return;
					}
					this.hasReloadError = true;
				} finally {
					if (this.appliedQuery === query) {
						this.isReloading = false;
					}
				}
			},
			async loadNextPage() {
				const gateway = this.gateway;
				const cursor = this.cursor;
				const query = this.appliedQuery;
				if (!this.canLoadNextPage || gateway === null || cursor === null || query === null) {
					return;
				}
				this.isLoadingNextPage = true;
				try {
					const page = await gateway.fetchPage(pageQueryOf(query, cursor));
					if (this.appliedQuery !== query) {
						return;
					}
					const knownIds = new Set(this.rows.map(row => row.id));
					const newRows = page.rows.filter(row => !knownIds.has(row.id));
					const hasMoved = newRows.length > 0 && page.cursor !== null && !isSameCursor(page.cursor, cursor);
					this.rows = [...this.rows, ...newRows];
					this.cursor = page.cursor;
					this.hasMore = hasMoved && page.hasMore;
				} catch {
					if (this.appliedQuery !== query) {
						return;
					}
					this.hasNextPageError = true;
				} finally {
					this.isLoadingNextPage = false;
				}
			},
			async retryNextPage() {
				if (!this.hasNextPageError) {
					return;
				}
				this.hasNextPageError = false;
				await this.loadNextPage();
			}
		}
	});

	const ScreenReaderAnnouncerKey = 'screenReaderAnnouncer';

	function isNextPageThresholdReached(scrollTop, scrollHeight, clientHeight) {
		const bottomOfVisibleContent = scrollTop + clientHeight;
		const oneScreenBeforeTheEnd = scrollHeight - clientHeight;
		return bottomOfVisibleContent >= oneScreenBeforeTheEnd;
	}

	const ROW_HEIGHT = 75;
	const OVERSCAN_ROWS = 5;
	function createVirtualWindow(total, scrollTop, viewportHeight) {
		const size = Math.ceil(viewportHeight / ROW_HEIGHT) + 1 + 2 * OVERSCAN_ROWS;
		const lastStart = Math.max(0, total - size);
		const firstInSight = Math.floor(Math.max(0, scrollTop) / ROW_HEIGHT);
		const start = Math.min(lastStart, Math.max(0, firstInSight - OVERSCAN_ROWS));
		const end = Math.min(total, start + size);
		return {
			start,
			end,
			offsetTop: start * ROW_HEIGHT,
			offsetBottom: (total - end) * ROW_HEIGHT
		};
	}

	function useVirtualWindow(area, source) {
		const scrollTop = ui_vue3.ref(0);
		const viewportHeight = ui_vue3.ref(0);
		const bounds = ui_vue3.computed(() => createVirtualWindow(source().length, scrollTop.value, viewportHeight.value));
		const start = ui_vue3.computed(() => bounds.value.start);
		const end = ui_vue3.computed(() => bounds.value.end);
		const offsetTop = ui_vue3.computed(() => bounds.value.offsetTop);
		const offsetBottom = ui_vue3.computed(() => bounds.value.offsetBottom);
		function measure() {
			const node = area.value;
			if (node === null) {
				return;
			}
			scrollTop.value = node.scrollTop;
			viewportHeight.value = node.clientHeight;
		}
		const resizeObserver = new ResizeObserver(() => {
			measure();
		});
		ui_vue3.onMounted(() => {
			measure();
			if (area.value !== null) {
				resizeObserver.observe(area.value);
			}
		});
		ui_vue3.onBeforeUnmount(() => {
			resizeObserver.disconnect();
		});
		ui_vue3.watch(source, measure, {
			flush: 'post'
		});
		return {
			virtualWindow: ui_vue3.computed(() => ({
				rows: source().slice(start.value, end.value),
				start: start.value,
				offsetTop: offsetTop.value,
				offsetBottom: offsetBottom.value
			})),
			measureWindow: measure
		};
	}

	const ListLoad = {
		FirstPage: 'first-page',
		Reload: 'reload'
	};
	const NOTHING_FOUND_TEST_ID = 'call-sync-calls-nothing-found';
	function isFocusLost() {
		return document.activeElement === document.body;
	}
	const CallList = ui_vue3.defineComponent({
		name: 'CallSyncCallsList',
		components: {
			CallRow,
			EmptyState,
			ListSkeleton
		},
		inject: {
			loc: {
				default: () => key => key
			}
		},
		setup() {
			const announcer = ui_vue3.inject(ScreenReaderAnnouncerKey, null);
			const callHistoryStore = useCallHistoryStore();
			const area = ui_vue3.ref(null);
			const {
				virtualWindow,
				measureWindow
			} = useVirtualWindow(area, () => callHistoryStore.rows);
			return {
				callHistoryStore,
				area,
				virtualWindow,
				measureWindow,
				errorMessageId: ui_vue3.useId(),
				nextPageErrorMessageId: ui_vue3.useId(),
				reloadErrorMessageId: ui_vue3.useId(),
				announceOutbox: announcer === null ? null : createAnnounceOutbox({
					speak: phrase => {
						announcer.announce(phrase);
					}
				})
			};
		},
		data() {
			return {
				rowsBeforeNextPage: 0,
				queryOfNextPage: null
			};
		},
		computed: {
			rows() {
				return this.callHistoryStore.rows;
			},
			appliedQuery() {
				return this.callHistoryStore.appliedQuery;
			},
			listLoad() {
				if (this.callHistoryStore.isReloading) {
					return ListLoad.Reload;
				}
				const isWaitingForFirstAnswer = this.rows.length === 0 && !this.callHistoryStore.hasError && !this.callHistoryStore.hasAnswered;
				return isWaitingForFirstAnswer ? ListLoad.FirstPage : null;
			},
			showsSkeleton() {
				return this.listLoad !== null;
			},
			showsError() {
				return this.callHistoryStore.hasError;
			},
			showsEmptyState() {
				return this.callHistoryStore.isEmpty;
			},
			showsNothingFound() {
				const query = this.callHistoryStore.loadedQuery;
				return this.showsEmptyState && query !== null && isNarrowedQuery(query);
			},
			emptyStateProps() {
				if (!this.showsNothingFound) {
					return {};
				}
				return {
					title: this.getMessage('CALL_SYNC_CALLS_NOTHING_FOUND_TITLE'),
					description: this.getMessage('CALL_SYNC_CALLS_NOTHING_FOUND_DESCRIPTION'),
					testId: NOTHING_FOUND_TEST_ID
				};
			},
			emptyStateTitleId() {
				return this.showsNothingFound ? 'CALL_SYNC_CALLS_NOTHING_FOUND_TITLE' : 'CALL_SYNC_CALLS_EMPTY_STATE_TITLE';
			},
			showsReloadError() {
				return this.callHistoryStore.hasReloadError;
			},
			isLoadingNextPage() {
				return this.callHistoryStore.isLoadingNextPage;
			},
			showsNextPageSkeleton() {
				return this.isLoadingNextPage && !this.showsSkeleton;
			},
			showsNextPageError() {
				return this.callHistoryStore.hasNextPageError;
			},
			canLoadNextPage() {
				return this.callHistoryStore.canLoadNextPage;
			},
			isWorking() {
				return this.showsSkeleton || this.isLoadingNextPage;
			}
		},
		watch: {
			appliedQuery() {
				this.announceOutbox?.dropHeldPhrases();
			},
			isWorking: {
				handler(isWorking) {
					if (isWorking) {
						this.say('CALL_SYNC_CALLS_LIST_LOADING');
					}
				},
				immediate: true
			},
			listLoad(load, previousLoad) {
				if (load === ListLoad.Reload) {
					this.scrollAreaToTop();
					return;
				}
				if (load !== null) {
					return;
				}
				if (previousLoad === ListLoad.Reload) {
					this.sayReloadEnd();
					return;
				}
				this.sayFirstPageEnd();
			},
			isLoadingNextPage(isLoading) {
				if (isLoading) {
					this.rowsBeforeNextPage = this.rows.length;
					this.queryOfNextPage = this.appliedQuery;
					return;
				}
				if (this.showsNextPageError || this.appliedQuery !== this.queryOfNextPage) {
					return;
				}
				const appended = this.rows.length - this.rowsBeforeNextPage;
				if (appended > 0) {
					this.say('CALL_SYNC_CALLS_LIST_NEXT_PAGE_LOADED', {
						'#VALUE#': String(appended)
					});
					return;
				}
				this.say('CALL_SYNC_CALLS_LIST_LOADED');
			},
			canLoadNextPage(isOpen) {
				if (!isOpen) {
					return;
				}
				void this.$nextTick(() => {
					this.loadNextPageIfThresholdReached();
				});
			}
		},
		mounted() {
			void this.callHistoryStore.loadFirstPage();
		},
		beforeUnmount() {
			this.announceOutbox?.destroy();
		},
		methods: {
			getMessage(messageId, replacements) {
				return this.loc(messageId, replacements);
			},
			say(messageId, replacements) {
				this.announceOutbox?.write(this.getMessage(messageId, replacements));
			},
			sayFirstPageEnd() {
				if (this.showsError) {
					return;
				}
				this.say(this.showsEmptyState ? this.emptyStateTitleId : 'CALL_SYNC_CALLS_LIST_LOADED');
			},
			sayReloadEnd() {
				if (this.showsReloadError) {
					this.say('CALL_SYNC_CALLS_LIST_RELOAD_ERROR');
					return;
				}
				if (this.showsEmptyState) {
					this.say(this.emptyStateTitleId);
					return;
				}
				this.say('CALL_SYNC_CALLS_LIST_RELOADED', {
					'#VALUE#': String(this.rows.length)
				});
			},
			scrollAreaToTop() {
				const area = this.$refs.area;
				if (area === undefined) {
					return;
				}
				area.scrollTop = 0;
				this.measureWindow();
			},
			loadNextPageIfThresholdReached() {
				if (!this.callHistoryStore.canLoadNextPage) {
					return;
				}
				const area = this.$refs.area;
				if (area === undefined || !isNextPageThresholdReached(area.scrollTop, area.scrollHeight, area.clientHeight)) {
					return;
				}
				void this.callHistoryStore.loadNextPage();
			},
			async handleRetry() {
				const heldFocus = document.activeElement === this.$refs.retry;
				if (heldFocus) {
					this.focusArea();
				}
				await this.callHistoryStore.retryFirstPage();
				await this.$nextTick();
				if (!heldFocus || !this.isFocusLeftToList()) {
					return;
				}
				if (this.showsError) {
					this.$refs.retry?.focus();
					return;
				}
				this.focusAnswer();
			},
			async handleReloadRetry() {
				const heldFocus = document.activeElement === this.$refs.reloadRetry;
				if (heldFocus) {
					this.focusArea();
				}
				await this.callHistoryStore.reloadList();
				await this.$nextTick();
				if (!heldFocus || !this.isFocusLeftToList()) {
					return;
				}
				if (this.showsReloadError) {
					this.$refs.reloadRetry?.focus();
					return;
				}
				this.focusAnswer();
			},
			async handleNextPageRetry() {
				const heldFocus = document.activeElement === this.$refs.nextPageRetry;
				await this.callHistoryStore.retryNextPage();
				await this.$nextTick();
				if (!heldFocus || !isFocusLost()) {
					return;
				}
				if (this.showsNextPageError) {
					this.$refs.nextPageRetry?.focus();
					return;
				}
				this.focusArea();
			},
			focusAnswer() {
				if (this.showsEmptyState) {
					const emptyState = this.$refs.emptyState;
					emptyState?.$el?.focus();
					return;
				}
				this.focusArea();
			},
			focusArea() {
				this.$refs.area?.focus();
			},
			isFocusLeftToList() {
				return isFocusLost() || document.activeElement === this.$refs.area;
			}
		},
		template: `
		<div
			v-if="showsReloadError"
			class="call-sync-calls-reload-error"
			data-testid="call-sync-calls-reload-error"
		>
			<span :id="reloadErrorMessageId">{{ getMessage('CALL_SYNC_CALLS_LIST_RELOAD_ERROR') }}</span>
			<button
				ref="reloadRetry"
				type="button"
				class="call-sync-calls-reload-error__retry"
				data-testid="call-sync-calls-reload-retry"
				:aria-describedby="reloadErrorMessageId"
				@click="handleReloadRetry"
			>{{ getMessage('CALL_SYNC_CALLS_LIST_RETRY') }}</button>
		</div>
		<div
			ref="area"
			class="call-sync-calls-list"
			data-testid="call-sync-calls-list"
			tabindex="0"
			:aria-busy="isWorking ? 'true' : null"
			@scroll="measureWindow(); loadNextPageIfThresholdReached()"
		>
			<ListSkeleton
				v-if="showsSkeleton"
				class="call-sync-calls-list__skeleton"
				test-id="call-sync-calls-list-skeleton"
			/>
			<ul
				v-else-if="rows.length > 0"
				class="call-sync-calls-list__items"
				data-testid="call-sync-calls-list-items"
				role="list"
				:aria-label="getMessage('CALL_SYNC_CALLS_LIST_LABEL')"
				:style="{
					paddingTop: virtualWindow.offsetTop + 'px',
					paddingBottom: virtualWindow.offsetBottom + 'px',
				}"
			>
				<CallRow
					v-for="(row, index) in virtualWindow.rows"
					:key="row.id"
					:row="row"
					:aria-setsize="rows.length"
					:aria-posinset="virtualWindow.start + index + 1"
				/>
			</ul>
			<div
				v-else-if="showsError"
				class="call-sync-calls-list__error"
				data-testid="call-sync-calls-list-error"
				role="alert"
			>
				<span :id="errorMessageId">{{ getMessage('CALL_SYNC_CALLS_LIST_ERROR') }}</span>
				<button
					ref="retry"
					type="button"
					class="call-sync-calls-list__retry"
					data-testid="call-sync-calls-list-retry"
					:aria-describedby="errorMessageId"
					@click="handleRetry"
				>{{ getMessage('CALL_SYNC_CALLS_LIST_RETRY') }}</button>
			</div>
			<EmptyState v-else-if="showsEmptyState" ref="emptyState" v-bind="emptyStateProps"/>
			<ListSkeleton
				v-if="showsNextPageSkeleton"
				class="call-sync-calls-list__next-page-skeleton"
				test-id="call-sync-calls-list-next-page-skeleton"
			/>
			<div
				v-if="showsNextPageError"
				class="call-sync-calls-list__next-page-error"
				data-testid="call-sync-calls-list-next-page-error"
				role="alert"
			>
				<span :id="nextPageErrorMessageId">{{ getMessage('CALL_SYNC_CALLS_LIST_NEXT_PAGE_ERROR') }}</span>
				<button
					ref="nextPageRetry"
					type="button"
					class="call-sync-calls-list__retry"
					data-testid="call-sync-calls-list-next-page-retry"
					:aria-describedby="nextPageErrorMessageId"
					@click="handleNextPageRetry"
				>{{ getMessage('CALL_SYNC_CALLS_LIST_RETRY') }}</button>
			</div>
		</div>
	`
	});

	const ITEM_VALUES = [CallListFilter.All, CallListFilter.Outgoing, CallListFilter.Incoming, CallListFilter.Missed];
	const FILTER_PHRASES = {
		[CallListFilter.All]: 'CALL_SYNC_CALLS_FILTER_ALL',
		[CallListFilter.Outgoing]: 'CALL_SYNC_CALLS_FILTER_OUTGOING',
		[CallListFilter.Incoming]: 'CALL_SYNC_CALLS_FILTER_INCOMING',
		[CallListFilter.Missed]: 'CALL_SYNC_CALLS_FILTER_MISSED'
	};
	const CHECK_ICON_SIZE = 18;
	const FilterMenu = ui_vue3.defineComponent({
		name: 'CallSyncCallsFilterMenu',
		components: {
			CallIcon: call_component_ui_icon.CallIcon
		},
		inject: {
			loc: {
				default: () => key => key
			}
		},
		props: {
			value: {
				type: String,
				required: true
			},
			menuId: {
				type: String,
				required: true
			}
		},
		emits: ['select', 'close'],
		setup() {
			return {
				CHECK_ICON_SIZE
			};
		},
		computed: {
			getMessage() {
				return this.loc;
			},
			items() {
				return ITEM_VALUES.map(value => ({
					value,
					label: this.getMessage(FILTER_PHRASES[value]),
					testId: `call-sync-calls-filter-menu-item-${value}`
				}));
			}
		},
		methods: {
			itemButtons() {
				const root = this.$el;
				if (root === null) {
					return [];
				}
				return [...root.querySelectorAll('button')];
			},
			focusItemAt(index) {
				this.itemButtons()[index]?.focus();
			},
			focusSelected() {
				const index = this.items.findIndex(item => item.value === this.value);
				this.focusItemAt(index === -1 ? 0 : index);
			},
			focusFirst() {
				this.focusItemAt(0);
			},
			focusLast() {
				this.focusItemAt(this.items.length - 1);
			},
			moveFocus(event, step) {
				const buttons = this.itemButtons();
				const target = event.target;
				if (buttons.length === 0 || target === null) {
					return;
				}
				const current = buttons.findIndex(button => button.contains(target));
				if (current === -1) {
					return;
				}
				buttons[(current + step + buttons.length) % buttons.length].focus();
			},
			emitClose(reason) {
				this.$emit('close', reason);
			},
			handleSelect(value) {
				this.$emit('select', value);
				this.emitClose('select');
			},
			handleEscape(event) {
				event.stopPropagation();
				this.emitClose('escape');
			}
		},
		template: `
		<div
			:id="menuId"
			class="call-sync-calls-filter-menu"
			data-testid="call-sync-calls-filter-menu"
			role="menu"
			aria-orientation="vertical"
			:aria-label="getMessage('CALL_SYNC_CALLS_FILTER_BUTTON_ARIA')"
			@keydown.down.prevent="moveFocus($event, 1)"
			@keydown.up.prevent="moveFocus($event, -1)"
			@keydown.home.prevent="focusFirst"
			@keydown.end.prevent="focusLast"
			@keydown.esc="handleEscape"
		>
			<div
				class="call-sync-calls-filter-menu__group"
				data-testid="call-sync-calls-filter-menu-group"
				role="group"
			>
				<button
					v-for="item in items"
					:key="item.value"
					type="button"
					class="call-sync-calls-filter-menu__item"
					:data-testid="item.testId"
					role="menuitemradio"
					:aria-checked="item.value === value ? 'true' : 'false'"
					tabindex="-1"
					@click="handleSelect(item.value)"
				>
					<span class="call-sync-calls-filter-menu__label">{{ item.label }}</span>
					<CallIcon
						v-if="item.value === value"
						class="call-sync-calls-filter-menu__check"
						icon="check"
						color="black"
						:size="CHECK_ICON_SIZE"
					/>
				</button>
			</div>
		</div>
	`
	});

	const FOCUS_RETURNING_REASONS = new Set(['escape', 'select']);
	const CLEAR_ICON_SIZE = 18;
	const SEARCH_RELOAD_DELAY = 300;
	const SEARCH_MAX_LENGTH = 255;
	const CallListHeader = ui_vue3.defineComponent({
		name: 'CallSyncCallsListHeader',
		components: {
			CallIcon: call_component_ui_icon.CallIcon,
			FilterMenu
		},
		inject: {
			loc: {
				default: () => key => key
			}
		},
		setup() {
			return {
				callHistoryStore: useCallHistoryStore(),
				menuId: ui_vue3.useId(),
				CLEAR_ICON_SIZE,
				SEARCH_MAX_LENGTH
			};
		},
		data() {
			return {
				isMenuOpen: false,
				reloadTimerId: null
			};
		},
		computed: {
			getMessage() {
				return this.loc;
			},
			filter() {
				return this.callHistoryStore.filter;
			},
			isFiltered() {
				return this.filter !== CallListFilter.All;
			},
			search() {
				return this.callHistoryStore.search;
			},
			isReloading() {
				return this.callHistoryStore.isReloading;
			},
			filterButtonLabel() {
				return this.getMessage('CALL_SYNC_CALLS_FILTER_BUTTON_VALUE_ARIA', {
					'#VALUE#': this.getMessage(FILTER_PHRASES[this.filter])
				});
			}
		},
		mounted() {
			document.addEventListener('pointerdown', this.handleDocumentPointerDown);
		},
		beforeUnmount() {
			document.removeEventListener('pointerdown', this.handleDocumentPointerDown);
			this.stopReloadTimer();
		},
		methods: {
			toggleMenu(event) {
				if (this.isMenuOpen) {
					this.isMenuOpen = false;
					return;
				}
				if (event.detail === 0) {
					void this.openMenuOnSelected();
					return;
				}
				this.isMenuOpen = true;
			},
			handleButtonEscape(event) {
				if (!this.isMenuOpen) {
					return;
				}
				event.stopPropagation();
				this.handleClose('escape');
			},
			async openMenuOnSelected() {
				this.isMenuOpen = true;
				await this.$nextTick();
				const menu = this.$refs.menu;
				menu?.focusSelected();
			},
			async openMenuOnLast() {
				this.isMenuOpen = true;
				await this.$nextTick();
				const menu = this.$refs.menu;
				menu?.focusLast();
			},
			handleSelect(value) {
				this.callHistoryStore.setFilter(value);
				this.reloadListNow();
			},
			handleClose(reason) {
				this.isMenuOpen = false;
				if (!FOCUS_RETURNING_REASONS.has(reason)) {
					return;
				}
				const button = this.$refs.filterButton;
				button?.focus();
			},
			handleSearchInput(event) {
				const field = event.target;
				this.callHistoryStore.setSearch(field.value);
				this.scheduleReload();
			},
			clearSearch() {
				this.callHistoryStore.setSearch('');
				const field = this.$refs.searchField;
				field?.focus();
				this.reloadListNow();
			},
			handleSearchEscape(event) {
				if (this.search === '') {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				this.clearSearch();
			},
			scheduleReload() {
				this.stopReloadTimer();
				this.reloadTimerId = setTimeout(() => {
					this.reloadTimerId = null;
					void this.callHistoryStore.reloadList();
				}, SEARCH_RELOAD_DELAY);
			},
			reloadListNow() {
				this.stopReloadTimer();
				void this.callHistoryStore.reloadList();
			},
			stopReloadTimer() {
				if (this.reloadTimerId === null) {
					return;
				}
				clearTimeout(this.reloadTimerId);
				this.reloadTimerId = null;
			},
			handleDocumentPointerDown(event) {
				if (!this.isMenuOpen) {
					return;
				}
				const target = event.target;
				if (target !== null && this.staysWithMenu(target)) {
					return;
				}
				this.handleClose('outside');
			},
			handleFocusOut(event) {
				if (!this.isMenuOpen) {
					return;
				}
				const next = event.relatedTarget;
				if (next !== null && this.staysWithMenu(next)) {
					return;
				}
				this.handleClose('tab');
			},
			staysWithMenu(node) {
				const button = this.$refs.filterButton;
				if (button && button.contains(node)) {
					return true;
				}
				const menu = this.$refs.menu;
				return menu !== undefined && menu.$el.contains(node);
			}
		},
		template: `
		<div
			class="call-sync-calls-list-header"
			data-testid="call-sync-calls-list-header"
			@focusout="handleFocusOut"
		>
			<button
				ref="filterButton"
				type="button"
				class="call-sync-calls-list-header__filter-button"
				:class="{ '--open': isMenuOpen, '--filtered': isFiltered }"
				data-testid="call-sync-calls-list-header-filter-button"
				aria-haspopup="menu"
				:aria-expanded="isMenuOpen ? 'true' : 'false'"
				:aria-controls="isMenuOpen ? menuId : null"
				:aria-label="filterButtonLabel"
				@click="toggleMenu"
				@keydown.down.prevent="openMenuOnSelected"
				@keydown.up.prevent="openMenuOnLast"
				@keydown.esc="handleButtonEscape"
			>
				<span class="call-sync-calls-list-header__filter-icon" aria-hidden="true"></span>
			</button>
			<FilterMenu
				v-if="isMenuOpen"
				ref="menu"
				:menu-id="menuId"
				:value="filter"
				@select="handleSelect"
				@close="handleClose"
			/>
			<div class="call-sync-calls-list-header__search">
				<label
					class="call-sync-calls-list-header__search-area"
					:class="{ '--busy': isReloading }"
					data-testid="call-sync-calls-list-header-search-area"
				>
					<input
						ref="searchField"
						type="search"
						class="call-sync-calls-list-header__search-field"
						data-testid="call-sync-calls-list-header-search"
						:maxlength="SEARCH_MAX_LENGTH"
						:placeholder="getMessage('CALL_SYNC_CALLS_SEARCH_PLACEHOLDER')"
						:aria-label="getMessage('CALL_SYNC_CALLS_SEARCH_LABEL_ARIA')"
						:value="search"
						@input="handleSearchInput"
						@keydown.esc="handleSearchEscape"
					>
				</label>
				<button
					v-if="search !== ''"
					type="button"
					class="call-sync-calls-list-header__search-clear"
					data-testid="call-sync-calls-list-header-search-clear"
					:aria-label="getMessage('CALL_SYNC_CALLS_SEARCH_CLEAR_ARIA')"
					@click="clearSearch"
				>
					<CallIcon icon="cross" :size="CLEAR_ICON_SIZE"/>
				</button>
			</div>
		</div>
	`
	});

	const ACCENT_START = '#BRAND_ACCENT_START#';
	const ACCENT_END = '#BRAND_ACCENT_END#';
	function splitBrandAccent(phrase) {
		const startParts = phrase.split(ACCENT_START);
		if (startParts.length !== 2) {
			return null;
		}
		const [before, rest] = startParts;
		const endParts = rest.split(ACCENT_END);
		if (endParts.length !== 2 || before.includes(ACCENT_END)) {
			return null;
		}
		const [accent, after] = endParts;
		return {
			before,
			accent,
			after
		};
	}
	function stripBrandAccentMarkers(phrase) {
		return phrase.split(ACCENT_START).join('').split(ACCENT_END).join('');
	}

	const FEATURE_PHRASES = {
		simple: 'CALL_SYNC_CALLS_PROMO_FEATURE_SIMPLE',
		secure: 'CALL_SYNC_CALLS_PROMO_FEATURE_SECURE',
		ai: 'CALL_SYNC_CALLS_PROMO_FEATURE_AI',
		team: 'CALL_SYNC_CALLS_PROMO_FEATURE_TEAM'
	};
	const Promo = ui_vue3.defineComponent({
		name: 'CallSyncCallsPromo',
		inject: {
			loc: {
				default: () => key => key
			}
		},
		setup() {
			return {
				titleId: ui_vue3.useId()
			};
		},
		computed: {
			titlePhrase() {
				return this.getMessage('CALL_SYNC_CALLS_PROMO_TITLE');
			},
			titleParts() {
				return splitBrandAccent(this.titlePhrase);
			},
			plainTitle() {
				return stripBrandAccentMarkers(this.titlePhrase);
			},
			features() {
				return Object.entries(FEATURE_PHRASES).map(([id, phrase]) => {
					return {
						id,
						text: this.getMessage(phrase)
					};
				});
			}
		},
		methods: {
			getMessage(messageId) {
				return this.loc(messageId);
			}
		},
		template: `
		<div
			class="call-sync-calls-promo"
			data-testid="call-sync-calls-promo"
			tabindex="0"
			role="region"
			:aria-labelledby="titleId"
		>
			<div class="call-sync-calls-promo__content">
				<h2 :id="titleId" class="call-sync-calls-promo__title" data-testid="call-sync-calls-promo-title">
					<template v-if="titleParts">{{ titleParts.before }}<span
						class="call-sync-calls-promo__brand"
						data-testid="call-sync-calls-promo-brand"
					>{{ titleParts.accent }}</span>{{ titleParts.after }}</template>
					<template v-else>{{ plainTitle }}</template>
				</h2>
				<div class="call-sync-calls-promo__body">
					<ul class="call-sync-calls-promo__features" data-testid="call-sync-calls-promo-features">
						<li
							v-for="feature in features"
							:key="feature.id"
							class="call-sync-calls-promo-feature"
							:data-testid="'call-sync-calls-promo-feature-' + feature.id"
						>
							<span class="call-sync-calls-promo-feature__icon" :class="'--' + feature.id"></span>
							<span class="call-sync-calls-promo-feature__text">{{ feature.text }}</span>
						</li>
					</ul>
					<div
						class="call-sync-calls-promo__illustration"
						data-testid="call-sync-calls-promo-illustration"
					></div>
				</div>
			</div>
		</div>
	`
	});

	const SyncCallsPage = ui_vue3.defineComponent({
		name: 'CallSyncCallsPage',
		components: {
			CallList,
			CallListHeader,
			Promo
		},
		inject: {
			loc: {
				default: () => key => key
			}
		},
		props: {
			pageTitle: {
				type: String,
				required: true
			}
		},
		methods: {
			getMessage(messageId) {
				return this.loc(messageId);
			}
		},
		template: `
		<div class="call-sync-calls-layout" data-testid="call-sync-calls-layout">
			<h1 class="call-sync-calls-layout__title" data-testid="call-sync-calls-layout-title">{{ pageTitle }}</h1>
			<section
				class="call-sync-calls-layout__column --list --ui-context-content-light"
				data-testid="call-sync-calls-list-column"
				:aria-label="getMessage('CALL_SYNC_CALLS_LIST_COLUMN_ARIA')"
			>
				<CallListHeader/>
				<CallList/>
			</section>
			<section
				class="call-sync-calls-layout__column --detail --ui-context-content-light"
				data-testid="call-sync-calls-detail-column"
				:aria-label="getMessage('CALL_SYNC_CALLS_DETAIL_COLUMN_ARIA')"
			>
				<slot name="detail">
					<Promo/>
				</slot>
			</section>
		</div>
	`
	});

	exports.CallList = CallList;
	exports.CallListFilter = CallListFilter;
	exports.CallOutcome = CallOutcome;
	exports.CallTimeFormatKey = CallTimeFormatKey;
	exports.CopilotNameKey = CopilotNameKey;
	exports.ScreenReaderAnnouncerKey = ScreenReaderAnnouncerKey;
	exports.SyncCallsPage = SyncCallsPage;
	exports.useCallHistoryStore = useCallHistoryStore;

})(this.BX.Call.Component.View = this.BX.Call.Component.View || {}, window, window, BX.Vue3, BX.Call.Component.Ui, BX.Call.Component.Ui, BX.Vue3.Pinia);
//# sourceMappingURL=sync-calls-page.bundle.js.map

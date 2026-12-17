// Root component of the result screen. Mounted fresh into the slider on every open
// (`application/result-slider`, `cacheable: false`) — there is no caching of pages between
// openings, the server checks the page's current records and rights on every read.
//
// Two independent pagination mechanisms meet on this screen and must never be confused: this
// component pages the *list of groups* (`limit` 10, the tuple cursor and `hasMore` from `getResult`).
// Each `GroupCard` separately pages its *own members* (`afterEntityId`, `hasMoreItems`/`hasMore` from
// `getGroupItems`). Different actions, different buttons, different state — "Показать ещё" here
// never touches an expanded card's contents, and vice versa.
import { Alert } from 'ui.system.alert.vue';
import { AlertDesign } from 'ui.system.alert';
import { BLine } from 'ui.system.skeleton.vue';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { HeadlineXs, TextSm } from 'ui.system.typography.vue';
import { defineComponent } from 'vue';
import { EventEmitter } from 'main.core.events';
import { Type } from 'main.core';

import { type RunStateValue } from '../../const/run-state';
import { GroupCard, type GroupCardState } from '../group-card/group-card';
import { ResultNotes } from '../result-notes/result-notes';
import { loadResult } from '../../feature/load-result/load-result';
import type { RefreshGroupOutcome } from '../../feature/dismiss-item/dismiss-item';
import type { GetResultResponse } from '../../feature/load-result/load-result';
import type { ResultGroup } from '../../types';
import './result-list.css';

const RESULT_PAGE_LIMIT = 10;
const RESULT_RENDER_LIMIT = 10;
const BATCH_MERGE_COMPLETE_EVENT = 'BX.Crm.BatchMergeManager:onComplete';

type ResultListStatus = 'loading' | 'error' | 'expired' | 'ready';

type GroupPageCursor = {
	afterGroupId: number,
	afterGroupOrderId: number,
	nextGroupId: number | null,
	nextGroupOrderId: number | null,
	hasMore: boolean,
	startIndex: number,
	endIndex: number,
};

type ResultListData = {
	status: ResultListStatus,
	errorMessage: string,
	loadMoreErrorMessage: string,
	groupRefreshErrorMessage: string,
	groups: ResultGroup[],
	nextGroupId: number | null,
	nextGroupOrderId: number | null,
	hasMore: boolean,
	totalGroups: number,
	runState: RunStateValue | null,
	autoMerge: boolean | undefined,
	skippedBuckets: number,
	resultIncomplete: boolean,
	incompleteBuckets: number,
	mergeLimit: number,
	mergerUrl: string,
	isLoadingMore: boolean,
	dismissInProgress: boolean,
	pendingGroupUpdates: number,
	// Bumped on every `fetchPage()` call and compared against on return — a page requested before
	// a later reload/reread (a merge or dismiss firing `handleGroupsChanged()` while a "Показать
	// ещё" request is still in flight) can still land after it; applying it then would overwrite
	// the fresher page and drag `nextGroupId` back.
	fetchGeneration: number,
	groupPage: number,
	groupPagesLoaded: number,
	groupPageCursors: GroupPageCursor[],
	cardStates: Record<number, GroupCardState>,
};

export const ResultList = defineComponent({
	name: 'CrmDuplicateSearchResultList',

	components: {
		Alert,
		BLine,
		UiButton,
		HeadlineXs,
		TextSm,
		GroupCard,
		ResultNotes,
	},

	props: {
		runId: {
			type: Number,
			required: true,
		},
		entityTypeId: {
			type: Number,
			required: true,
		},
		gridId: {
			type: String,
			required: true,
		},
	},

	emits: ['restartSearch', 'restricted'],

	setup()
	{
		return {
			retryButtonStyle: AirButtonStyle.OUTLINE_NO_ACCENT,
			moreButtonStyle: AirButtonStyle.OUTLINE_NO_ACCENT,
			restartButtonStyle: AirButtonStyle.PLAIN_ACCENT,
			buttonSize: ButtonSize.SMALL,
			errorAlertDesign: AlertDesign.tintedAlert,
			skeletonRows: [0, 1, 2],
		};
	},

	data(): ResultListData
	{
		return {
			status: 'loading',
			errorMessage: '',
			loadMoreErrorMessage: '',
			groupRefreshErrorMessage: '',
			groups: [],
			nextGroupId: null,
			nextGroupOrderId: null,
			hasMore: false,
			totalGroups: 0,
			runState: null,
			autoMerge: undefined,
			skippedBuckets: 0,
			resultIncomplete: false,
			incompleteBuckets: 0,
			mergeLimit: 0,
			mergerUrl: '',
			isLoadingMore: false,
			dismissInProgress: false,
			pendingGroupUpdates: 0,
			fetchGeneration: 0,
			groupPage: 0,
			groupPagesLoaded: 0,
			groupPageCursors: [{
				afterGroupId: 0,
				afterGroupOrderId: 0,
				nextGroupId: null,
				nextGroupOrderId: null,
				hasMore: false,
				startIndex: 0,
				endIndex: 0,
			}],
			cardStates: {},
		};
	},

	computed: {
		/** Stale anchors remain visible even after their last visible member is detached. */
		visibleGroups(): ResultGroup[]
		{
			return this.groups
				.filter((group: ResultGroup): boolean => group.isStale || group.totalItems > 1)
				.slice(this.groupPage * RESULT_RENDER_LIMIT, (this.groupPage + 1) * RESULT_RENDER_LIMIT);
		},

		hasMoreVisibleGroups(): boolean
		{
			return this.groups.filter((group: ResultGroup): boolean => group.isStale || group.totalItems > 1).length
				> (this.groupPage + 1) * RESULT_RENDER_LIMIT;
		},

		/** Driven by `totalGroups` — the same server count the header shows — not by the
		 * client-filtered `visibleGroups`: a degenerate group reaching the client is itself a
		 * contract violation, and letting that violation flip this to `true` produced exactly the
		 * contradiction found on a live portal — a header reading "Найдено групп: N" over a body
		 * reading "Дубликаты не найдены". The header never invents its own numbers — this agrees
		 * with it instead of second-guessing it. */
		isEmpty(): boolean
		{
			return this.status === 'ready' && this.totalGroups === 0 && !this.hasMore;
		},

		emptyMessageKey(): string
		{
			return this.resultIncomplete
				? 'CRM_DUPLICATE_SEARCH_RESULT_EMPTY_INCOMPLETE'
				: 'CRM_DUPLICATE_SEARCH_RESULT_EMPTY';
		},
	},

	mounted(): void
	{
		EventEmitter.subscribe(BATCH_MERGE_COMPLETE_EVENT, this.handleBatchMergeComplete, { compatMode: true });

		void this.loadFirstPage();
	},

	beforeUnmount(): void
	{
		EventEmitter.unsubscribe(BATCH_MERGE_COMPLETE_EVENT, this.handleBatchMergeComplete);
	},

	methods: {
		async loadFirstPage(): Promise<void>
		{
			this.status = 'loading';
			this.errorMessage = '';
			this.loadMoreErrorMessage = '';
			this.isLoadingMore = false;

			await this.fetchPage(0, 0, false);
		},

		async loadMore(): Promise<void>
		{
			if (
				this.isLoadingMore
				|| this.dismissInProgress
				|| !this.hasMore
				|| this.nextGroupId === null
				|| this.nextGroupOrderId === null
			)
			{
				return;
			}

			this.isLoadingMore = true;
			this.loadMoreErrorMessage = '';
			const request = this.fetchPage(this.nextGroupId, this.nextGroupOrderId, true);
			const generation = this.fetchGeneration;
			await request;
			if (generation === this.fetchGeneration)
			{
				this.isLoadingMore = false;
			}
		},

		showMoreGroups(): void
		{
			if (!this.dismissInProgress)
			{
				this.groupPage += 1;
			}
		},

		showPreviousGroups(): void
		{
			if (!this.dismissInProgress)
			{
				this.groupPage = Math.max(0, this.groupPage - 1);
			}
		},

		saveCardState(groupId: number, state: GroupCardState): void
		{
			if (this.status === 'ready' && this.groups.some((group: ResultGroup): boolean => group.groupId === groupId))
			{
				this.cardStates[groupId] = state;
			}
		},

		async fetchPage(
			afterGroupId: number,
			afterGroupOrderId: number,
			append: boolean,
			replacePageIndex?: number,
		): Promise<void>
		{
			const generation = ++this.fetchGeneration;

			const outcome = await loadResult(this.runId, afterGroupId, afterGroupOrderId, RESULT_PAGE_LIMIT);

			// Superseded by a later `fetchPage()` call (typically `loadFirstPage()` reacting to a
			// merge or dismiss while this one — usually a "Показать ещё" — was still in flight):
			// applying a stale response now would overwrite the fresher page it raced with.
			if (generation !== this.fetchGeneration)
			{
				return;
			}

			switch (outcome.type)
			{
				case 'success':
					this.applyPage(outcome.result, append, afterGroupId, afterGroupOrderId, replacePageIndex);
					this.status = 'ready';
					break;

				case 'expired':
					this.status = 'expired';
					break;

				case 'restricted':
					this.$emit('restricted', outcome.message);
					break;

				default:
					// A failed load-more must not erase the page already on screen — only a failed
					// first/whole-page load does that. Same split `component/group-card`'s own
					// `handleLoadMore()` already makes for its members.
					if (append)
					{
						this.loadMoreErrorMessage = outcome.message;
					}
					else
					{
						this.status = 'error';
						this.errorMessage = outcome.message;
					}
			}
		},

		applyResultMetadata(result: GetResultResponse): void
		{
			this.runState = result.state;
			this.autoMerge = result.autoMerge;
			this.skippedBuckets = result.skippedBuckets;
			this.resultIncomplete = result.resultIncomplete ?? result.skippedBuckets > 0;
			this.incompleteBuckets = result.incompleteBuckets ?? result.skippedBuckets;
		},

		applyPage(
			result: GetResultResponse,
			append: boolean,
			afterGroupId: number,
			afterGroupOrderId: number,
			replacePageIndex?: number,
		): void
		{
			if (replacePageIndex !== undefined)
			{
				const pageCursor = this.groupPageCursors[replacePageIndex];
				const pageStart = pageCursor?.startIndex ?? 0;
				const pageEnd = pageCursor?.endIndex ?? pageStart;
				const pageSizeDelta = result.groups.length - (pageEnd - pageStart);
				this.groups = [
					...this.groups.slice(0, pageStart),
					...result.groups,
					...this.groups.slice(pageEnd),
				];
				this.groupPageCursors = this.groupPageCursors.map((cursor: GroupPageCursor, index: number) => {
					if (index === replacePageIndex)
					{
						return {
							...cursor,
							afterGroupId,
							afterGroupOrderId,
							nextGroupId: result.nextGroupId,
							nextGroupOrderId: result.nextGroupOrderId,
							hasMore: result.hasMore,
							endIndex: pageStart + result.groups.length,
						};
					}

					if (index > replacePageIndex)
					{
						return {
							...cursor,
							...(index === replacePageIndex + 1 && {
								afterGroupId: result.nextGroupId ?? cursor.afterGroupId,
								afterGroupOrderId: result.nextGroupOrderId ?? cursor.afterGroupOrderId,
							}),
							startIndex: cursor.startIndex + pageSizeDelta,
							endIndex: cursor.endIndex + pageSizeDelta,
						};
					}

					return cursor;
				});
				this.groupPagesLoaded = this.groupPageCursors.length;
				this.groupPage = Math.min(
					this.groupPage,
					Math.max(0, Math.ceil(this.groups
						.filter((group: ResultGroup): boolean => group.isStale || group.totalItems > 1).length
						/ RESULT_RENDER_LIMIT) - 1),
				);
				this.cardStates = Object.fromEntries(
					Object.entries(this.cardStates).filter(([cachedGroupId]) => (
						this.groups.some((group: ResultGroup) => group.groupId === Number(cachedGroupId))
					)),
				);
			}
			else if (append)
			{
				const startIndex = this.groups.length;
				this.groupPageCursors[this.groupPagesLoaded] = {
					afterGroupId,
					afterGroupOrderId,
					nextGroupId: result.nextGroupId,
					nextGroupOrderId: result.nextGroupOrderId,
					hasMore: result.hasMore,
					startIndex,
					endIndex: startIndex + result.groups.length,
				};
				this.groupPagesLoaded += 1;
				if (result.groups.some((group: ResultGroup): boolean => group.isStale || group.totalItems > 1))
				{
					const visibleCount = this.groups
						.filter((group: ResultGroup): boolean => group.isStale || group.totalItems > 1).length;
					this.groupPage = Math.floor(visibleCount / RESULT_RENDER_LIMIT);
				}
				this.groups = [...this.groups, ...result.groups];
			}
			else
			{
				this.groupPage = 0;
				this.groupPagesLoaded = 1;
				this.groupPageCursors = [{
					afterGroupId,
					afterGroupOrderId,
					nextGroupId: result.nextGroupId,
					nextGroupOrderId: result.nextGroupOrderId,
					hasMore: result.hasMore,
					startIndex: 0,
					endIndex: result.groups.length,
				}];
				this.cardStates = {};
				this.groups = result.groups;
			}
			const lastPageCursor = replacePageIndex === undefined
				? null
				: this.groupPageCursors[this.groupPageCursors.length - 1];
			this.nextGroupId = lastPageCursor ? lastPageCursor.nextGroupId : result.nextGroupId;
			this.nextGroupOrderId = lastPageCursor ? lastPageCursor.nextGroupOrderId : result.nextGroupOrderId;
			this.hasMore = lastPageCursor ? lastPageCursor.hasMore : result.hasMore;
			this.totalGroups = result.totalGroups;
			this.applyResultMetadata(result);
			this.mergeLimit = result.mergeLimit;
			this.mergerUrl = result.mergerUrl;
		},

		handleRestricted(message: string): void
		{
			this.$emit('restricted', message);
		},

		/** A group's own load-more or a merge can both make the current page stale (a group vanished,
		 * shrank, or the run's result was found to be gone) — either way the right reaction is to
		 * reload the result from the top, not patch local state. */
		handleBatchMergeComplete(): void
		{
			this.handleGroupsChanged();
		},

		handleGroupsChanged(message: string = ''): void
		{
			this.groupRefreshErrorMessage = message;
			void this.loadFirstPage();
		},

		handleManualRefresh(outcome: RefreshGroupOutcome): void
		{
			if (outcome.type === 'restricted')
			{
				this.handleRestricted(outcome.message);

				return;
			}
			this.handleGroupsChanged(outcome.type === 'success' ? '' : (outcome.message ?? ''));
		},

		beginDismiss(): boolean
		{
			if (this.dismissInProgress || this.status !== 'ready')
			{
				return false;
			}
			this.dismissInProgress = true;
			this.fetchGeneration += 1;
			this.isLoadingMore = false;

			return true;
		},

		endDismiss(): void
		{
			this.dismissInProgress = false;
		},

		async handleGroupChanged(groupId: number): Promise<void>
		{
			const groupIndex = this.groups.findIndex((group: ResultGroup): boolean => group.groupId === groupId);
			if (this.status !== 'ready' || groupIndex === -1)
			{
				this.endDismiss();
				this.handleGroupsChanged();

				return;
			}

			const pageIndex = this.groupPageCursors.findIndex((cursor: GroupPageCursor) => (
				groupIndex >= cursor.startIndex && groupIndex < cursor.endIndex
			));
			if (pageIndex === -1)
			{
				this.endDismiss();
				this.handleGroupsChanged();

				return;
			}
			const { afterGroupId, afterGroupOrderId } = this.groupPageCursors[pageIndex];
			const previousNextGroupId = this.groupPageCursors[pageIndex].nextGroupId;
			const previousNextGroupOrderId = this.groupPageCursors[pageIndex].nextGroupOrderId;
			const previousTotalGroups = this.totalGroups;
			const previousCardStates = { ...this.cardStates };
			const cards = (this.$refs.groupCards ?? []) as InstanceType<typeof GroupCard>[];
			cards.forEach((card) => {
				if (Type.isFunction(card.getState))
				{
					previousCardStates[card.group.groupId] = card.getState();
				}
			});
			delete previousCardStates[groupId];
			this.cardStates = previousCardStates;
			this.pendingGroupUpdates += 1;
			this.endDismiss();
			this.status = 'loading';
			this.errorMessage = '';
			this.loadMoreErrorMessage = '';
			this.isLoadingMore = false;
			let isSuperseded = false;

			const request = this.fetchPage(
				afterGroupId,
				afterGroupOrderId,
				false,
				pageIndex,
			);
			const generation = this.fetchGeneration;
			await request;
			isSuperseded = generation !== this.fetchGeneration;

			if (!isSuperseded)
			{
				const refreshedCursor = this.groupPageCursors[pageIndex];
				const pageBoundaryChanged = refreshedCursor.nextGroupId !== previousNextGroupId
					|| refreshedCursor.nextGroupOrderId !== previousNextGroupOrderId
					|| this.totalGroups !== previousTotalGroups;
				if (pageBoundaryChanged || !refreshedCursor.hasMore || refreshedCursor.nextGroupId === null
					|| refreshedCursor.nextGroupOrderId === null)
				{
					this.groups = this.groups.slice(0, refreshedCursor.endIndex);
					this.groupPageCursors = this.groupPageCursors.slice(0, pageIndex + 1);
					this.groupPagesLoaded = this.groupPageCursors.length;
					this.nextGroupId = refreshedCursor.nextGroupId;
					this.nextGroupOrderId = refreshedCursor.nextGroupOrderId;
					this.hasMore = refreshedCursor.hasMore;
				}
			}

			this.pendingGroupUpdates -= 1;
			if (isSuperseded)
			{
				return;
			}

			this.cardStates = Object.fromEntries(
				Object.entries(previousCardStates).filter(([cachedGroupId]) => (
					this.groups.some((group: ResultGroup) => group.groupId === Number(cachedGroupId))
				)),
			);
		},

		handleRestartSearch(): void
		{
			this.$emit('restartSearch');
		},
	},

	template: `
		<div class="crm-duplicate-search-result">
			<!-- Rendered unconditionally, outside the status branches below, so this instance is
			     never torn down and recreated by a \`loadFirstPage()\` (a merge, a dismiss-triggered
			     reload) — a note the user already closed must not come back on every such reload
			     (its own dismissed-state lives in this component instance, for as long as this screen
			     stays mounted). The merge note is visible only for a loaded result. -->
			<ResultNotes
				:result-incomplete="resultIncomplete"
				:has-groups="totalGroups > 0"
				:run-state="status === 'ready' ? runState : null"
				:auto-merge="autoMerge"
			/>

			<div v-if="status === 'loading'" class="crm-duplicate-search-result__skeleton">
				<BLine v-for="row in skeletonRows" :key="row" :height="72" />
			</div>

			<div v-else-if="status === 'error'" data-testid="crm-duplicate-search-result-error" class="crm-duplicate-search-result__error">
				<Alert :design="errorAlertDesign">
					<TextSm tag="div">{{ errorMessage }}</TextSm>
					<UiButton
						:dataset="{ testid: 'crm-duplicate-search-result-error-retry-btn' }"
						:text="loc('CRM_DUPLICATE_SEARCH_RESULT_ERROR_RETRY')"
						:style="retryButtonStyle"
						:size="buttonSize"
						@click="loadFirstPage"
					/>
				</Alert>
			</div>

			<div v-else-if="status === 'expired'" data-testid="crm-duplicate-search-result-expired" class="crm-duplicate-search-result__expired">
				<TextSm tag="div">{{ loc('CRM_DUPLICATE_SEARCH_RESULT_EXPIRED') }}</TextSm>
				<UiButton
					:dataset="{ testid: 'crm-duplicate-search-result-restart-btn' }"
					:text="loc('CRM_DUPLICATE_SEARCH_RESULT_RESTART_BTN')"
					:style="restartButtonStyle"
					:size="buttonSize"
					@click="handleRestartSearch"
				/>
			</div>

			<template v-else>
				<div class="crm-duplicate-search-result__header">
					<HeadlineXs tag="span">
						{{ loc('CRM_DUPLICATE_SEARCH_RESULT_TOTAL_GROUPS', { '#COUNT#': String(totalGroups) }) }}
					</HeadlineXs>

					<UiButton
						:dataset="{ testid: 'crm-duplicate-search-result-restart-btn' }"
						:text="loc('CRM_DUPLICATE_SEARCH_RESULT_RESTART_BTN')"
						:style="restartButtonStyle"
						:size="buttonSize"
						@click="handleRestartSearch"
					/>
				</div>

				<Alert v-if="groupRefreshErrorMessage" :design="errorAlertDesign" data-testid="crm-duplicate-search-result-refresh-error">
					<TextSm>{{ groupRefreshErrorMessage }}</TextSm>
				</Alert>

				<TextSm v-if="isEmpty" data-testid="crm-duplicate-search-result-empty" tag="div" class="crm-duplicate-search-result__empty">
					{{ loc(emptyMessageKey) }}
				</TextSm>

				<div v-else class="crm-duplicate-search-result__groups">
					<GroupCard
						v-for="group in visibleGroups"
						:key="group.groupId"
						ref="groupCards"
						:group="group"
						:run-id="runId"
						:entity-type-id="entityTypeId"
						:grid-id="gridId"
						:merger-url="mergerUrl"
						:merge-limit="mergeLimit"
						:saved-state="cardStates[group.groupId] ?? null"
						:dismiss-blocked="dismissInProgress"
						:begin-dismiss="beginDismiss"
						:end-dismiss="endDismiss"
						:on-group-changed="handleGroupChanged"
						:on-dismiss-reload="handleGroupsChanged"
						:on-manual-refresh="handleManualRefresh"
						@save-state="saveCardState"
						@restricted="handleRestricted"
						@reload-result="handleGroupsChanged"
					/>
				</div>

				<UiButton
					v-if="groupPage > 0"
					:dataset="{ testid: 'crm-duplicate-search-result-previous-btn' }"
					:text="loc('CRM_DUPLICATE_SEARCH_RESULT_PREVIOUS_BTN')"
					:style="moreButtonStyle"
					:size="buttonSize"
					:disabled="dismissInProgress"
					@click="showPreviousGroups"
				/>

				<UiButton
					v-if="hasMoreVisibleGroups"
					:dataset="{ testid: 'crm-duplicate-search-result-render-more-btn' }"
					:text="loc('CRM_DUPLICATE_SEARCH_RESULT_NEXT_BTN')"
					:style="moreButtonStyle"
					:size="buttonSize"
					:disabled="dismissInProgress"
					@click="showMoreGroups"
				/>

				<UiButton
					v-if="hasMore && !hasMoreVisibleGroups"
					:dataset="{ testid: 'crm-duplicate-search-result-more-btn' }"
					:text="loc('CRM_DUPLICATE_SEARCH_RESULT_MORE_BTN')"
					:style="moreButtonStyle"
					:size="buttonSize"
					:loading="isLoadingMore"
					:disabled="dismissInProgress || pendingGroupUpdates > 0"
					@click="loadMore"
				/>

				<Alert v-if="loadMoreErrorMessage" :design="errorAlertDesign">
					<TextSm tag="span">{{ loadMoreErrorMessage }}</TextSm>
				</Alert>
			</template>
		</div>
	`,
});

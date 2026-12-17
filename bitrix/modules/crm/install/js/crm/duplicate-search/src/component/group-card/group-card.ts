// One duplicate group, shown whole. A group is never truncated in the show: `items` on the
// incoming `group` prop is only the first page of however many records matched (tens of thousands
// are possible, because similarity is not transitive), the rest comes a page at a time through
// `loadGroupItems` (API-06) — a *second*, independent pagination mechanism from the one that pages
// the group list itself: different action, different cursor (`afterEntityId`, not `offset`),
// different button, different state.
import { Checkbox } from 'ui.system.checkbox.vue';
import 'ui.system.checkbox';
import { Alert } from 'ui.system.alert.vue';
import { AlertDesign } from 'ui.system.alert';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { Hint } from 'ui.vue3.components.hint';
import { Text2Xs, TextSm } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'vue';
import { type BaseEvent, EventEmitter } from 'main.core.events';

import { MatchValue } from '../match-value/match-value';
import { FieldCompare } from '../field-compare/field-compare';
import { loadGroupItems } from '../../feature/load-group-items/load-group-items';
import { mergeGroup, MIN_MERGE_SELECTION, STALE_MERGE_EVENT } from '../../feature/merge-group/merge-group';
import { dismissItem, refreshGroup } from '../../feature/dismiss-item/dismiss-item';
import type { RefreshGroupOutcome } from '../../feature/dismiss-item/dismiss-item';
import { SuccessorReasonLangKey } from '../../const/successor-reason';
import type { ResultGroup, ResultItem } from '../../types';
import './group-card.css';

const GROUP_ITEMS_PAGE_LIMIT = 50;

/* The pairwise caveat only says something true once a group can hold a record that reached it
   through a neighbour. In a group of two there is no neighbour to go through — the two records
   matched each other directly, and the warning would deny a comparison that did happen. */
const MIN_GROUP_SIZE_FOR_PAIRWISE_HINT = 3;

export type GroupCardState = {
	items: ResultItem[],
	itemPage?: number,
	totalItems: number,
	hasMoreItems: boolean,
	checkedIds: number[],
	chosenSuccessorId: number,
	isCompareOpen: boolean,
};

type GroupCardData = {
	items: ResultItem[],
	itemPage: number,
	totalItems: number,
	hasMoreItems: boolean,
	checkedIds: number[],
	isLoadingMore: boolean,
	isRefreshing: boolean,
	loadMoreErrorMessage: string,
	limitExceededMessage: string,
	mergeBusyMessage: string,
	dismissingIds: number[],
	isAwaitingGroupUpdate: boolean,
	dismissErrorMessage: string,
	isCompareOpen: boolean,
	chosenSuccessorId: number,
	groupGeneration: number,
};

export const GroupCard = defineComponent({
	name: 'CrmDuplicateSearchGroupCard',

	components: {
		Checkbox,
		Alert,
		UiButton,
		Hint,
		Text2Xs,
		TextSm,
		MatchValue,
		FieldCompare,
	},

	props: {
		group: {
			type: Object as PropType<ResultGroup>,
			required: true,
		},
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
		mergerUrl: {
			type: String,
			required: true,
		},
		mergeLimit: {
			type: Number,
			required: true,
		},
		savedState: {
			type: Object as PropType<GroupCardState | null>,
			default: null,
		},
		dismissBlocked: { type: Boolean, default: false },
		beginDismiss: { type: Function as PropType<() => boolean>, default: () => true },
		endDismiss: { type: Function as PropType<() => void>, default: () => {} },
		onGroupChanged: { type: Function as PropType<(groupId: number, totalGroups: number) => void>, default: null },
		onDismissReload: { type: Function as PropType<(message: string) => void>, default: null },
		onManualRefresh: { type: Function as PropType<(outcome: RefreshGroupOutcome) => void>, default: null },
	},

	emits: ['restricted', 'reloadResult', 'saveState', 'groupChanged'],

	setup()
	{
		return {
			itemsPageLimit: GROUP_ITEMS_PAGE_LIMIT,
			errorAlertDesign: AlertDesign.tintedAlert,
			warningAlertDesign: AlertDesign.tintedWarning,
			moreButtonStyle: AirButtonStyle.OUTLINE_NO_ACCENT,
			mergeButtonStyle: AirButtonStyle.FILLED,
			dismissButtonStyle: AirButtonStyle.PLAIN_NO_ACCENT,
			successorButtonStyle: AirButtonStyle.PLAIN_ACCENT,
			compareButtonStyle: AirButtonStyle.OUTLINE_NO_ACCENT,
			buttonSize: ButtonSize.SMALL,
		};
	},

	/** Everything taken from the `group` prop is seeded in `seedFromGroup()`, not here: the card is
	 * keyed by `groupId` alone, so a reloaded result reaches an existing instance as a prop change
	 * and `data()` never runs a second time. One seeding path serves both. */
	data(): GroupCardData
	{
		return {
			items: [],
			itemPage: 0,
			totalItems: 0,
			hasMoreItems: false,
			isRefreshing: false,
			checkedIds: [],
			isLoadingMore: false,
			loadMoreErrorMessage: '',
			limitExceededMessage: '',
			mergeBusyMessage: '',
			dismissingIds: [],
			isAwaitingGroupUpdate: false,
			dismissErrorMessage: '',
			isCompareOpen: false,
			chosenSuccessorId: 0,
			groupGeneration: 0,
		};
	},

	computed: {
		visibleItems(): ResultItem[]
		{
			const start = this.itemPage * GROUP_ITEMS_PAGE_LIMIT;

			return this.items.slice(start, start + GROUP_ITEMS_PAGE_LIMIT);
		},

		hasNextItemsPage(): boolean
		{
			return (this.itemPage + 1) * GROUP_ITEMS_PAGE_LIMIT < this.items.length;
		},

		showsPairwiseHint(): boolean
		{
			return !this.group.isStale && this.totalItems >= MIN_GROUP_SIZE_FOR_PAIRWISE_HINT;
		},

		lastEntityId(): number
		{
			return this.items.length > 0 ? this.items[this.items.length - 1].entityId : 0;
		},

		canMerge(): boolean
		{
			return !this.group.isStale && this.checkedIds.length >= MIN_MERGE_SELECTION;
		},

		/** Checked records in the order they are shown, not the order they were clicked: the list
		 * handed to the merge decides which record survives, so it must not depend on invisible
		 * click history. */
		checkedItems(): ResultItem[]
		{
			return this.items.filter((item: ResultItem): boolean => this.isChecked(item.entityId));
		},

		comparisonItems(): ResultItem[]
		{
			if (this.items.length <= this.mergeLimit)
			{
				return this.items;
			}

			return this.checkedItems.length >= MIN_MERGE_SELECTION ? this.checkedItems : this.visibleItems;
		},

		/** The record that will actually survive the merge, which is not always the one the server
		 * proposed. The proposal is decided over *every* visible member of the group (API-04), so it
		 * can name a record past this page, and the user can uncheck it — either way something
		 * checked has to survive, and the first checked record is the only answer that needs no
		 * ranking this side does not have. `0` when nothing is checked. */
		successorId(): number
		{
			const candidateIds = this.checkedItems.map((item: ResultItem): number => item.entityId);
			if (candidateIds.length === 0)
			{
				return 0;
			}

			if (candidateIds.includes(this.chosenSuccessorId))
			{
				return this.chosenSuccessorId;
			}

			const successorEntityId = this.group.successorEntityId ?? 0;
			if (candidateIds.includes(successorEntityId))
			{
				return successorEntityId;
			}

			return candidateIds[0];
		},

		/** Whether the server's proposal is a record this card can actually point at. It is decided
		 * over every visible member of the group (API-04) while `items` holds only the first page,
		 * so for a group past that page the proposed record may not be on screen at all. */
		isProposalShown(): boolean
		{
			const successorEntityId = this.group.successorEntityId ?? 0;

			return !this.group.isStale
				&& successorEntityId > 0
				&& this.items.some((item: ResultItem): boolean => item.entityId === successorEntityId)
			;
		},

		/** The record the note belongs to. Once merging is possible it is the record that will
		 * actually survive; before that it is the server's proposal, shown as a proposal. Withholding
		 * the recommendation until two records are checked loses it exactly where it is worth most —
		 * a group larger than `mergeLimit` starts with nothing checked, and the proposal is a property
		 * of the group, not of the current selection. `0` when there is nothing to say. */
		noteItemId(): number
		{
			if (this.canMerge)
			{
				return this.successorId;
			}

			return this.isProposalShown ? (this.group.successorEntityId ?? 0) : 0;
		},

		/** Why this record and not another — mandatory, never a bare "предлагаем эту": the operation
		 * is irreversible and a recommendation the user cannot check is magic
		 * (SPEC-successor-and-merge-notice-2026-08-24.md).
		 *
		 * Three causes, and they must not be confused with one another. The role is carried by the
		 * server's proposal (its own signal explains it), by a record the user picked, or by neither
		 * — the proposal is out of this merge (unchecked, dismissed, or never shown) and the first
		 * checked record stands in. Wording that last case as "вы выбрали эту карточку" would credit
		 * the user with a choice they never made, and wording it as "не отмечена" would point at a
		 * record that may not even be on screen. A reason outside the four documented ones is a
		 * contract violation, not a branch worth wording: the note then names the outcome and claims
		 * nothing about the cause. */
		successorNote(): string
		{
			// Spelled out rather than composed from a prefix: a key built at runtime is invisible to
			// a grep over `lang/`, to `loc:unused` and to the translator reading the file.
			if (this.successorReasonLangKey === '')
			{
				return this.canMerge
					? this.loc('CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_NOTE_PLAIN')
					: this.loc('CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_PROPOSAL_PLAIN')
				;
			}

			const reason = { '#REASON#': this.loc(this.successorReasonLangKey) };

			return this.canMerge
				? this.loc('CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_NOTE', reason)
				: this.loc('CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_PROPOSAL', reason)
			;
		},

		successorReasonLangKey(): string
		{
			// Nothing carries the role: `chosenSuccessorId` is 0 too, and the "you picked this one"
			// branch below would match on that coincidence. Unreachable through the template, which
			// asks only about records `hasSuccessorNote()` accepted — but a landmine for the next
			// caller of `successorNote`.
			if (this.noteItemId === 0)
			{
				return '';
			}

			const hasProposal = (this.group.successorEntityId ?? 0) > 0;

			if (hasProposal && this.noteItemId === this.group.successorEntityId)
			{
				const successorReason = this.group.successorReason;

				return successorReason ? (SuccessorReasonLangKey[successorReason] ?? '') : '';
			}

			if (this.noteItemId === this.chosenSuccessorId)
			{
				return 'CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_MANUAL';
			}

			// Without a proposal, no record can be described as excluded from the merge.
			return hasProposal ? 'CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_FALLBACK' : '';
		},

		compareButtonText(): string
		{
			return this.isCompareOpen
				? this.loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_HIDE_BTN')
				: this.loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_BTN')
			;
		},
	},

	watch: {
		/** `component/result-list` keys these cards by `groupId` alone, so a reloaded result — after
		 * a merge, after a dismiss, after "Показать ещё" reported the page stale — hands the new
		 * contents to the *same* instance instead of building a fresh one. Without this the card
		 * went on showing the records the merge had just taken away. */
		group(): void
		{
			this.seedFromGroup();
		},
	},

	created(): void
	{
		this.seedFromGroup();
		if (this.savedState)
		{
			this.items = [...this.savedState.items];
			this.itemPage = Math.min(
				this.savedState.itemPage ?? 0,
				Math.max(0, Math.ceil(this.items.length / GROUP_ITEMS_PAGE_LIMIT) - 1),
			);
			this.totalItems = this.savedState.totalItems;
			this.hasMoreItems = this.savedState.hasMoreItems;
			this.checkedIds = [...this.savedState.checkedIds];
			this.chosenSuccessorId = this.savedState.chosenSuccessorId;
			this.isCompareOpen = this.savedState.isCompareOpen;
		}
	},

	mounted(): void
	{
		EventEmitter.subscribe(STALE_MERGE_EVENT, this.handleStaleMerge);
	},

	beforeUnmount(): void
	{
		this.$emit('saveState', this.group.groupId, this.getState());
		EventEmitter.unsubscribe(STALE_MERGE_EVENT, this.handleStaleMerge);
	},

	methods: {
		getState(): GroupCardState
		{
			return {
				items: [...this.items],
				itemPage: this.itemPage,
				totalItems: this.totalItems,
				hasMoreItems: this.hasMoreItems,
				checkedIds: [...this.checkedIds],
				chosenSuccessorId: this.chosenSuccessorId,
				isCompareOpen: this.isCompareOpen,
			};
		},

		handleStaleMerge(event: BaseEvent): void
		{
			const params = event.getData() ?? {};
			if (params.gridId === this.gridId && params.runId === this.runId && params.groupId === this.group.groupId)
			{
				this.$emit('reloadResult');
			}
		},
		/** Takes from the `group` prop everything the card shows, and drops what was true only of
		 * the previous contents: a selection, a chosen successor, in-flight dismiss marks and error
		 * messages all name records that may no longer be in the group. Bumping `groupGeneration`
		 * disowns the replies still on their way for those records. */
		seedFromGroup(): void
		{
			const group = this.group as ResultGroup;

			this.groupGeneration += 1;
			this.items = [...group.items];
			this.itemPage = 0;
			this.totalItems = group.totalItems;
			this.hasMoreItems = group.hasMoreItems;
			// Merge selection defaults from `isMergeable` — the server's own read of "does this group
			// fit under `mergeLimit`": all checked when it fits, none when it does not.
			// Records loaded later through "Показать ещё" always arrive unchecked regardless — quietly
			// growing the selection past the merge limit on every load-more would be worse than an
			// empty one.
			this.checkedIds = group.isMergeable && !group.isStale
				? group.items.map((item: ResultItem): number => item.entityId)
				: []
			;
			this.isLoadingMore = false;
			this.isRefreshing = false;
			this.loadMoreErrorMessage = '';
			this.limitExceededMessage = '';
			this.mergeBusyMessage = '';
			this.dismissingIds = [];
			this.isAwaitingGroupUpdate = false;
			this.dismissErrorMessage = '';
			// The comparison on screen was of the previous contents; leaving it open would show rows
			// for records this group no longer has.
			this.isCompareOpen = false;
			// 0 means "no choice of our own yet" — the server's proposal stands. Reassigning is the
			// user's right, not a correction of a mistake, so the proposal is never overwritten:
			// `successorId` re-derives the answer from whatever is checked right now.
			this.chosenSuccessorId = 0;
		},

		isChecked(entityId: number): boolean
		{
			return this.checkedIds.includes(entityId);
		},

		hasSuccessorNote(entityId: number): boolean
		{
			return this.noteItemId > 0 && entityId === this.noteItemId;
		},

		canPickSuccessor(entityId: number): boolean
		{
			return this.canMerge && this.isChecked(entityId) && entityId !== this.successorId;
		},

		handlePickSuccessor(entityId: number): void
		{
			if (!this.isChecked(entityId))
			{
				return;
			}

			this.chosenSuccessorId = entityId;
		},

		handleToggleItem(entityId: number, checked: boolean): void
		{
			this.limitExceededMessage = '';

			if (!checked)
			{
				this.checkedIds = this.checkedIds.filter((id: number): boolean => id !== entityId);

				return;
			}

			if (this.checkedIds.length >= this.mergeLimit)
			{
				this.limitExceededMessage = this.loc('CRM_DUPLICATE_SEARCH_RESULT_MERGE_LIMIT_HINT', {
					'#LIMIT#': String(this.mergeLimit),
				});

				return;
			}

			this.checkedIds = [...this.checkedIds, entityId];
		},

		async handleLoadMore(): Promise<void>
		{
			if (this.group.isStale || this.isLoadingMore || !this.hasMoreItems)
			{
				return;
			}

			this.isLoadingMore = true;
			this.loadMoreErrorMessage = '';

			const generation = this.groupGeneration;
			const outcome = await loadGroupItems(this.runId, this.group.groupId, this.lastEntityId, GROUP_ITEMS_PAGE_LIMIT);

			// The group was re-seeded while this page was on its way: appending it now would put
			// records of the previous contents back under the new ones.
			if (generation !== this.groupGeneration)
			{
				return;
			}

			this.isLoadingMore = false;

			switch (outcome.type)
			{
				case 'success':
					// Appended, not replaced — already-checked records must stay checked and keep their
					// place: a load-more neither clears the ticks nor reshuffles what is already shown.
					// `totalItems` is allowed to shrink between pages (post-filter count on every read) —
					// it only feeds the "показано N из M" caption, never the load-more decision, which is
					// `hasMoreItems`/`hasMore` alone.
					const firstNewIndex = this.items.length;
					this.items = [...this.items, ...outcome.result.items];
					if (outcome.result.items.length > 0)
					{
						this.itemPage = Math.floor(firstNewIndex / GROUP_ITEMS_PAGE_LIMIT);
					}
					this.totalItems = outcome.result.totalItems;
					this.hasMoreItems = outcome.result.hasMore;
					break;

				case 'reloadResult':
					this.$emit('reloadResult');
					break;

				case 'restricted':
					this.$emit('restricted', outcome.message);
					break;

				default:
					this.loadMoreErrorMessage = outcome.message;
			}
		},

		showNextItems(): void
		{
			if (this.hasNextItemsPage)
			{
				this.itemPage += 1;
			}
		},

		showPreviousItems(): void
		{
			this.itemPage = Math.max(0, this.itemPage - 1);
		},

		/** No `isMerging` of our own, deliberately:
		 * `BatchMergeManager.execute()` returns nothing to await, and the only way to *know* it is
		 * done — win, lose, or abandoned — would be to subscribe to its `onComplete` event and hope
		 * every exit path fires it. It does not: cancelling the confirmation, an error response and a
		 * merge conflict whose manual-merge page the user navigates away from all leave that event
		 * unfired. A local flag reset only by that event is exactly what used to leave this card's
		 * button stuck disabled forever after one "Отмена". Drawing our own confirmation or success
		 * messaging over the manager's is ruled out anyway; the same argument covers a waiting
		 * indicator, and every other caller of this manager agrees in practice —
		 * `crm.entity-list.panel`'s `ExecuteMerge` fires `execute()` the same fire-and-forget way and
		 * tracks nothing either. What the SDD requirement ("повторное нажатие не отправляет второй
		 * запрос") actually needs is provided by the manager itself: `execute()` no-ops while its
		 * confirmation dialog is open, `startRequest()` no-ops while a request is already running. */
		handleMerge(): void
		{
			if (!this.canMerge)
			{
				return;
			}

			this.mergeBusyMessage = '';

			const started = mergeGroup({
				gridId: this.gridId,
				entityTypeId: this.entityTypeId,
				mergerUrl: this.mergerUrl,
				runId: this.runId,
				groupId: this.group.groupId,
				successorEntityId: this.successorId,
				donorEntityIds: this.checkedItems
					.map((item: ResultItem): number => item.entityId)
					.filter((entityId: number): boolean => entityId !== this.successorId),
				onStaleMerge: true,
			});

			if (!started)
			{
				// `canMerge` already rules out "fewer than two checked" — `false` here can only mean
				// the grid-scoped manager is busy with another group's merge.
				this.mergeBusyMessage = this.loc('CRM_DUPLICATE_SEARCH_RESULT_MERGE_BUSY_HINT');
			}
		},

		isDismissing(entityId: number): boolean
		{
			return this.dismissingIds.includes(entityId);
		},

		/** Optimistic mutation: the record disappears from the card before the response arrives,
		 * and comes back on error. The group is never *reassembled* here — which records belong
		 * together is decided by the server on read, and this card never second-guesses it. */
		async handleDismiss(entityId: number): Promise<void>
		{
			if (this.dismissBlocked || this.dismissingIds.length > 0 || this.isAwaitingGroupUpdate)
			{
				return;
			}

			const removedIndex = this.items.findIndex((item: ResultItem): boolean => item.entityId === entityId);
			if (removedIndex === -1)
			{
				return;
			}

			if (!this.beginDismiss())
			{
				return;
			}

			const removedItem = this.items[removedIndex];
			const wasChecked = this.isChecked(entityId);
			const previousItemPage = this.itemPage;

			this.items = this.items.filter((item: ResultItem): boolean => item.entityId !== entityId);
			this.itemPage = Math.min(
				this.itemPage,
				Math.max(0, Math.ceil(this.items.length / GROUP_ITEMS_PAGE_LIMIT) - 1),
			);
			this.checkedIds = this.checkedIds.filter((id: number): boolean => id !== entityId);
			this.dismissErrorMessage = '';
			this.dismissingIds = [...this.dismissingIds, entityId];

			const generation = this.groupGeneration;
			const outcome = await dismissItem(this.entityTypeId, this.runId, this.group.groupId, entityId);
			if (outcome.type === 'reloadResult' && this.onDismissReload)
			{
				this.endDismiss();
				this.onDismissReload(outcome.message ?? '');

				return;
			}

			// A reload may have completed before the exclusion was saved. Read the affected group
			// again after a successful mutation even when this card has already been re-seeded.
			if (generation !== this.groupGeneration)
			{
				if (outcome.type === 'success')
				{
					this.isAwaitingGroupUpdate = true;
					this.notifyGroupChanged(outcome.totalGroups);
				}
				else
				{
					this.endDismiss();
					if (outcome.type === 'reloadResult')
					{
						this.$emit('reloadResult', outcome.message ?? '');
					}
				}

				return;
			}

			this.dismissingIds = this.dismissingIds.filter((id: number): boolean => id !== entityId);

			switch (outcome.type)
			{
				case 'success':
					this.isAwaitingGroupUpdate = true;
					this.notifyGroupChanged(outcome.totalGroups);
					break;

				case 'reloadResult':
					this.endDismiss();
					this.$emit('reloadResult', outcome.message ?? '');
					break;

				case 'restricted':
					this.endDismiss();
					this.restoreItem(removedItem, removedIndex, wasChecked);
					this.itemPage = previousItemPage;
					this.$emit('restricted', outcome.message);
					break;

				default:
					this.endDismiss();
					this.restoreItem(removedItem, removedIndex, wasChecked);
					this.itemPage = previousItemPage;
					this.dismissErrorMessage = outcome.message;
			}
		},

		notifyGroupChanged(totalGroups: number): void
		{
			if (this.onGroupChanged)
			{
				this.onGroupChanged(this.group.groupId, totalGroups);
			}
			else
			{
				this.$emit('groupChanged', this.group.groupId, totalGroups);
			}
		},

		/** A failed mark must leave the card exactly as it was, selection included. Restoring the
		 * record but not its checkbox used to cost one lost tick; now it also silently moves the
		 * successor to another record and explains the move with a reason the user never caused —
		 * the screen would stop matching what the user did, in front of an irreversible operation.
		 *
		 * The tick still has to fit under `mergeLimit`: while the request was in flight the freed
		 * slot may have been given to another record, and putting this one back unconditionally
		 * would hand the merge one record more than the limit the interface promises — which
		 * `MergeBatchAction` would honour, since it has no upper bound of its own. In that corner
		 * the record comes back unticked and says why, rather than silently overfilling. */
		restoreItem(item: ResultItem, index: number, wasChecked: boolean): void
		{
			const items = [...this.items];
			items.splice(index, 0, item);
			this.items = items;

			if (!wasChecked || this.isChecked(item.entityId))
			{
				return;
			}

			if (this.checkedIds.length >= this.mergeLimit)
			{
				this.limitExceededMessage = this.loc('CRM_DUPLICATE_SEARCH_RESULT_MERGE_LIMIT_HINT', {
					'#LIMIT#': String(this.mergeLimit),
				});

				return;
			}

			this.checkedIds = [...this.checkedIds, item.entityId];
		},

		/** The panel itself decides whether the currently shown page still fits `mergeLimit` and
		 * refuses to fetch when it does not (`component/field-compare`) — toggling stays a plain
		 * on/off switch here, not a second copy of that guard. */
		handleToggleCompare(): void
		{
			if (this.group.isStale)
			{
				return;
			}

			this.isCompareOpen = !this.isCompareOpen;
		},

		async handleRefresh(): Promise<void>
		{
			if (!this.group.isStale || this.isRefreshing)
			{
				return;
			}

			this.isRefreshing = true;
			const generation = this.groupGeneration;
			const outcome = await refreshGroup(this.runId, this.group.groupId);
			if (this.onManualRefresh)
			{
				this.isRefreshing = false;
				this.onManualRefresh(outcome);

				return;
			}

			if (generation !== this.groupGeneration)
			{
				return;
			}

			this.isRefreshing = false;

			switch (outcome.type)
			{
				case 'success':
					this.$emit('reloadResult');
					break;

				case 'reloadResult':
					this.$emit('reloadResult', outcome.message ?? '');
					break;

				case 'restricted':
					this.$emit('restricted', outcome.message);
					break;

				default:
					this.$emit('reloadResult', outcome.message);
			}
		},

		handleCompareReload(): void
		{
			this.$emit('reloadResult');
		},

		handleCompareRestricted(message: string): void
		{
			this.$emit('restricted', message);
		},
	},

	template: `
		<div
			class="crm-duplicate-search-group-card"
			:data-testid="'crm-duplicate-search-result-group-' + group.groupId"
		>
			<Alert v-if="group.isStale" :design="warningAlertDesign" :data-testid="'crm-duplicate-search-result-stale-' + group.groupId">
				<TextSm>{{ loc('CRM_DUPLICATE_SEARCH_RESULT_STALE_HINT') }}</TextSm>
			</Alert>

			<Text2Xs
				v-if="showsPairwiseHint"
				tag="div"
				class="crm-duplicate-search-group-card__hint"
				:data-testid="'crm-duplicate-search-result-group-hint-' + group.groupId"
			>
				{{ loc('CRM_DUPLICATE_SEARCH_RESULT_GROUP_HINT') }}
			</Text2Xs>

			<div class="crm-duplicate-search-group-card__items">
				<div
					v-for="item in visibleItems"
					:key="item.entityId"
					class="crm-duplicate-search-group-card__item"
				>
					<Checkbox
						v-if="!group.isStale"
						:data-testid="'crm-duplicate-search-result-item-' + group.groupId + '-' + item.entityId"
						:modelValue="isChecked(item.entityId)"
						@update:modelValue="(checked) => handleToggleItem(item.entityId, checked)"
					/>

					<div class="crm-duplicate-search-group-card__item-body">
						<div class="crm-duplicate-search-group-card__item-header">
							<a
								:href="item.detailUrl"
								class="crm-duplicate-search-group-card__item-title"
							>{{ item.title }}</a>

							<span class="crm-duplicate-search-group-card__item-actions">
								<UiButton
									v-if="canPickSuccessor(item.entityId)"
									:dataset="{ testid: 'crm-duplicate-search-result-successor-btn-' + group.groupId + '-' + item.entityId }"
									:text="loc('CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_PICK_BTN')"
									:style="successorButtonStyle"
									:size="buttonSize"
									@click="handlePickSuccessor(item.entityId)"
								/>

								<UiButton
									:dataset="{ testid: 'crm-duplicate-search-result-dismiss-btn-' + group.groupId + '-' + item.entityId }"
									:text="loc('CRM_DUPLICATE_SEARCH_RESULT_DISMISS_BTN')"
									:style="dismissButtonStyle"
									:size="buttonSize"
									:loading="isDismissing(item.entityId)"
									:disabled="dismissBlocked || dismissingIds.length > 0 || isAwaitingGroupUpdate"
									@click="handleDismiss(item.entityId)"
								/>
								<Hint :text="loc('CRM_DUPLICATE_SEARCH_RESULT_DISMISS_HINT')" />
							</span>
						</div>

						<Text2Xs
							v-if="hasSuccessorNote(item.entityId)"
							tag="div"
							class="crm-duplicate-search-group-card__successor"
							:data-testid="'crm-duplicate-search-result-successor-note-' + group.groupId + '-' + item.entityId"
						>
							{{ successorNote }}
						</Text2Xs>

						<div class="crm-duplicate-search-group-card__matches">
							<MatchValue v-for="match in item.matches" :key="match.fieldId" :match="match" />
						</div>
					</div>
				</div>
			</div>

			<Alert v-if="dismissErrorMessage" :design="errorAlertDesign">
				<TextSm tag="span">{{ dismissErrorMessage }}</TextSm>
			</Alert>

			<Alert v-if="limitExceededMessage" :design="errorAlertDesign">
				<TextSm tag="span">{{ limitExceededMessage }}</TextSm>
			</Alert>

			<Alert v-if="mergeBusyMessage" :design="errorAlertDesign">
				<TextSm tag="span">{{ mergeBusyMessage }}</TextSm>
			</Alert>

			<TextSm
				v-if="canMerge"
				tag="div"
				class="crm-duplicate-search-group-card__merge-note"
				:data-testid="'crm-duplicate-search-result-merge-note-' + group.groupId"
			>
				{{ loc('CRM_DUPLICATE_SEARCH_RESULT_MERGE_TIMELINE_NOTE') }}
			</TextSm>

			<div class="crm-duplicate-search-group-card__footer">
				<Text2Xs tag="span" class="crm-duplicate-search-group-card__shown">
					{{ loc('CRM_DUPLICATE_SEARCH_RESULT_GROUP_SHOWN', { '#SHOWN#': String(visibleItems.length), '#TOTAL#': String(totalItems) }) }}
				</Text2Xs>
				<Text2Xs v-if="itemPage > 0 || hasNextItemsPage || hasMoreItems" tag="span">
					{{ itemPage * itemsPageLimit + 1 }}–{{ itemPage * itemsPageLimit + visibleItems.length }}
				</Text2Xs>
				<UiButton
					v-if="itemPage > 0"
					:dataset="{ testid: 'crm-duplicate-search-result-items-previous-' + group.groupId }"
					:text="loc('CRM_DUPLICATE_SEARCH_RESULT_PREVIOUS_BTN')"
					:style="moreButtonStyle"
					:size="buttonSize"
					:disabled="dismissBlocked || isAwaitingGroupUpdate"
					@click="showPreviousItems"
				/>
				<UiButton
					v-if="hasNextItemsPage"
					:dataset="{ testid: 'crm-duplicate-search-result-items-next-' + group.groupId }"
					:text="loc('CRM_DUPLICATE_SEARCH_RESULT_NEXT_BTN')"
					:style="moreButtonStyle"
					:size="buttonSize"
					:disabled="dismissBlocked || isAwaitingGroupUpdate"
					@click="showNextItems"
				/>

				<UiButton
					v-if="!group.isStale && hasMoreItems && !hasNextItemsPage"
					:dataset="{ testid: 'crm-duplicate-search-result-group-more-btn-' + group.groupId }"
					:text="loc('CRM_DUPLICATE_SEARCH_RESULT_GROUP_MORE_BTN')"
					:style="moreButtonStyle"
					:size="buttonSize"
					:loading="isLoadingMore"
					@click="handleLoadMore"
				/>

				<UiButton
					v-if="group.isStale"
					:dataset="{ testid: 'crm-duplicate-search-result-refresh-btn-' + group.groupId }"
					:text="loc('CRM_DUPLICATE_SEARCH_RESULT_REFRESH')"
					:style="moreButtonStyle"
					:size="buttonSize"
					:loading="isRefreshing"
					@click="handleRefresh"
				/>

				<template v-else>
					<UiButton
						:dataset="{ testid: 'crm-duplicate-search-result-compare-btn-' + group.groupId }"
						:text="compareButtonText"
						:style="compareButtonStyle"
						:size="buttonSize"
						@click="handleToggleCompare"
					/>

					<UiButton
						:dataset="{ testid: 'crm-duplicate-search-result-merge-btn-' + group.groupId }"
						:text="loc('CRM_DUPLICATE_SEARCH_RESULT_MERGE_BTN')"
						:style="mergeButtonStyle"
						:size="buttonSize"
						:disabled="!canMerge"
						@click="handleMerge"
					/>
				</template>
			</div>

			<TextSm v-if="!group.isStale && checkedIds.length < 2" tag="div" class="crm-duplicate-search-group-card__merge-hint">
				{{ loc('CRM_DUPLICATE_SEARCH_RESULT_MERGE_HINT_MIN') }}
			</TextSm>

			<Alert v-if="loadMoreErrorMessage" :design="errorAlertDesign">
				<TextSm tag="span">{{ loadMoreErrorMessage }}</TextSm>
			</Alert>

			<FieldCompare
				v-if="isCompareOpen"
				:run-id="runId"
				:group-id="group.groupId"
				:records="comparisonItems"
				:merge-limit="mergeLimit"
				@restricted="handleCompareRestricted"
				@reload-result="handleCompareReload"
			/>
		</div>
	`,
});

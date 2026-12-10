import { Text } from 'main.core';
import { DateTimeFormat } from 'main.date';

import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { HeadlineMd, HeadlineSm, HeadlineXs, TextMd, TextSm, TextXs } from 'ui.system.typography.vue';
import { Illustration as UiIllustration, IllustrationName } from 'ui.system.illustration.vue';
import { BLine } from 'ui.system.skeleton.vue';
import { Alert } from 'ui.system.alert.vue';
import { AlertDesign } from 'ui.system.alert';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';

import { AgendaStore } from '../lib/agenda-store';
import {
	AgendaScope,
	AgendaVariant,
	AgendaGrouping,
	AgendaGranularity,
	AgendaEffStatus,
	AgendaGroup as AgendaDataGroup,
	AgendaLazyGroups,
	AgendaEmptyLocMessage,
	isRealizedItem,
} from '../lib/agenda-const';
import {
	flattenGroups,
	groupByDay,
	groupByWeek,
	splitHistoryUpcoming,
	rangeLabel,
	dayShortLabel,
} from '../lib/agenda';

import { AgendaGroup } from './agenda-group';
import { AgendaControls } from './agenda-controls';

import '../style.css';

// distance to the bottom of the scroll (px) that triggers loading of the next page
const SCROLL_THRESHOLD = 120;

/**
 * Shared agenda component. Self-contained: it fetches its own data (agenda-store over
 * Endpoint.ReplicationAgendaTail) and renders it in three presentations (panel/popover/drawer);
 * a change of any prop the request depends on triggers an internal reload.
 */
// @vue/component
export const ReplicationAgenda = {
	name: 'ReplicationAgenda',
	components: {
		BIcon,
		UiIllustration,
		HeadlineMd,
		HeadlineSm,
		HeadlineXs,
		TextMd,
		TextSm,
		TextXs,
		BLine,
		Alert,
		UiButton,
		AgendaGroup,
		AgendaControls,
	},
	props: {
		scope: {
			type: String,
			default: AgendaScope.Section,
		},
		templateId: {
			type: Number,
			default: null,
		},
		// allows navigating to the rule template from a scheduled item (open-rule): containers declare it
		// where the template card is not open yet
		canOpenRule: {
			type: Boolean,
			default: false,
		},
		roleId: {
			type: String,
			default: null,
		},
		replicateActive: {
			type: Boolean,
			default: true,
		},
		replicateStatus: {
			type: String,
			default: null,
		},
		search: {
			type: String,
			default: '',
		},
		filter: {
			type: Object,
			default: () => ({}),
		},
		// the host grid slice is narrowed by its own filter (search, role, paused rules)
		sliceFiltered: {
			type: Boolean,
			default: false,
		},
		range: {
			type: Object,
			default: () => ({ from: null, to: null }),
		},
		statusFilter: {
			type: String,
			default: AgendaEffStatus.All,
		},
		grouping: {
			type: String,
			default: AgendaGrouping.Day,
		},
		// popup window scale (day/week/month): drives the header label
		granularity: {
			type: String,
			default: AgendaGranularity.Week,
		},
		variant: {
			type: String,
			default: AgendaVariant.Panel,
		},
		tzOffset: {
			type: Number,
			default: 0,
		},
		readonly: {
			type: Boolean,
			default: false,
		},
		limit: {
			type: Number,
			default: 20,
		},
		title: {
			type: String,
			default: '',
		},
		showClose: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['open-task', 'open-rule', 'close', 'update:range', 'update:statusFilter'],
	setup(): Object
	{
		return {
			Outline,
			IllustrationName,
			AgendaScope,
			AgendaVariant,
			AgendaGrouping,
			AlertDesign,
			AirButtonStyle,
			ButtonSize,
		};
	},
	data(): Object
	{
		return {
			isLoadingMore: false,
		};
	},
	computed: {
		state(): Object
		{
			return this.store.state;
		},
		counts(): Object
		{
			return this.state.counts;
		},
		isLoading(): boolean
		{
			return this.state.isLoading;
		},
		hasError(): boolean
		{
			return this.state.hasError;
		},
		flatItems(): Object[]
		{
			return flattenGroups(this.state.groups);
		},
		isEmpty(): boolean
		{
			return !this.isLoading && !this.hasError && this.flatItems.length === 0;
		},
		hasFutureContinuation(): boolean
		{
			return this.state.cursor[AgendaDataGroup.Future] !== null;
		},
		// any narrowing or a future beyond the window keeps the generic empty state with its actions
		showPanelEmptyState(): boolean
		{
			return this.isEmpty
				&& this.variant === AgendaVariant.Panel
				&& !this.sliceFiltered
				&& this.statusFilter === AgendaEffStatus.All
				&& (this.range?.from ?? null) === null
				&& (this.range?.to ?? null) === null
				&& !this.hasFutureContinuation
			;
		},
		// grouping='day': flat list of day groups (panel)
		dayGroups(): Object[]
		{
			return groupByDay(this.flatItems, this.nowTs, this.tzOffset);
		},
		// grouping='week', drawer: history (past) and upcoming sections
		weekSections(): Object
		{
			const { past, upcoming } = splitHistoryUpcoming(this.flatItems);

			return {
				past: groupByWeek(past, this.tzOffset, 'p'),
				upcoming: groupByWeek(upcoming, this.tzOffset, 'u'),
				upcomingCount: upcoming.length,
			};
		},
		// grouping='week', popover: single read-only flow of weeks
		weekGroups(): Object[]
		{
			return groupByWeek(this.flatItems, this.tzOffset, 'w');
		},
		useWeek(): boolean
		{
			return this.grouping === AgendaGrouping.Week;
		},
		useCards(): boolean
		{
			return this.variant === AgendaVariant.Drawer;
		},
		showControls(): boolean
		{
			return !this.readonly && this.variant !== AgendaVariant.Popover;
		},
		// the popover row carries its own date, so the group heading above it only repeats it
		showGroupHeaders(): boolean
		{
			return this.variant !== AgendaVariant.Popover;
		},
		todayCount(): number
		{
			return this.state.groups.today.length;
		},
		popoverSummary(): string
		{
			const completed = this.counts.completed ?? 0;
			const created = this.counts.created ?? 0;

			return this.loc('TASKS_V2_REPLICATION_AGENDA_POPOVER_SUMMARY')
				.replace('#COMPLETED#', String(completed))
				.replace('#CREATED#', String(created));
		},
		popoverRangeLabel(): string
		{
			if (this.range?.from === null || this.range?.to === null)
			{
				return '';
			}

			if (this.granularity === AgendaGranularity.Day)
			{
				return dayShortLabel(this.range.from, this.tzOffset);
			}

			if (this.granularity === AgendaGranularity.Month)
			{
				return this.monthLabel(this.range.from);
			}

			return rangeLabel(this.range.from, this.range.to, this.tzOffset);
		},
		emptyText(): string
		{
			return this.loc(AgendaEmptyLocMessage[this.statusFilter] ?? AgendaEmptyLocMessage[AgendaEffStatus.All]);
		},
		requestKey(): string
		{
			return JSON.stringify({
				scope: this.scope,
				templateId: this.templateId,
				roleId: this.roleId,
				replicateActive: this.replicateActive,
				replicateStatus: this.scope === AgendaScope.Section ? this.replicateStatus : null,
				search: this.scope === AgendaScope.Section ? this.search.trim() : null,
				filter: this.scope === AgendaScope.Section ? this.filter : null,
				from: this.range?.from ?? null,
				to: this.range?.to ?? null,
				statusFilter: this.statusFilter,
				tzOffset: this.tzOffset,
				limit: this.limit,
			});
		},
	},
	watch: {
		requestKey(): void { void this.reload(); },
	},
	created(): void
	{
		// store is a non-reactive container with its own reactive state (no private #fields)
		this.store = new AgendaStore();
		this.nowTs = Math.floor(Date.now() / 1000);
		this.hasInitialScroll = false;
	},
	mounted(): void
	{
		void this.reload();
	},
	methods: {
		buildProps(): Object
		{
			return {
				scope: this.scope,
				templateId: this.templateId,
				roleId: this.roleId,
				replicateActive: this.replicateActive,
				replicateStatus: this.replicateStatus,
				search: this.search,
				filter: this.filter,
				range: this.range,
				statusFilter: this.statusFilter,
				tzOffset: this.tzOffset,
				limit: this.limit,
			};
		},
		async reload(): Promise<void>
		{
			const requestKey = this.requestKey;
			this.nowTs = Math.floor(Date.now() / 1000);
			const loaded = await this.store.load(this.buildProps());
			if (!loaded || this.variant === AgendaVariant.Popover || this.hasInitialScroll)
			{
				return;
			}

			await this.$nextTick();
			if (requestKey !== this.requestKey || this.variant === AgendaVariant.Popover)
			{
				return;
			}

			this.hasInitialScroll = this.positionInitialScroll();
		},
		positionInitialScroll(): boolean
		{
			const scrollContainer = this.$refs.scroll;
			if (!scrollContainer)
			{
				return false;
			}

			const todayItem = scrollContainer.querySelector('[data-agenda-item-today]');
			const futureItem = scrollContainer.querySelector('[data-agenda-item-future]');
			const target = scrollContainer.querySelector('[data-agenda-group-today]')
				?? todayItem?.closest('.tasks-replication-agenda-group')
				?? todayItem
				?? scrollContainer.querySelector('[data-agenda-group-future]')
				?? futureItem?.closest('.tasks-replication-agenda-group')
				?? futureItem;

			if (!target)
			{
				scrollContainer.scrollTop = scrollContainer.scrollHeight;

				return true;
			}

			const scrollRect = scrollContainer.getBoundingClientRect();
			const targetRect = target.getBoundingClientRect();
			scrollContainer.scrollTop += targetRect.top - scrollRect.top;

			return true;
		},
		async handleScroll(event: Event): Promise<void>
		{
			if (this.isLoadingMore || this.hasError)
			{
				return;
			}

			const el = event.target;
			const reachedBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - SCROLL_THRESHOLD;
			if (!reachedBottom)
			{
				return;
			}

			this.isLoadingMore = true;
			try
			{
				const props = this.buildProps();
				for (const group of AgendaLazyGroups)
				{
					// eslint-disable-next-line no-await-in-loop
					await this.store.loadMore(group, props);
					if (this.hasError)
					{
						break;
					}
				}
			}
			finally
			{
				this.isLoadingMore = false;
			}
		},
		async handleLoadLater(): Promise<void>
		{
			if (this.isLoadingMore || this.hasError || !this.hasFutureContinuation)
			{
				return;
			}

			this.isLoadingMore = true;
			try
			{
				await this.store.loadMore(AgendaDataGroup.Future, this.buildProps());
			}
			finally
			{
				this.isLoadingMore = false;
			}
		},
		handleOpen(item: Object): void
		{
			if (isRealizedItem(item))
			{
				this.$emit('open-task', item.taskId);
			}
			else
			{
				this.$emit('open-rule', item.templateId);
			}
		},
		handleUpdateRange(range: Object): void
		{
			this.$emit('update:range', range);
		},
		handleUpdateStatusFilter(value: string): void
		{
			this.$emit('update:statusFilter', value);
		},
		// header of the month-scale popup; viewer-tz month parts -> local date for DateTimeFormat,
		// following the PeriodsRow pattern
		monthLabel(fromTs: number): string
		{
			const viewerTz = new Date((fromTs + this.tzOffset) * 1000);
			const local = new Date(viewerTz.getUTCFullYear(), viewerTz.getUTCMonth(), 1);

			return Text.capitalize(DateTimeFormat.format('F Y', local));
		},
	},
	template: `
		<div
			class="tasks-replication-agenda"
			data-testid="tasks-replication-agenda"
			:class="'--' + variant"
			:aria-busy="isLoading || isLoadingMore ? 'true' : undefined"
		>
			<div v-if="variant === AgendaVariant.Panel" class="tasks-replication-agenda__head">
				<HeadlineXs tag="h2">{{ loc('TASKS_V2_REPLICATION_AGENDA_TITLE') }}</HeadlineXs>
				<span v-if="todayCount > 0" class="tasks-replication-agenda__badge">
					{{ loc('TASKS_V2_REPLICATION_AGENDA_TODAY_BADGE').replace('#COUNT#', todayCount) }}
				</span>
				<button
					class="tasks-replication-agenda__close"
					data-testid="tasks-replication-agenda-close"
					type="button"
					:aria-label="loc('TASKS_V2_REPLICATION_AGENDA_CLOSE')"
					@click="$emit('close')"
				>
					<BIcon
						:name="Outline.CROSS_L"
						:size="20"
						hoverableAlt
						aria-hidden="true"
					/>
				</button>
			</div>

			<div v-else-if="variant === AgendaVariant.Drawer" class="tasks-replication-agenda__head --drawer">
				<div class="tasks-replication-agenda__head-titles">
					<HeadlineMd tag="h2">{{ loc('TASKS_V2_REPLICATION_AGENDA_DRAWER_TITLE') }}</HeadlineMd>
					<TextSm v-if="title" class="tasks-replication-agenda__subtitle">{{ title }}</TextSm>
				</div>
				<button
					v-if="showClose"
					class="tasks-replication-agenda__close"
					data-testid="tasks-replication-agenda-close"
					type="button"
					:aria-label="loc('TASKS_V2_REPLICATION_AGENDA_CLOSE')"
					@click="$emit('close')"
				>
					<BIcon
						:name="Outline.CROSS_L"
						:size="20"
						hoverableAlt
						aria-hidden="true"
					/>
				</button>
			</div>

			<div v-else class="tasks-replication-agenda__head --popover">
				<TextSm tag="h2" accent>{{ popoverRangeLabel }}</TextSm>
				<TextXs class="tasks-replication-agenda__summary">{{ popoverSummary }}</TextXs>
			</div>

			<AgendaControls
				v-if="showControls"
				:range="range"
				:statusFilter="statusFilter"
				:counts="counts"
				:tzOffset="tzOffset"
				@update:range="handleUpdateRange"
				@update:statusFilter="handleUpdateStatusFilter"
			/>

			<div
				ref="scroll"
				class="tasks-replication-agenda__scroll"
				data-testid="tasks-replication-agenda-list"
				:class="{ '--panel-empty': showPanelEmptyState }"
				@scroll="handleScroll"
			>
				<div
					v-if="hasError"
					class="tasks-replication-agenda__error"
					data-testid="tasks-replication-agenda-load-error"
					role="alert"
				>
					<Alert :design="AlertDesign.tintedAlert">
						<div class="tasks-replication-agenda__error-content">
							<span>{{ loc('TASKS_V2_REPLICATION_AGENDA_LOAD_ERROR') }}</span>
							<UiButton
								:text="loc('TASKS_V2_REPLICATION_AGENDA_RETRY')"
								:size="ButtonSize.SMALL"
								:style="AirButtonStyle.TINTED"
								:dataset="{ testid: 'tasks-replication-agenda-load-error-retry' }"
								@click="reload"
							/>
						</div>
					</Alert>
				</div>
				<div
					v-if="isLoading"
					class="tasks-replication-agenda__loader"
					role="status"
					aria-live="polite"
				>
					<span class="tasks-replication-agenda__loader-status">
						{{ loc('TASKS_V2_REPLICATION_AGENDA_LOADING') }}
					</span>
					<BLine v-for="n in 4" :key="n" :height="44" :radius="8"/>
				</div>

				<div
					v-else-if="showPanelEmptyState"
					class="tasks-replication-agenda__panel-empty"
					data-testid="recurring-empty-no-schedule-body"
				>
					<UiIllustration
						data-testid="recurring-empty-no-schedule-image"
						:name="IllustrationName.USER_SCHEDULE"
						:size="112"
						aria-label=""
					/>
					<HeadlineMd
						class="tasks-replication-agenda__panel-empty-title"
						data-testid="recurring-empty-no-schedule-title"
						tag="h3"
						align="center"
					>
						{{ loc('TASKS_V2_REPLICATION_AGENDA_PANEL_EMPTY_TITLE') }}
					</HeadlineMd>
					<TextMd
						class="tasks-replication-agenda__panel-empty-description"
						data-testid="recurring-empty-no-schedule-desc"
						align="center"
					>
						{{ loc('TASKS_V2_REPLICATION_AGENDA_PANEL_EMPTY_DESCRIPTION') }}
					</TextMd>
				</div>

				<div v-else-if="isEmpty" class="tasks-replication-agenda__empty">
					<BIcon
						:name="Outline.CALENDAR"
						:size="40"
						color="var(--ui-color-base-40)"
						aria-hidden="true"
					/>
					<TextSm align="center">{{ emptyText }}</TextSm>
					<UiButton
						v-if="hasFutureContinuation"
						:text="loc('TASKS_V2_REPLICATION_AGENDA_LOAD_LATER')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.TINTED"
						:loading="isLoadingMore"
						:disabled="isLoadingMore"
						:dataset="{ testid: 'tasks-replication-agenda-load-later' }"
						@click="handleLoadLater"
					/>
				</div>

				<template v-else-if="flatItems.length > 0 && useWeek && variant === AgendaVariant.Drawer">
					<AgendaGroup
						v-for="group in weekSections.past"
						:key="group.key"
						:title="group.title"
						:items="group.items"
						:scope="scope"
						:variant="variant"
						:canOpenRule="canOpenRule"
						:showHeader="showGroupHeaders"
						:tzOffset="tzOffset"
						card
						@open="handleOpen"
					/>
					<div v-if="weekSections.upcomingCount > 0" class="tasks-replication-agenda__section-title">
						<TextXs tag="h3" accent>{{ loc('TASKS_V2_REPLICATION_AGENDA_UPCOMING') }}</TextXs>
						<TextXs class="tasks-replication-agenda__section-count">{{ weekSections.upcomingCount }}</TextXs>
					</div>
					<AgendaGroup
						v-for="group in weekSections.upcoming"
						:key="group.key"
						:title="group.title"
						:items="group.items"
						:scope="scope"
						:variant="variant"
						:canOpenRule="canOpenRule"
						:showHeader="showGroupHeaders"
						:tzOffset="tzOffset"
						card
						@open="handleOpen"
					/>
				</template>

				<template v-else-if="flatItems.length > 0 && useWeek">
					<AgendaGroup
						v-for="group in weekGroups"
						:key="group.key"
						:title="group.title"
						:items="group.items"
						:scope="scope"
						:variant="variant"
						:canOpenRule="canOpenRule"
						:showHeader="showGroupHeaders"
						:tzOffset="tzOffset"
						@open="handleOpen"
					/>
				</template>

				<template v-else-if="flatItems.length > 0">
					<AgendaGroup
						v-for="group in dayGroups"
						:key="group.key"
						:title="group.title"
						:items="group.items"
						:scope="scope"
						:variant="variant"
						:canOpenRule="canOpenRule"
						:showHeader="showGroupHeaders"
						:isToday="group.isToday"
						:isFuture="group.isFuture"
						:tzOffset="tzOffset"
						@open="handleOpen"
					/>
				</template>
			</div>
		</div>
	`,
};

import { Loc, Text } from 'main.core';
import { AirButtonStyle, ButtonSize } from 'ui.buttons';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { UI } from 'ui.notification';
import { BLine } from 'ui.system.skeleton.vue';
import { HeadlineMd, TextMd, TextSm } from 'ui.system.typography.vue';
import { Button as UiButton } from 'ui.vue3.components.button';
import { mapActions, mapState } from 'ui.vue3.pinia';

import { diagramStore as useDiagramStore } from '../../../../entities/blocks';
import { useChangeHistoryStore } from '../../../../entities/blocks/stores/change-history';
import { ChangeFeedChangeRow } from './change-feed-change-row';
import { ChangeFeedEventRow } from './change-feed-event-row';
import { ChangeFeedGroupHeader } from './change-feed-group-header';
import { ChangeFeedToggleRow } from './change-feed-toggle-row';
import { type FeedRow, buildDisplayRows } from './change-feed-view-model';

const NOTIFICATION_HIDE_DELAY = 4000;

const SKELETON_ROWS = 4;
const SKELETON_LINE_HEIGHT = 48;
const EMPTY_ICON_SIZE = 40;
const ERROR_ICON_SIZE = 20;

/** A burst of writes of the journal is worth one re-read of the feed, not one per write. */
const FEED_REFRESH_DELAY = 1000;

// @vue/component
export const ChangeHistoryPanel = {
	name: 'ChangeHistoryPanel',
	emits: ['accessDenied'],
	components: {
		BIcon,
		BLine,
		ChangeFeedChangeRow,
		ChangeFeedEventRow,
		ChangeFeedGroupHeader,
		ChangeFeedToggleRow,
		HeadlineMd,
		TextMd,
		TextSm,
		UiButton,
	},
	setup(): Object
	{
		return {
			AirButtonStyle,
			ButtonSize,
			EMPTY_ICON_SIZE,
			ERROR_ICON_SIZE,
			Outline,
			SKELETON_ROWS,
			SKELETON_LINE_HEIGHT,
		};
	},
	data(): Object
	{
		return {
			isActive: true,
			requestedChangeAt: null,
		};
	},
	computed: {
		...mapState(useDiagramStore, ['templateId', 'lastRecordedChangeAt']),
		...mapState(useChangeHistoryStore, [
			'events',
			'userNames',
			'isLoading',
			'errorMessage',
			'isAccessDenied',
			'isEmpty',
			'hasNextPage',
			'expandedEventIds',
			'eventDetails',
			'feedRows',
		]),
		hasEvents(): boolean
		{
			return this.events.length > 0;
		},
		isSkeletonShown(): boolean
		{
			return this.isLoading && !this.hasEvents;
		},
		rows(): Array<FeedRow>
		{
			return buildDisplayRows(this.feedRows, {
				userNames: this.userNames,
				expandedEventIds: this.expandedEventIds,
				eventDetails: this.eventDetails,
			});
		},
	},
	watch: {
		/**
		 * The window stays open while a person edits, so the feed follows the writes of the journal
		 * instead of showing what the history looked like when it was opened.
		 */
		lastRecordedChangeAt(): void
		{
			this.scheduleRefresh();
		},
		/**
		 * The store has already dropped the journal it was showing; the window is what is left to close,
		 * and the reason is told outside it because it goes away with it.
		 */
		isAccessDenied(isDenied: boolean): void
		{
			if (!isDenied)
			{
				return;
			}

			UI.Notification.Center.notify({
				content: Text.encode(this.errorMessage),
				autoHideDelay: NOTIFICATION_HIDE_DELAY,
			});
			this.$emit('accessDenied');
		},
	},
	created(): void
	{
		this.refreshTimerId = null;
	},
	mounted(): void
	{
		this.loadFeed();
	},
	/**
	 * A failed read leaves the feed stale even when the journal has not moved since, so coming back to
	 * the tab retries it.
	 */
	activated(): void
	{
		this.isActive = true;
		if (this.requestedChangeAt !== this.lastRecordedChangeAt || this.errorMessage !== null)
		{
			this.loadFeed();
		}
	},
	deactivated(): void
	{
		this.isActive = false;
		clearTimeout(this.refreshTimerId);
	},
	unmounted(): void
	{
		clearTimeout(this.refreshTimerId);
		this.reset();
	},
	methods: {
		...mapActions(useChangeHistoryStore, ['loadEvents', 'loadNextPage', 'toggleEventDetails', 'reset']),
		/**
		 * A panel hidden behind the other tab does no work: it catches up with the journal when it
		 * comes back into view.
		 */
		scheduleRefresh(): void
		{
			if (!this.isActive)
			{
				return;
			}

			clearTimeout(this.refreshTimerId);
			this.refreshTimerId = setTimeout(this.loadFeed, FEED_REFRESH_DELAY);
		},
		loadFeed(): void
		{
			this.requestedChangeAt = this.lastRecordedChangeAt;
			void this.loadEvents(this.templateId);
		},
		loc(phraseCode: string, replacements: ?Object = null): string
		{
			return Loc.getMessage(phraseCode, replacements) ?? '';
		},
	},
	template: `
		<div
			class="bizprocdesigner-change-history"
			data-testid="bizprocdesigner-editor-change-history"
		>
			<div v-if="errorMessage" class="bizprocdesigner-change-history__error">
				<BIcon
					class="bizprocdesigner-change-history__error-icon"
					:name="Outline.EXCLAMATION_CIRCLE"
					:size="ERROR_ICON_SIZE"
				/>
				<TextSm
					role="alert"
					class="bizprocdesigner-change-history__error-text"
					data-testid="bizprocdesigner-editor-change-history-error"
				>
					{{ errorMessage }}
				</TextSm>
				<UiButton
					:text="loc('BIZPROCDESIGNER_EDITOR_HISTORY_ACTION_RETRY')"
					:size="ButtonSize.EXTRA_SMALL"
					:style="AirButtonStyle.OUTLINE"
					:dataset="{ testid: 'bizprocdesigner-editor-change-history-retry' }"
					@click="loadFeed"
				/>
			</div>
			<div
				v-if="isSkeletonShown"
				class="bizprocdesigner-change-history__skeleton"
				data-testid="bizprocdesigner-editor-change-history-loading"
			>
				<BLine
					v-for="line in SKELETON_ROWS"
					:key="line"
					:height="SKELETON_LINE_HEIGHT"
				/>
			</div>
			<ul
				v-else-if="hasEvents"
				class="bizprocdesigner-change-history__feed"
				data-testid="bizprocdesigner-editor-change-history-feed"
			>
				<template v-for="row in rows" :key="row.key">
					<ChangeFeedGroupHeader v-if="row.type === 'group'" :row="row"/>
					<ChangeFeedChangeRow v-else-if="row.type === 'change'" :row="row"/>
					<ChangeFeedToggleRow
						v-else-if="row.type === 'toggle'"
						:row="row"
						@toggle="toggleEventDetails(templateId, $event)"
					/>
					<ChangeFeedEventRow v-else :row="row"/>
				</template>
			</ul>
			<div
				v-else-if="isEmpty"
				role="status"
				class="bizprocdesigner-change-history__empty"
				data-testid="bizprocdesigner-editor-change-history-empty"
			>
				<BIcon
					class="bizprocdesigner-change-history__empty-icon"
					:name="Outline.CLOCK_BACK"
					:size="EMPTY_ICON_SIZE"
				/>
				<HeadlineMd align="center">
					{{ loc('BIZPROCDESIGNER_EDITOR_HISTORY_EMPTY_TITLE') }}
				</HeadlineMd>
				<TextMd align="center">
					{{ loc('BIZPROCDESIGNER_EDITOR_HISTORY_EMPTY_TEXT') }}
				</TextMd>
			</div>
			<div v-if="hasNextPage" class="bizprocdesigner-change-history__more">
				<UiButton
					:text="loc('BIZPROCDESIGNER_EDITOR_HISTORY_ACTION_LOAD_MORE')"
					:size="ButtonSize.EXTRA_SMALL"
					:style="AirButtonStyle.OUTLINE"
					:loading="isLoading"
					:dataset="{ testid: 'bizprocdesigner-editor-change-history-load-more' }"
					@click="loadNextPage(templateId)"
				/>
			</div>
		</div>
	`,
};

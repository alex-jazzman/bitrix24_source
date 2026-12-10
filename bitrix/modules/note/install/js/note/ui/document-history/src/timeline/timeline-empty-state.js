import { LiveAnnouncer } from 'ui.a11y';
import { IllustrationName } from 'ui.system.illustration';
import { Illustration as UiIllustration } from 'ui.system.illustration.vue';
import { TextMd, TextSm } from 'ui.system.typography.vue';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';

import './timeline-empty-state.css';

const GRAPHIC_SIZE = 80;

/**
 * The panel with nothing to list. The states tell different stories: a document nobody has changed
 * yet is waiting for its first edit, a feed narrowed by the type filter is hiding what it holds — so
 * it offers a way out — and a feed over a history not loaded to its end has simply not met a match
 * yet, so it offers to load further rather than claim there is nothing.
 */
export const TimelineEmptyStateComponent = {
	name: 'NoteDocumentHistoryEmptyState',
	inheritAttrs: false,
	components: {
		UiIllustration,
		UiButton,
		TextMd,
		TextSm,
	},
	props: {
		// The feed is empty because the reader narrowed it, not because the document has no history.
		// Any narrowing counts, an empty selection included — there is no separate story for it.
		narrowed: {
			type: Boolean,
			default: false,
		},
		// Nothing to list so far, but the server still holds history that is not loaded.
		pending: {
			type: Boolean,
			default: false,
		},
		messages: {
			/** @type HistoryMessages */
			type: Object,
			required: true,
		},
	},
	emits: ['reset', 'load-more'],
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize, GRAPHIC_SIZE };
	},
	computed: {
		illustrationName(): string
		{
			return this.narrowed ? IllustrationName.EMPTY_SEARCH : IllustrationName.TIMELINE;
		},
		title(): string
		{
			if (this.pending)
			{
				return this.messages.historyEmptyPendingTitle;
			}

			return this.narrowed ? this.messages.historyEmptyFilteredTitle : this.messages.historyEmptyTitle;
		},
		description(): string
		{
			if (this.pending)
			{
				return this.messages.historyEmptyPendingDescription;
			}

			return this.narrowed
				? this.messages.historyEmptyFilteredDescription
				: this.messages.historyEmptyDescription
			;
		},
	},
	watch: {
		// A narrowed feed turns empty while the focus stays on the filter: the result is said aloud,
		// or a screen reader user does not learn that the list is gone.
		title: {
			handler(title: string): void
			{
				if (this.narrowed && title)
				{
					LiveAnnouncer.announce(title);
				}
			},
			immediate: true,
		},
	},
	// language=Vue
	template: `
		<div class="note-timeline-empty" data-testid="kb-change-history-web-empty-state">
			<UiIllustration
				class="note-timeline-empty__graphic"
				:name="illustrationName"
				:size="GRAPHIC_SIZE"
				data-testid="kb-change-history-web-empty-state-graphic"
			/>
			<TextMd
				accent
				align="center"
				class="note-timeline-empty__title"
				data-testid="kb-change-history-web-empty-state-title"
			>{{ title }}</TextMd>
			<TextSm
				align="center"
				class="note-timeline-empty__description"
				data-testid="kb-change-history-web-empty-state-description"
			>{{ description }}</TextSm>
			<!-- A history not loaded to its end is loaded further. Otherwise only the narrowed feed gets
			     an action, and it is a reset, not a call to create something: the history writes itself. -->
			<UiButton
				v-if="pending"
				class="note-timeline-empty__action"
				:text="messages.historyLoadMore"
				:style="AirButtonStyle.OUTLINE"
				:size="ButtonSize.SMALL"
				:dataset="{ testid: 'kb-change-history-web-empty-state-load-more' }"
				@click="$emit('load-more')"
			/>
			<UiButton
				v-else-if="narrowed"
				class="note-timeline-empty__action"
				:text="messages.historyEmptyFilteredAction"
				:style="AirButtonStyle.OUTLINE"
				:size="ButtonSize.SMALL"
				:dataset="{ testid: 'kb-change-history-web-empty-state-action' }"
				@click="$emit('reset')"
			/>
		</div>
	`,
};

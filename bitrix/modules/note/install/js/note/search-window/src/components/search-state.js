import { Loc } from 'main.core';
import { defineComponent } from 'ui.vue3';
import { TextSm } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';

const FILTER_KEYS = ['titleOnly', 'createdBy', 'updatedBy', 'createdWithin', 'updatedWithin'];

export function hasActiveFilters(state)
{
	return FILTER_KEYS.some((key) => Boolean(state.filter[key]));
}

/**
 * The text of the state of an answer without rows: too short a query, an error or nothing found.
 */
export function stateMessage(state, hasFilters = hasActiveFilters(state))
{
	if (state.status === 'tooShort')
	{
		return Loc.getMessage('NOTE_SEARCH_WINDOW_TOO_SHORT');
	}

	if (state.status === 'error')
	{
		return Loc.getMessage('NOTE_SEARCH_WINDOW_ERROR');
	}

	if (state.filter.collectionId)
	{
		return Loc.getMessage('NOTE_SEARCH_WINDOW_EMPTY_COLLECTION', {
			'#COLLECTION_TITLE#': state.collectionTitle,
		});
	}

	if (state.mode === 'recent' && !hasFilters)
	{
		return Loc.getMessage('NOTE_SEARCH_WINDOW_RECENT_EMPTY');
	}

	return Loc.getMessage('NOTE_SEARCH_WINDOW_EMPTY');
}

export const SearchState = defineComponent({
	name: 'NoteSearchWindowSearchState',
	components: { BIcon, TextSm, UiButton },
	props: { state: { type: Object, required: true } },
	emits: ['reset-filters', 'reset-collection', 'retry'],
	setup()
	{
		return { AirButtonStyle, ButtonSize, Loc, Outline };
	},
	computed: {
		hasFilters()
		{
			return hasActiveFilters(this.state);
		},
		message()
		{
			return stateMessage(this.state, this.hasFilters);
		},
		canReset()
		{
			return ['ready', 'loading', 'slow'].includes(this.state.status);
		},
		// The name of the base is cut on its own, so the words around it stay whole.
		collectionParts()
		{
			if (this.state.status !== 'ready' || !this.state.filter.collectionId)
			{
				return null;
			}

			const marker = '#COLLECTION_TITLE#';
			const [before, after = ''] = Loc.getMessage('NOTE_SEARCH_WINDOW_EMPTY_COLLECTION', { [marker]: marker })
				.split(marker);

			return { before, title: this.state.collectionTitle, after };
		},
		hint()
		{
			return this.canReset && this.hasFilters ? Loc.getMessage('NOTE_SEARCH_WINDOW_EMPTY_FILTERS_HINT') : '';
		},
	},
	template: `
		<div class="note-search-window__state" data-testid="note-search-state">
			<BIcon class="note-search-window__state-icon" :name="Outline.SEARCH" :size="40" aria-hidden="true"/>
			<TextSm v-if="collectionParts" class="note-search-window__state-message --collection"
				data-testid="note-search-state-message">
				<span>{{ collectionParts.before }}</span><span class="note-search-window__state-title"
					>{{ collectionParts.title }}</span><span>{{ collectionParts.after }}</span>
			</TextSm>
			<TextSm v-else class="note-search-window__state-message" data-testid="note-search-state-message">
				{{ message }}
			</TextSm>
			<TextSm v-if="hint" class="note-search-window__state-hint" data-testid="note-search-state-hint">
				{{ hint }}
			</TextSm>
			<div class="note-search-window__state-actions">
				<UiButton v-if="canReset && state.filter.collectionId"
					:text="Loc.getMessage('NOTE_SEARCH_WINDOW_SEARCH_ALL')"
					:style="AirButtonStyle.PLAIN_ACCENT" :size="ButtonSize.SMALL"
					@click="$emit('reset-collection')"/>
				<UiButton v-if="canReset && hasFilters"
					:text="Loc.getMessage('NOTE_SEARCH_WINDOW_RESET_FILTERS')"
					:style="AirButtonStyle.PLAIN_ACCENT" :size="ButtonSize.SMALL"
					@click="$emit('reset-filters')"/>
				<UiButton v-if="state.status === 'error'"
					:text="Loc.getMessage('NOTE_SEARCH_WINDOW_RETRY')"
					:style="AirButtonStyle.PLAIN_ACCENT" :size="ButtonSize.SMALL"
					@click="$emit('retry')"/>
			</div>
		</div>
	`,
});

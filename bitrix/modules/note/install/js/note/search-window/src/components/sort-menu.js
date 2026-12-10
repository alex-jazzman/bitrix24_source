import { Loc } from 'main.core';
import { defineComponent } from 'ui.vue3';
import { TextXs } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

import { SEARCH_SORTS } from '../model/search-window-model';

import { FilterMenu } from './filter-menu';

// The order of the found articles. The button stops its own presses: the menu closes on a press outside
// it, and the same press on the button would open it again.
export const SortMenu = defineComponent({
	name: 'NoteSearchWindowSortMenu',
	components: { FilterMenu, TextXs, BIcon },
	props: {
		state: { type: Object, required: true },
	},
	emits: ['sort', 'close', 'menu-toggle'],
	setup()
	{
		return { Loc, Outline };
	},
	data()
	{
		return { opened: false };
	},
	computed: {
		options()
		{
			return SEARCH_SORTS.map((id) => ({
				id, title: Loc.getMessage(`NOTE_SEARCH_WINDOW_SORT_${id.toUpperCase()}`),
			}));
		},
		title()
		{
			return this.options.find((row) => row.id === (this.state.sort ?? 'best')).title;
		},
	},
	methods: {
		toggle()
		{
			this.opened = !this.opened;
			this.$emit('menu-toggle', this.opened);
		},
		choose(row)
		{
			this.$emit('sort', row.id);
			this.closeMenu();
		},
		closeMenu(focus = true)
		{
			const wasOpened = this.opened;
			this.opened = false;
			if (wasOpened)
			{
				this.$emit('menu-toggle', false);
			}

			if (focus)
			{
				this.$emit('close');
			}
		},
	},
	template: `
		<div class="note-search-filter-bar__filter note-search-filter-bar__sort">
			<button type="button" class="note-search-filter-bar__button" data-testid="note-search-sort"
				:class="{ '--enabled': state.sort && state.sort !== 'best' }" :title="title"
				:aria-label="Loc.getMessage('NOTE_SEARCH_WINDOW_SORT_ARIA_LABEL')" :aria-description="title"
				aria-haspopup="listbox" :aria-expanded="opened" @pointerdown.stop @click.stop="toggle">
				<TextXs class="note-search-filter-bar__label">{{ title }}</TextXs>
				<BIcon :name="Outline.CHEVRON_DOWN_L" :size="16" aria-hidden="true"/>
			</button>
			<FilterMenu v-if="opened" :options="options" kind="settings" :selected-key="state.sort ?? 'best'"
				@choose="choose" @close="closeMenu()"/>
		</div>
	`,
});

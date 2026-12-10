import { Loc } from 'main.core';
import { defineComponent } from 'ui.vue3';
import { TextXs } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

import { ADDED_FILTERS } from '../model/search-window-model';

import { FilterMenu } from './filter-menu';

const FILTERS = ['collectionId', 'titleOnly', 'createdBy'];

export const FilterBar = defineComponent({
	name: 'NoteSearchWindowFilterBar',
	components: { FilterMenu, TextXs, BIcon },
	props: {
		state: { type: Object, required: true },
		menus: { type: Object, required: true },
	},
	emits: ['change', 'add-filter', 'drop-filter', 'close', 'menu-toggle', 'collection-title'],
	setup()
	{
		return { Loc, Outline };
	},
	data()
	{
		return { opened: null };
	},
	computed: {
		buttons()
		{
			return [...FILTERS, ...(this.state.addedFilters ?? [])].map((key) => ({ key, title: this.label(key) }));
		},
		missingFilters()
		{
			return ADDED_FILTERS.filter((key) => !(this.state.addedFilters ?? []).includes(key))
				.map((id) => ({ id, title: this.label(id), icon: this.icon(id) }));
		},
		menuModel()
		{
			if (this.opened === 'collectionId')
			{
				return this.menus.collection;
			}

			return ['createdBy', 'updatedBy'].includes(this.opened) ? this.menus.people : null;
		},
		kind()
		{
			if (this.opened === 'collectionId')
			{
				return 'collection';
			}

			return ['createdBy', 'updatedBy'].includes(this.opened) ? 'people' : 'settings';
		},
		placeholder()
		{
			return Loc.getMessage(this.kind === 'collection'
				? 'NOTE_SEARCH_WINDOW_FILTER_COLLECTION_SEARCH_ARIA_LABEL'
				: 'NOTE_SEARCH_WINDOW_FILTER_PEOPLE_SEARCH_ARIA_LABEL');
		},
		selectedKey()
		{
			return this.state.filter[this.opened] ?? (this.opened === 'collectionId' ? 'all' : 'anyone');
		},
		periods()
		{
			return [
				{ id: 'anyone', type: 'period', title: Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_WHENEVER') },
				{ id: 'week', type: 'period', title: Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_WEEK') },
				{ id: 'month', type: 'period', title: Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_MONTH') },
			];
		},
	},
	methods: {
		label(key)
		{
			const value = this.state.filter[key];
			if (key === 'collectionId')
			{
				return value ? this.state.collectionTitle : Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_ALL');
			}
			const suffix = {
				titleOnly: 'TITLE_ONLY',
				createdBy: 'CREATOR',
				updatedBy: 'EDITOR',
				createdWithin: 'CREATED',
				updatedWithin: 'UPDATED',
			}[key];
			if (['createdBy', 'updatedBy'].includes(key) && value)
			{
				const isCreator = key === 'createdBy';
				// The row of the current user is titled «Я» in the menu; the button names the person.
				const person = this.menus.people.state.rows.find((row) => row.id === value);
				const name = person?.name ?? person?.title ?? this.state.peopleNames?.[value] ?? '';

				return Loc.getMessage(
					isCreator ? 'NOTE_SEARCH_WINDOW_FILTER_CREATOR_VALUE' : 'NOTE_SEARCH_WINDOW_FILTER_EDITOR_VALUE',
					{ '#USER_NAME#': name },
				);
			}

			if (['createdWithin', 'updatedWithin'].includes(key) && value)
			{
				return Loc.getMessage(`NOTE_SEARCH_WINDOW_FILTER_${suffix}_${value.toUpperCase()}`);
			}

			return Loc.getMessage(`NOTE_SEARCH_WINDOW_FILTER_${suffix}`);
		},
		icon(key)
		{
			return {
				collectionId: Outline.KNOWLEDGE_BASE,
				titleOnly: Outline.TEXT,
				createdBy: Outline.PERSON,
				updatedBy: Outline.EDIT_M,
				createdWithin: Outline.CALENDAR,
				updatedWithin: Outline.CLOCK,
			}[key];
		},
		toggle(key)
		{
			const wasOpened = this.opened === key;
			// Closing an empty added filter takes its button away: the focus goes back to the query, not to the page.
			this.closeMenu(wasOpened && ADDED_FILTERS.includes(key) && !this.state.filter[key]);
			if (key === 'titleOnly')
			{
				this.$emit('change', { titleOnly: !this.state.filter.titleOnly });
				this.$emit('close');

				return;
			}

			if (!wasOpened)
			{
				this.opened = key;
				this.menuModel?.setQuery('');
				this.$emit('menu-toggle', true);
			}
		},
		async add(row)
		{
			this.closeMenu(false);
			this.$emit('add-filter', row.id);
			await this.$nextTick();
			this.toggle(row.id);
		},
		choose(row)
		{
			const key = this.opened;
			const value = ['all', 'anyone'].includes(row.type) || row.id === 'anyone' ? null : row.id;
			if (key === 'collectionId')
			{
				this.$emit('collection-title', value ? row.title : '');
			}

			if (!value && ADDED_FILTERS.includes(key))
			{
				this.$emit('drop-filter', key);
			}
			else
			{
				const isPerson = ['createdBy', 'updatedBy'].includes(key);
				this.$emit('change', { [key]: value }, isPerson ? { [value]: row.name ?? row.title } : null);
			}
			this.closeMenu(true, false);
		},
		closeMenu(focus = true, dropEmpty = true)
		{
			const key = this.opened;
			this.opened = null;
			if (dropEmpty && ADDED_FILTERS.includes(key) && !this.state.filter[key])
			{
				this.$emit('drop-filter', key);
			}
			this.$emit('menu-toggle', false);
			if (focus)
			{
				this.$emit('close');
			}
		},
		clear(key)
		{
			this.closeMenu(false, false);
			if (key === 'collectionId')
			{
				this.$emit('collection-title', '');
			}

			if (ADDED_FILTERS.includes(key))
			{
				this.$emit('drop-filter', key);
			}
			else
			{
				this.$emit('change', { [key]: key === 'titleOnly' ? false : null });
			}
			this.$emit('close');
		},
		closeFrom(key)
		{
			if (this.opened === key)
			{
				this.closeMenu();
			}
		},
	},
	template: `
		<div class="note-search-filter-bar">
			<div v-for="button in buttons" :key="button.key" class="note-search-filter-bar__filter"
				:class="{ '--clearable': Boolean(state.filter[button.key]) }">
				<button type="button" class="note-search-filter-bar__button" :title="button.title"
					:data-testid="'note-search-filter-' + button.key"
					:class="{ '--enabled': Boolean(state.filter[button.key]) }"
					:aria-pressed="button.key === 'titleOnly' ? Boolean(state.filter.titleOnly) : null"
					:aria-haspopup="button.key === 'titleOnly' ? null : 'listbox'"
					:aria-expanded="button.key === 'titleOnly' ? null : opened === button.key" @click="toggle(button.key)">
					<BIcon :name="icon(button.key)" :size="16" aria-hidden="true"/>
					<TextXs class="note-search-filter-bar__label">{{ button.title }}</TextXs>
				</button>
				<button v-if="state.filter[button.key]" type="button" class="note-search-filter-bar__clear"
					:data-testid="'note-search-filter-clear-' + button.key"
					:aria-label="Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_CLEAR', { '#FILTER#': button.title })"
					:title="Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_CLEAR', { '#FILTER#': button.title })"
					@click="clear(button.key)">
					<BIcon :name="Outline.CROSS_S" :size="16" aria-hidden="true"/>
				</button>
				<FilterMenu v-if="opened === button.key" :key="opened" :model="menuModel" :options="periods"
					:selected-key="selectedKey" :kind="kind" :search-placeholder="placeholder"
					@choose="choose" @close="closeFrom(button.key)"/>
			</div>
			<div v-if="missingFilters.length > 0" class="note-search-filter-bar__filter">
				<button type="button" class="note-search-filter-bar__button" data-testid="note-search-add-filter"
					aria-haspopup="listbox" :aria-expanded="opened === 'add'" @click="toggle('add')">
					<BIcon :name="Outline.PLUS_L" :size="16" aria-hidden="true"/>
					<TextXs>{{ Loc.getMessage('NOTE_SEARCH_WINDOW_ADD_FILTER') }}</TextXs>
				</button>
				<FilterMenu v-if="opened === 'add'" key="add" :options="missingFilters" kind="settings"
					@choose="add" @close="closeFrom('add')"/>
			</div>
		</div>
	`,
});

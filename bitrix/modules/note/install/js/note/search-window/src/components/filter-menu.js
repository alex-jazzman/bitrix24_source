import { Dom, Event, Loc } from 'main.core';
import { defineComponent } from 'ui.vue3';
import { BLine } from 'ui.system.skeleton.vue';
import { TextSm } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { NoteAvatarStack } from 'note.ui.avatar-stack';
import { SearchInput } from './search-input';
import { participant } from '../utils/participant';

let nextId = 0;

export function filterRowKey(row)
{
	return String(row.id ?? row.type);
}

export const FilterMenu = defineComponent({
	name: 'NoteSearchWindowFilterMenu',
	components: { SearchInput, BLine, TextSm, BIcon, NoteAvatarStack },
	props: {
		model: { type: Object, default: null },
		options: { type: Array, default: () => [] },
		selectedKey: { type: [String, Number], default: '' },
		searchPlaceholder: { type: String, default: '' },
		kind: { type: String, default: 'collection' },
		closeOnOutside: { type: Boolean, default: true },
	},
	emits: ['choose', 'close'],
	setup()
	{
		return { Loc, Outline, filterRowKey, participant };
	},
	data()
	{
		nextId++;

		return { listId: `note-search-window-filter-${nextId}`, optionIndex: 0 };
	},
	computed: {
		rows()
		{
			return this.model ? this.model.state.rows : this.options;
		},
		loading()
		{
			return this.model?.state.status === 'loading';
		},
		// The rows on screen stay dimmed while the next answer is awaited; only an empty list waits on the skeleton.
		skeleton()
		{
			return this.loading && this.rows.length === 0;
		},
		activeIndex()
		{
			return this.model ? this.model.state.activeIndex : this.optionIndex;
		},
		activeId()
		{
			return !this.loading && this.rows[this.activeIndex] ? `${this.listId}-${this.activeIndex}` : null;
		},
	},
	watch: {
		loading(loading)
		{
			const list = this.$refs.list;
			Dom.style(list, 'min-height', loading ? `${list.offsetHeight}px` : null);
		},
		activeId()
		{
			this.syncAria();
			this.$nextTick(() => {
				this.$el.querySelector('.note-search-filter-menu__row.--active')?.scrollIntoView({ block: 'nearest' });
			});
		},
	},
	mounted()
	{
		this.optionIndex = Math.max(0, this.rows.findIndex((row) => filterRowKey(row) === String(this.selectedKey)));
		this.syncAria();
		if (this.model)
		{
			this.$refs.input.focus();
		}
		else
		{
			this.$refs.list.focus();
		}

		this.onOutside = (event) => {
			if (!this.closeOnOutside)
			{
				return;
			}

			const path = event.composedPath();
			const bar = this.$el.closest('.note-search-filter-bar');
			const fromMenu = path.some((node) => node instanceof Element && Dom.hasClass(node, 'note-search-filter-menu'));
			if (path.includes(this.$el) || (bar && path.includes(bar) && fromMenu))
			{
				return;
			}

			const button = event.target.closest?.('.note-search-filter-bar__button');
			if (button && this.$el.closest('.note-search-filter-bar')?.contains(button))
			{
				return;
			}

			if (!event.composedPath().includes(this.$el))
			{
				this.$emit('close');
			}
		};
		Event.bind(document, 'pointerdown', this.onOutside);
		Event.bind(document, 'click', this.onOutside);
		this.constrainPosition();
		Event.bind(window, 'resize', this.constrainPosition);
	},
	beforeUnmount()
	{
		Event.unbind(document, 'pointerdown', this.onOutside);
		Event.unbind(document, 'click', this.onOutside);
		Event.unbind(window, 'resize', this.constrainPosition);
	},
	methods: {
		constrainPosition()
		{
			Dom.style(this.$el, 'transform', '');
			const container = this.$el.closest('.note-search-window')?.getBoundingClientRect();
			if (!container)
			{
				return;
			}
			const bounds = this.$el.getBoundingClientRect();
			const shift = Math.max(container.left + 8 - bounds.left, Math.min(0, container.right - 8 - bounds.right));
			Dom.style(this.$el, 'transform', `translateX(${shift}px)`);
		},
		syncAria()
		{
			const input = this.$el.querySelector('input');
			if (!input)
			{
				return;
			}
			input.setAttribute('role', 'combobox');
			input.setAttribute('aria-expanded', 'true');
			input.setAttribute('aria-controls', this.listId);
			input.setAttribute('aria-autocomplete', 'list');
			if (this.activeId)
			{
				input.setAttribute('aria-activedescendant', this.activeId);
			}
			else
			{
				input.removeAttribute('aria-activedescendant');
			}
		},
		moveSelection(direction)
		{
			if (this.model)
			{
				const { move } = this.model;
				move(direction);
			}
			else if (this.rows.length > 0)
			{
				this.optionIndex = (this.optionIndex + direction + this.rows.length) % this.rows.length;
			}
		},
		handleKeydown(event)
		{
			if (event.isComposing)
			{
				return;
			}

			if (event.key === 'Escape')
			{
				event.preventDefault();
				event.stopPropagation();
				this.$emit('close');
			}

			if (event.key === 'ArrowDown' || event.key === 'ArrowUp')
			{
				event.preventDefault();
				event.stopPropagation();
				this.moveSelection(event.key === 'ArrowDown' ? 1 : -1);
			}

			if (event.key === 'Enter')
			{
				event.preventDefault();
				event.stopPropagation();
				this.choose(this.rows[this.activeIndex]);
			}
		},
		choose(row)
		{
			if (row && !this.loading)
			{
				this.$emit('choose', row);
			}
		},
	},
	template: `
		<div class="note-search-filter-menu" @keydown="handleKeydown">
			<div v-if="model" class="note-search-filter-menu__search" @mousedown="$refs.input.focusFrom($event)">
				<SearchInput ref="input" :model-value="model.state.query"
					:placeholder="searchPlaceholder" :aria-label="searchPlaceholder"
					 @update:modelValue="model.setQuery"/>
			</div>
			<div :id="listId" ref="list" class="note-search-filter-menu__list" role="listbox"
				:class="{ '--stale': loading && !skeleton }"
				:tabindex="model ? -1 : 0" :aria-activedescendant="model ? null : activeId"
				:aria-busy="loading" :aria-label="Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_LIST_ARIA_LABEL')">
				<div v-if="skeleton" role="status" :aria-label="Loc.getMessage('NOTE_SEARCH_WINDOW_LOADING_ARIA')">
					<div v-for="index in 4" :key="index" class="note-search-filter-menu__skeleton" aria-hidden="true">
						<BLine :width="220" :height="16"/>
					</div>
				</div>
				<template v-else>
					<div v-for="(row, index) in rows" :id="listId + '-' + index" :key="filterRowKey(row)"
						:data-testid="'note-search-filter-option-' + filterRowKey(row)"
						class="note-search-filter-menu__row" :class="{ '--active': index === activeIndex }"
						role="option" :aria-selected="filterRowKey(row) === String(selectedKey)"
						@mousedown.prevent @click="choose(row)">
						<NoteAvatarStack v-if="kind === 'people' && row.id" class="note-search-avatar"
							:participants="[participant(row)]"
							:inline="true" :show-hints="false"/>
						<span v-else-if="kind === 'people' || kind === 'collection' || row.icon"
							class="note-search-filter-menu__icon"
							:class="{ '--anyone': kind === 'people' }" aria-hidden="true">
							<span v-if="row.emoji">{{ row.emoji }}</span>
							<BIcon v-else
								:name="row.icon || (kind === 'people' ? Outline.THREE_PERSONS : Outline.KNOWLEDGE_BASE)"
								:size="20"/>
						</span>
						<TextSm class="note-search-filter-menu__title" :title="row.title">{{ row.title }}</TextSm>
						<BIcon v-if="filterRowKey(row) === String(selectedKey)"
							class="note-search-filter-menu__check" :name="Outline.CHECK_M" :size="16" aria-hidden="true"/>
					</div>
				</template>
			</div>
			<TextSm v-if="!loading && rows.length === 0" class="note-search-filter-menu__empty" role="status">
				{{ Loc.getMessage('NOTE_SEARCH_WINDOW_EMPTY') }}
			</TextSm>
		</div>
	`,
});

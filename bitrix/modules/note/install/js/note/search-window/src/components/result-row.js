import { Loc, Text } from 'main.core';
import { defineComponent } from 'ui.vue3';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { TextSm, TextXs } from 'ui.system.typography.vue';
import 'ui.icon-set.outline';

import { formatPath } from '../utils/format-path';

/**
 * One line: the icon or emoji of the article and its title. The place of the article is told by the
 * preview; without the preview it follows the title after a dash, on the same line. A base found by its
 * name is signed as a base. The row is a link to it, so a new tab and the menu of a link are the browser's.
 */
export const ResultRow = defineComponent({
	name: 'NoteSearchWindowResultRow',
	components: { BIcon, TextSm, TextXs },
	props: {
		item: { type: Object, required: true },
		selected: { type: Boolean, default: false },
		collectionId: { type: Number, default: null },
		showPath: { type: Boolean, default: false },
		href: { type: String, default: null },
		disabled: { type: Boolean, default: false },
	},
	emits: ['select', 'open'],
	computed: {
		icon()
		{
			return this.item.type === 'collection' ? Outline.KNOWLEDGE_BASE : Outline.FILE;
		},
		titleHtml()
		{
			return this.item.titleHtml ?? Text.encode(this.item.title ?? '');
		},
		path()
		{
			return formatPath(this.item, this.collectionId);
		},
		suffix()
		{
			if (this.item.type === 'collection')
			{
				return Loc.getMessage('NOTE_SEARCH_WINDOW_COLLECTION_ROW');
			}

			return this.showPath && this.path.short
				? Loc.getMessage('NOTE_SEARCH_WINDOW_ROW_PATH', { '#PATH#': this.path.short })
				: ''
			;
		},
		// With the path hidden behind the preview, rows of the same title still differ for a screen reader.
		hiddenPath()
		{
			return !this.showPath && this.item.type !== 'collection' && this.$attrs.id ? this.path.short : '';
		},
	},
	methods: {
		// Only a plain left press is kept from the link: focus stays in the field. The middle button and the
		// context menu stay the browser's.
		press(event)
		{
			if (event.button === 0)
			{
				event.preventDefault();
			}
		},
		// A click with a modifier is the browser's (a new tab or window), and the window stays open.
		click(event)
		{
			if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
			{
				return;
			}

			event.preventDefault();
			this.$emit('open', this.item);
		},
	},
	template: `
		<a class="note-search-window__row" :class="{ '--selected': selected }"
			:data-testid="'note-search-' + item.type + '-' + (item.documentId || item.collectionId)"
			:href="href" role="option" tabindex="-1" :aria-selected="selected" :aria-disabled="disabled ? 'true' : null" draggable="false"
			:aria-describedby="hiddenPath ? $attrs.id + '-path' : null"
			@mousemove="selected || $emit('select')" @mousedown="press" @click="click">
			<div class="note-search-window__row-main">
				<TextSm v-if="item.emoji" class="note-search-window__emoji" aria-hidden="true">
					{{ item.emoji }}
				</TextSm>
				<BIcon v-else :name="icon" :size="20" class="note-search-window__row-icon" aria-hidden="true"/>
				<TextSm class="note-search-window__row-title" v-html="titleHtml"/>
				<TextXs v-if="suffix" class="note-search-window__row-path" :title="path.full">{{ suffix }}</TextXs>
				<span v-if="hiddenPath" :id="$attrs.id + '-path'" class="note-search-window__loading-label">
					{{ hiddenPath }}
				</span>
			</div>
		</a>
	`,
});

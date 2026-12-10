import { Text } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { formatPath } from '../utils/format-path';

export const PhoneResultRow = {
	name: 'NoteSearchPhoneResultRow',
	components: { BIcon },
	props: {
		item: { type: Object, required: true },
		selected: { type: Boolean, default: false },
		href: { type: String, default: null },
		disabled: { type: Boolean, default: false },
	},
	emits: ['select', 'open'],
	setup()
	{
		return { Outline };
	},
	computed: {
		path()
		{
			return formatPath(this.item).short;
		},
		titleHtml()
		{
			return this.item.titleHtml ?? Text.encode(this.item.title ?? '');
		},
	},
	methods: {
		// The row is a link: a tap and Enter open it in the app, a click with a modifier and the middle button
		// stay the browser's.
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
		<a class="note-search-phone-row" role="option" :aria-selected="selected" :href="href" draggable="false"
			:tabindex="disabled ? -1 : null" :aria-disabled="disabled ? 'true' : null"
			:data-testid="'note-search-' + item.type + '-' + (item.documentId || item.collectionId)"
			@click="click">
			<span v-if="item.emoji" class="note-search-phone-row__icon" aria-hidden="true">{{ item.emoji }}</span>
			<BIcon v-else :name="item.type === 'collection' ? Outline.KNOWLEDGE_BASE : Outline.FILE"
				:size="24" aria-hidden="true"/>
			<div class="note-search-phone-row__text">
				<div class="note-search-phone-row__title" v-html="titleHtml"/>
				<div v-if="item.type !== 'collection'" class="note-search-phone-row__path">
					{{ path }}
				</div>
			</div>
		</a>
	`,
};

import { Loc, Type } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

import { EmojiPicker } from '../emoji-picker';
import { EmojiSearchAdapter } from '../search/emoji-search-adapter';

const SlotKind = Object.freeze({
	DOCUMENT: 'document',
	COLLECTION: 'collection',
});

const ARIA_LABEL_BY_KIND = Object.freeze({
	[SlotKind.DOCUMENT]: 'NOTE_EMOJI_SLOT_DOCUMENT_ARIA',
	[SlotKind.COLLECTION]: 'NOTE_EMOJI_SLOT_COLLECTION_ARIA',
});

// @vue/component
export const EmojiSlot = {
	name: 'NoteEmojiSlot',
	components: { BIcon },
	props: {
		emoji: {
			type: String,
			default: null,
		},
		editable: {
			type: Boolean,
			default: false,
		},
		kind: {
			type: String,
			default: SlotKind.DOCUMENT,
			validator: (value: string): boolean => Object.values(SlotKind).includes(value),
		},
	},
	emits: ['change'],
	data(): Object
	{
		return {
			pickerOpen: false,
		};
	},
	computed: {
		Outline: () => Outline,
		hasEmoji(): boolean
		{
			return Type.isStringFilled(this.emoji);
		},
		isCollection(): boolean
		{
			return this.kind === SlotKind.COLLECTION;
		},
		// Without the right to change, a document without an emoji keeps its title as it is.
		isVisible(): boolean
		{
			return this.editable || this.hasEmoji || this.isCollection;
		},
		label(): string
		{
			return Loc.getMessage(ARIA_LABEL_BY_KIND[this.kind] ?? ARIA_LABEL_BY_KIND[SlotKind.DOCUMENT]) ?? '';
		},
	},
	watch: {
		editable(value: boolean): void
		{
			if (!value)
			{
				this.closePicker();
			}
		},
	},
	beforeUnmount()
	{
		this.closePicker();
	},
	methods: {
		// The window may still be waiting for the extension, so pickerOpen alone does not tell.
		closePicker(): void
		{
			if (EmojiPicker.isOpenFor(this.$refs.button))
			{
				EmojiPicker.close();
			}

			this.pickerOpen = false;
		},
		// Only the extension is fetched ahead; the dictionary waits for the window.
		preloadSearch(): void
		{
			void EmojiSearchAdapter.preload();
		},
		// The second way in, the item of the dots menu: it only opens the window. The jump is instant, a
		// smooth scroll would still be running when the window shows and close it.
		open(): void
		{
			const button = this.$refs.button;
			if (!button || EmojiPicker.isOpenFor(button))
			{
				return;
			}

			button.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });
			this.toggle();
		},
		toggle(): void
		{
			const button = this.$refs.button;
			if (EmojiPicker.isOpenFor(button))
			{
				this.closePicker();

				return;
			}

			this.pickerOpen = true;
			void EmojiPicker.open({
				bindElement: button,
				current: this.hasEmoji ? this.emoji : null,
				ariaLabel: this.label,
				onSelect: (emoji: string) => {
					this.$emit('change', emoji);
				},
				onRemove: () => {
					this.$emit('change', null);
				},
				onClose: () => {
					this.pickerOpen = false;
				},
			});
		},
	},
	template: `
		<button
			v-if="editable"
			ref="button"
			type="button"
			class="note-emoji-slot --editable"
			:class="{ '--empty': !hasEmoji, '--collection': isCollection, '--open': pickerOpen }"
			:title="label"
			:aria-label="label"
			aria-haspopup="dialog"
			:aria-expanded="pickerOpen ? 'true' : 'false'"
			@click="toggle"
			@pointerenter="preloadSearch"
			@focusin="preloadSearch"
		>
			<span class="note-emoji-slot__glyph" aria-hidden="true">
				<span v-if="hasEmoji" class="note-emoji-slot__emoji">{{ emoji }}</span>
				<span v-else-if="isCollection" class="note-emoji-slot__book"></span>
				<BIcon v-else class="note-emoji-slot__placeholder" :name="Outline.SMILE" />
			</span>
			<BIcon class="note-emoji-slot__arrow" :name="Outline.CHEVRON_DOWN_S" aria-hidden="true" />
		</button>
		<span
			v-else-if="isVisible"
			class="note-emoji-slot --readonly"
			:class="{ '--collection': isCollection }"
			aria-hidden="true"
		>
			<span class="note-emoji-slot__glyph">
				<span v-if="hasEmoji" class="note-emoji-slot__emoji">{{ emoji }}</span>
				<span v-else class="note-emoji-slot__book"></span>
			</span>
		</span>
	`,
};

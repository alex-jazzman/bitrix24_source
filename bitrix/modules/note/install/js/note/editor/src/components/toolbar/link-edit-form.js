import { sanitizeUrl } from '../../utils/url';
import { openLinkNative } from '../../utils/open-link';
import {
	EnterIcon,
	ExternalLinkIcon,
	TrashIcon,
} from '../ui/icons';

export const LinkEditFormComponent = {
	name: 'NoteLinkEditForm',
	components: {
		EnterIcon,
		ExternalLinkIcon,
		TrashIcon,
	},
	props: {
		editor: {
			type: Object,
			default: null,
		},
		editorTick: {
			type: Number,
			default: 0,
		},
		linkValue: {
			type: String,
			default: '',
		},
		linkIsActive: {
			type: Boolean,
			default: false,
		},
		autofocus: {
			type: Boolean,
			default: false,
		},
		showApply: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['update:linkValue', 'apply', 'unset', 'field-focus'],
	computed: {
		safeLinkHref(): string
		{
			const editorTick = this.editorTick;
			void editorTick;
			const currentHref = this.editor?.getAttributes('link')?.href;

			return sanitizeUrl(this.linkValue || currentHref);
		},
		linkActionDisabled(): boolean
		{
			return !this.linkValue && !this.linkIsActive;
		},
	},
	watch: {
		autofocus(value: boolean): void
		{
			if (value)
			{
				this.focusInput();
			}
		},
	},
	mounted()
	{
		if (this.autofocus)
		{
			this.focusInput();
		}
	},
	methods: {
		focusInput(): void
		{
			this.$nextTick(() => {
				const input = this.$refs.input;
				if (input instanceof HTMLInputElement)
				{
					input.focus();
					input.select();
				}
			});
		},
		emitValue(value: string): void
		{
			this.$emit('update:linkValue', value.trim());
		},
		handleKeydown(event: KeyboardEvent): void
		{
			if (event.key === 'Enter')
			{
				event.preventDefault();
				this.$emit('apply');
			}
		},
		openLink(): void
		{
			if (!this.safeLinkHref)
			{
				return;
			}

			// Inside the mobile shell a bare window.open leaves for the OS browser, and a knowledge base
			// address then opens outside the app entirely. Desktop keeps its new tab.
			openLinkNative(this.safeLinkHref);
		},
	},
	// language=Vue
	template: `
		<div class="note-editor-popover-row">
			<input
				ref="input"
				:value="linkValue"
				class="note-editor-input note-editor-input-clamp"
				:aria-label="$Bitrix.Loc.getMessage('NOTE_EDITOR_LINK_INPUT')"
				placeholder="https://"
				@focus="$emit('field-focus')"
				@input="emitValue($event.target.value)"
				@keydown="handleKeydown"
			/>
			<template v-if="showApply">
				<button type="button" class="note-editor-popover-button" :aria-label="$Bitrix.Loc.getMessage('NOTE_EDITOR_LINK_APPLY')" :disabled="linkActionDisabled" @click="$emit('apply')"><EnterIcon /></button>
				<div class="note-editor-popover-separator"></div>
			</template>
			<button type="button" class="note-editor-popover-button" :aria-label="$Bitrix.Loc.getMessage('NOTE_EDITOR_LINK_OPEN')" :disabled="!safeLinkHref" @click="openLink"><ExternalLinkIcon /></button>
			<button type="button" class="note-editor-popover-button" :aria-label="$Bitrix.Loc.getMessage('NOTE_EDITOR_LINK_REMOVE')" :disabled="!linkIsActive" @click="$emit('unset')"><TrashIcon /></button>
		</div>
	`,
};

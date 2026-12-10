import { Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { defineComponent, type PropType } from 'ui.vue3';

import { ActionMenuButton, type ActionMenuService } from 'note.ui.action-menu';
import { avatarFallbackColor, NoteAvatarStack } from 'note.ui.avatar-stack';
import { NoteExcerptPage } from 'note.ui.excerpt';

import { shortDate, type TemplateItem } from '../model/template-list';

/**
 * A card of the grid. Everything it shows is derived here from its own template, so a render of the window
 * (a key typed into the search, a status told) passes the same props and leaves the card as it is.
 */
export const TemplateCardComponent = defineComponent({
	name: 'NoteTemplateCard',
	components: { ActionMenuButton, BIcon, NoteAvatarStack, NoteExcerptPage },
	props: {
		item: { type: Object as PropType<TemplateItem>, required: true },
		hasMenu: { type: Boolean, default: true },
		menuService: { type: Object as PropType<ActionMenuService>, required: true },
		menuItems: { type: Function as PropType<(item: TemplateItem) => Array<Object>>, required: true },
	},
	emits: ['open', 'menuClose'],
	setup(): Object
	{
		return { Outline };
	},
	data(): { blocks: ExcerptBlock[] }
	{
		return { blocks: [] };
	},
	computed: {
		date(): string
		{
			return shortDate(this.item.updatedAt);
		},
		authorLabel(): string
		{
			return Loc.getMessage('NOTE_TEMPLATES_AUTHOR', { '#NAME#': this.item.authorName }) ?? '';
		},
		// The name of a card as one sentence per fact: read together, "Personal" would sound like the title.
		label(): string
		{
			return [
				this.item.title,
				this.item.isPublic ? '' : this.loc('NOTE_TEMPLATES_CARD_PERSONAL_ARIA'),
				this.item.authorName ? this.authorLabel : '',
				this.date ? (Loc.getMessage('NOTE_TEMPLATES_CARD_DATE_ARIA', { '#DATE#': this.date }) ?? '') : '',
			].filter((part: string): boolean => part !== '').join('. ');
		},
		// The author as the avatar stack draws a person everywhere in the module: the photo, or the
		// identity color with the initial.
		participants(): Array<Object>
		{
			if (this.item.authorId <= 0)
			{
				return [];
			}

			return [{
				id: this.item.authorId,
				name: this.item.authorName,
				avatar: this.item.authorPhotoUrl,
				color: this.item.authorColor || avatarFallbackColor(this.item.authorId),
			}];
		},
		actionsLabel(): string
		{
			return Loc.getMessage('NOTE_TEMPLATES_ACTIONS_ARIA_MSGVER_1', { '#TITLE#': this.item.title }) ?? '';
		},
	},
	watch: {
		// An answer of the search brings the same template as a new object: its page is not parsed again.
		'item.excerpt': {
			handler(excerpt: string): void
			{
				this.blocks = parseExcerpt(excerpt);
			},
			immediate: true,
		},
	},
	methods: {
		loc(code: string): string
		{
			return Loc.getMessage(code) ?? '';
		},
		getMenuItems(): Array<Object>
		{
			return this.menuItems(this.item);
		},
		open(): void
		{
			this.$emit('open', this.item);
		},
		closeMenu(): void
		{
			this.$emit('menuClose');
		},
	},
	// language=Vue
	template: `
		<li class="note-templates-dialog__card-cell" data-testid="note-templates-card-item">
			<button
				type="button"
				class="note-templates-dialog__card"
				:data-template-id="item.id"
				:aria-label="label"
				data-testid="note-templates-card"
				@click="open"
			>
				<span class="note-templates-dialog__thumb" aria-hidden="true">
					<span class="note-templates-dialog__page" data-testid="note-templates-card-page">
						<NoteExcerptPage :excerpt="item.excerpt" :pictures="item.imageUrls" size="card"/>
					</span>
				</span>
				<span class="note-templates-dialog__card-caption">
					<span class="note-templates-dialog__card-icon" aria-hidden="true">
						<template v-if="item.emoji">{{ item.emoji }}</template>
						<BIcon v-else :name="Outline.FILE" :size="18"/>
					</span>
					<span class="note-templates-dialog__card-name">
						<span
							class="note-templates-dialog__card-title"
							data-testid="note-templates-card-title"
						>{{ item.title }}</span>
						<span
							v-if="!item.isPublic"
							class="note-templates-dialog__card-lock"
							:title="loc('NOTE_TEMPLATES_CAPTION_PERSONAL')"
							data-testid="note-templates-card-access"
						>
							<BIcon :name="Outline.LOCK_M" :size="16"/>
							<span class="note-templates-dialog__sr-only">{{ loc('NOTE_TEMPLATES_CAPTION_PERSONAL') }}</span>
						</span>
					</span>
					<span
						class="note-templates-dialog__card-meta"
						data-testid="note-templates-card-caption"
					>
						<NoteAvatarStack
							v-if="item.authorId > 0"
							class="note-templates-dialog__card-author"
							:participants="participants"
							:inline="true"
							data-testid="note-templates-card-author"
						/>
						<template v-if="item.authorName">
							<span
								class="note-templates-dialog__sr-only"
								data-testid="note-templates-card-author-label"
							>{{ authorLabel }}</span>
							<span
								class="note-templates-dialog__card-author-name"
								aria-hidden="true"
								data-testid="note-templates-card-author-name"
							>{{ item.authorName }}</span>
						</template>
						<span
							v-if="date"
							class="note-templates-dialog__card-date"
							data-testid="note-templates-card-date"
						>{{ date }}</span>
					</span>
				</span>
			</button>
			<ActionMenuButton
				v-if="hasMenu"
				:get-items="getMenuItems"
				:menu-key="item.id"
				:service="menuService"
				:aria-label="actionsLabel"
				:size="20"
				class="note-templates-dialog__card-more"
				test-id="note-templates-card-more"
				@close="closeMenu"
			/>
		</li>
	`,
});

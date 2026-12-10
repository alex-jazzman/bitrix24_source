import { Loc, Type } from 'main.core';
import { BIcon } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { defineComponent, markRaw } from 'ui.vue3';
import { ActionMenuService } from 'note.ui.action-menu';

import './document-mobile-breadcrumbs.css';

const MENU_MODIFIER = 'note-editor-mobile-breadcrumbs-menu';
const MENU_KEY = 'mobile-breadcrumbs-path';

type Crumb = {
	key: string,
	type: 'tree' | 'ancestor' | 'text',
	id: number,
	title: string,
	emoji: string | null,
	href: string,
};

function toEmoji(value: any): string | null
{
	return Type.isStringFilled(value) ? value : null;
}

function withEmoji(crumb: Crumb): string
{
	return crumb.emoji ? `${crumb.emoji} ${crumb.title}` : crumb.title;
}

/**
 * The path above the article on the phone, in the app and in the mobile browser alike:
 * "[icon] Base › … › Parent", one line whatever the names: the base and the parent are cut with an ellipsis,
 * neither narrower than 56px. The article itself is not repeated - its title stands right below. The "…"
 * stands for the levels between the base and the parent and opens them in a small window. The base opens the
 * tree in place of the article.
 */
export const DocumentMobileBreadcrumbsComponent = defineComponent({
	name: 'NoteEditorDocumentMobileBreadcrumbs',
	components: {
		BIcon,
	},
	inject: {
		isPublicMode: { default: false },
		navigationState: { from: 'noteNavigationState', default: null },
	},
	props: {
		documentId: {
			type: Number,
			default: 0,
		},
		collectionLabel: {
			type: String,
			default: '',
		},
		collectionId: {
			type: Number,
			default: 0,
		},
		collectionEmoji: {
			type: String,
			default: null,
		},
		// live | archived | trashed - the state of the base, not of the article.
		collectionState: {
			type: String,
			default: 'live',
		},
		ancestors: {
			type: Array,
			default: () => [],
		},
	},
	emits: ['open-tree', 'open-document'],
	data(): Object
	{
		return {
			menuOpen: false,
		};
	},
	computed: {
		baseCrumb(): Crumb | null
		{
			const title = String(this.collectionLabel || '');
			if (title === '')
			{
				return null;
			}

			const emoji = toEmoji(this.collectionEmoji);
			const documentId = Number(this.documentId) || 0;
			// An archived or deleted base is not in the tree. The shared base of the public link is its tree.
			const isLiveBase = (Number(this.collectionId) || 0) > 0
				&& this.collectionState !== 'archived'
				&& this.collectionState !== 'trashed';
			const inTree = this.isPublicMode || isLiveBase;
			if (!inTree || documentId <= 0)
			{
				return { key: 'collection', type: 'text', id: 0, title, emoji, href: '' };
			}

			return {
				key: 'collection',
				type: 'tree',
				id: documentId,
				title,
				emoji,
				href: this.resolveHref({ name: 'tree', query: { doc: String(documentId) } }),
			};
		},
		ancestorCrumbs(): Array<Crumb>
		{
			const ancestors = Array.isArray(this.ancestors) ? this.ancestors : [];

			return ancestors
				.map((ancestor) => {
					const id = Number(ancestor?.id) || 0;

					return {
						key: `ancestor-${id}`,
						type: 'ancestor',
						id,
						title: String(ancestor?.title || `#${id}`),
						emoji: toEmoji(ancestor?.emoji),
						href: this.resolveHref({ name: 'document', params: { id } }),
					};
				})
				.filter((crumb) => crumb.id > 0)
			;
		},
		parentCrumb(): Crumb | null
		{
			return this.ancestorCrumbs[this.ancestorCrumbs.length - 1] ?? null;
		},
		// The levels between the base and the parent, top down: what the "…" opens.
		hiddenCrumbs(): Array<Crumb>
		{
			return this.ancestorCrumbs.slice(0, -1);
		},
		navLabel(): string
		{
			return Loc.getMessage('NOTE_EDITOR_MOBILE_BREADCRUMBS_ARIA') ?? '';
		},
		moreLabel(): string
		{
			return Loc.getMessage('NOTE_EDITOR_MOBILE_BREADCRUMBS_MORE') ?? '';
		},
		pathTitle(): string
		{
			return Loc.getMessage('NOTE_EDITOR_MOBILE_BREADCRUMBS_PATH_TITLE') ?? '';
		},
	},
	created(): void
	{
		this.menu = null;
	},
	beforeUnmount(): void
	{
		this.menu?.destroy();
		this.menu = null;
	},
	methods: {
		resolveHref(location: Object): string
		{
			return this.$router?.resolve?.(location)?.href ?? '';
		},
		open(crumb: Crumb | null): void
		{
			if (crumb?.type === 'tree')
			{
				this.$emit('open-tree', crumb.id);
			}
			else if (crumb?.type === 'ancestor')
			{
				this.$emit('open-document', crumb.id);
			}
		},
		openPath(): void
		{
			const crumbs = this.hiddenCrumbs;
			if (crumbs.length > 0)
			{
				this.openPathMenu(crumbs);
			}
		},
		openPathMenu(crumbs: Array<Crumb>): void
		{
			const target = this.$refs.moreButton;
			if (!(target instanceof HTMLElement))
			{
				return;
			}

			this.menu ??= markRaw(new ActionMenuService({ additionalClassName: MENU_MODIFIER }));
			const items = crumbs.map((crumb) => ({
				text: withEmoji(crumb),
				testId: `note-doc-breadcrumbs-path-${crumb.key}`,
				onClick: () => this.open(crumb),
			}));
			this.menu.open(items, target, {
				key: MENU_KEY,
				ariaLabel: this.pathTitle,
				onClose: () => {
					this.menuOpen = false;
					this.navigationState?.closeLayer(MENU_KEY);
				},
			});

			// The same press can just as well have closed an open menu.
			this.menuOpen = this.menu.isOpen();
			if (this.menuOpen)
			{
				// In the app the back of the shell takes the menu off before it leaves the article.
				this.navigationState?.openLayer(MENU_KEY, () => this.menu?.destroy());
			}
		},
		onCrumbClick(event: MouseEvent, crumb: Crumb): void
		{
			if (!crumb.href)
			{
				return;
			}

			event.preventDefault();
			this.open(crumb);
		},
	},
	// language=Vue
	template: `
		<nav
			v-if="baseCrumb || parentCrumb"
			class="note-editor-mobile-breadcrumbs"
			data-testid="note-doc-breadcrumbs"
			:aria-label="navLabel"
		>
			<div class="note-editor-mobile-breadcrumbs__track">
				<component
					:is="baseCrumb.href ? 'a' : 'span'"
					v-if="baseCrumb"
					class="note-editor-mobile-breadcrumbs__crumb --base"
					:href="baseCrumb.href || undefined"
					data-testid="note-doc-breadcrumbs-base"
					@click="onCrumbClick($event, baseCrumb)"
				>
					<span
						class="note-editor-mobile-breadcrumbs__icon"
						:class="{ '--glyph': !baseCrumb.emoji }"
						aria-hidden="true"
					>{{ baseCrumb.emoji }}</span>
					<span class="note-editor-mobile-breadcrumbs__label">{{ baseCrumb.title }}</span>
				</component>
				<template v-if="parentCrumb && hiddenCrumbs.length > 0">
					<span v-if="baseCrumb" class="note-editor-mobile-breadcrumbs__separator" aria-hidden="true">
						<BIcon name="chevron-right-s" :size="16" />
					</span>
					<button
						ref="moreButton"
						type="button"
						class="note-editor-mobile-breadcrumbs__more"
						:class="{ '--open': menuOpen }"
						data-testid="note-doc-breadcrumbs-more"
						:aria-label="moreLabel"
						aria-haspopup="menu"
						:aria-expanded="menuOpen ? 'true' : 'false'"
						@click="openPath"
					>
						<BIcon name="more-l" :size="24" />
					</button>
				</template>
				<template v-if="parentCrumb">
					<span
						v-if="baseCrumb || hiddenCrumbs.length > 0"
						class="note-editor-mobile-breadcrumbs__separator"
						aria-hidden="true"
					>
						<BIcon name="chevron-right-s" :size="16" />
					</span>
					<a
						class="note-editor-mobile-breadcrumbs__crumb --parent"
						:href="parentCrumb.href || undefined"
						data-testid="note-doc-breadcrumbs-parent"
						@click="onCrumbClick($event, parentCrumb)"
					><span class="note-editor-mobile-breadcrumbs__label"><span
						v-if="parentCrumb.emoji"
						aria-hidden="true"
					>{{ parentCrumb.emoji }}&nbsp;</span>{{ parentCrumb.title }}</span></a>
				</template>
			</div>
		</nav>
	`,
});

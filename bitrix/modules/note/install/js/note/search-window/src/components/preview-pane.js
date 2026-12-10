import { Loc } from 'main.core';
import { defineComponent } from 'ui.vue3';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

import { LastChangeChip } from 'note.ui.document-history';
import { NoteExcerptPage } from 'note.ui.excerpt';

import { formatPath } from '../utils/format-path';
import { focusFragment } from '../utils/focus-fragment';
import { LoadingSkeleton } from './loading-skeleton';

/**
 * The article where, what and when: its knowledge base, its icon and title, when it was changed and by whom,
 * then the found fragments and the beginning of the text for as much as the column holds, without a scroll.
 * The path above it is "Base › … › Parent", as above an article on the phone: the base and the parent are
 * buttons that open them, for the mouse: Tab keeps to the controls of the window, and the row of the list is
 * the link to the article.
 */
export const PreviewPane = defineComponent({
	name: 'NoteSearchWindowPreviewPane',
	components: { BIcon, LastChangeChip, LoadingSkeleton, NoteExcerptPage },
	props: {
		item: { type: Object, default: null },
		loading: { type: Boolean, default: false },
	},
	emits: ['open'],
	setup()
	{
		return { Loc, Outline };
	},
	computed: {
		isCollection()
		{
			return this.item?.type === 'collection';
		},
		fragments()
		{
			const fragments = Array.isArray(this.item?.fragments) ? this.item.fragments : [];

			return this.isCollection ? [] : fragments.filter((fragment) => fragment.includes('<mark>')).slice(0, 3)
				.map(focusFragment);
		},
		collection()
		{
			return this.item?.path?.find((segment) => segment.kind === 'collection') ?? null;
		},
		collectionEmoji()
		{
			return this.collection?.emoji || '';
		},
		place()
		{
			return this.isCollection ? Loc.getMessage('NOTE_SEARCH_WINDOW_COLLECTION') : (this.collection?.title ?? '');
		},
		placeOpens()
		{
			return !this.isCollection && Number(this.collection?.id) > 0;
		},
		levels()
		{
			return this.isCollection ? [] : (this.item?.path ?? []).filter((segment) => segment.kind === 'document');
		},
		parent()
		{
			return this.levels.at(-1) ?? null;
		},
		parentOpens()
		{
			return Number(this.parent?.id) > 0;
		},
		placeTitle()
		{
			return this.item ? formatPath(this.item).full : '';
		},
		lastChange()
		{
			const { lastChange = null, updatedAt, createdAt } = this.item ?? {};
			if (lastChange || !updatedAt || !createdAt || Date.parse(updatedAt) === Date.parse(createdAt))
			{
				return lastChange;
			}

			// A text edit without its event is still an edit, only nobody to show by it.
			return { time: updatedAt, authors: [] };
		},
		hasChange()
		{
			return Boolean(this.lastChange?.time || this.item?.createdAt);
		},
	},
	methods: {
		openPlace()
		{
			if (this.placeOpens)
			{
				this.$emit('open', { type: 'collection', collectionId: Number(this.collection.id) });
			}
		},
		openParent()
		{
			if (this.parentOpens)
			{
				this.$emit('open', { type: 'document', documentId: Number(this.parent.id) });
			}
		},
	},
	template: `
		<aside class="note-search-window__preview" :aria-busy="loading" data-testid="note-search-preview-pane">
			<div v-if="loading || item" class="note-search-window__preview-card">
				<LoadingSkeleton v-if="loading" :preview="true"/>
				<template v-else>
					<div v-if="place || parent" class="note-search-window__preview-path" :title="placeTitle"
						data-testid="note-search-preview-path">
						<component :is="placeOpens ? 'button' : 'span'" v-if="place"
							class="note-search-window__preview-crumb --base"
							:type="placeOpens ? 'button' : null" :tabindex="placeOpens ? -1 : null"
							data-testid="note-search-preview-place" @click="openPlace">
							<span v-if="collectionEmoji && !isCollection" class="note-search-window__place-emoji"
								aria-hidden="true">{{ collectionEmoji }}</span>
							<BIcon v-else-if="!isCollection" :name="Outline.KNOWLEDGE_BASE" :size="16" aria-hidden="true"/>
							<span class="note-search-window__preview-place">{{ place }}</span>
						</component>
						<template v-if="parent">
							<template v-if="levels.length > 1">
								<span v-if="place" class="note-search-window__preview-separator" aria-hidden="true">›</span>
								<span class="note-search-window__preview-gap" data-testid="note-search-preview-gap">…</span>
							</template>
							<span v-if="place || levels.length > 1" class="note-search-window__preview-separator"
								aria-hidden="true">›</span>
							<component :is="parentOpens ? 'button' : 'span'" class="note-search-window__preview-crumb --parent"
								:type="parentOpens ? 'button' : null" :tabindex="parentOpens ? -1 : null"
								data-testid="note-search-preview-parent" @click="openParent">
								<span class="note-search-window__preview-place">
									<span v-if="parent.emoji" aria-hidden="true">{{ parent.emoji }}&nbsp;</span>{{ parent.title }}
								</span>
							</component>
						</template>
					</div>
					<div class="note-search-window__preview-heading">
						<span v-if="item.emoji" class="note-search-window__preview-emoji" aria-hidden="true">
							{{ item.emoji }}
						</span>
						<BIcon v-else-if="isCollection" :name="Outline.KNOWLEDGE_BASE" :size="24"
							class="note-search-window__preview-icon" aria-hidden="true"/>
						<div class="note-search-window__preview-title">{{ item.title }}</div>
					</div>
					<div v-if="hasChange && !isCollection" class="note-search-window__preview-change">
						<LastChangeChip :last-change="lastChange" :created-at="item.createdAt ?? null"
							:interactive="false"/>
					</div>
					<div v-if="!isCollection" class="note-search-window__preview-body">
						<div v-if="fragments.length > 0" class="note-search-window__preview-fragments">
							<p v-for="(fragment, index) in fragments" :key="index"
								class="note-search-window__preview-fragment" v-html="fragment"/>
						</div>
						<NoteExcerptPage v-if="item.excerpt" :key="item.documentId" class="note-search-window__preview-page"
							:excerpt="item.excerpt" :pictures="item.imageUrls ?? []" size="preview" fit/>
					</div>
				</template>
			</div>
		</aside>
	`,
});

import { Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

// A segment carries the state of what it points at: a trashed one is a trash can, an archived
// one a box, a live one nothing at all.
const STATE_ICON = {
	trashed: Outline.TRASHCAN,
	archived: Outline.BOX_WITH_LID,
};

/**
 * The path to a document - where it lies. Drawn where a list mixes parents: on the card of a
 * node opened from the recycle bin or the archive.
 *
 * The first segment is the knowledge base itself. Segments hidden by access rights do not reach
 * the client at all: the name of a document gives away the existence of an object one has no
 * access to, so the path simply starts at the first segment one may see.
 */
export const DocumentPath = {
	name: 'NoteDocumentPath',
	components: {
		BIcon,
	},
	props: {
		segments: {
			type: Array,
			default: () => [],
		},
		// A path longer than two levels folds in the middle; the full one lives in the tooltip.
		// Inside a node the path is shown whole - see the screens of a deleted and archived node.
		collapse: {
			type: Boolean,
			default: true,
		},
	},
	emits: ['open-segment'],
	computed: {
		visibleSegments(): Array<Object>
		{
			return this.segments.filter((segment) => String(segment?.title || '') !== '');
		},
		isCollapsed(): boolean
		{
			return this.collapse && this.visibleSegments.length > 2;
		},
		shownSegments(): Array<Object>
		{
			if (!this.isCollapsed)
			{
				return this.visibleSegments.map((segment, index) => ({ segment, index }));
			}

			const last = this.visibleSegments.length - 1;

			return [
				{ segment: this.visibleSegments[0], index: 0 },
				{ segment: this.visibleSegments[last], index: last },
			];
		},
		fullPath(): string
		{
			return this.visibleSegments.map((segment) => segment.title).join(' / ');
		},
		expandLabel(): string
		{
			return Loc.getMessage('NOTE_DOCUMENT_LIST_PATH_FULL') || '';
		},
	},
	methods: {
		stateIcon(segment: Object): string
		{
			return STATE_ICON[segment?.state] || '';
		},
		// The state matters more than the kind: an archived knowledge base gets a box, not
		// a library glyph.
		showBaseIcon(segment: Object): boolean
		{
			return segment?.isBase === true && this.stateIcon(segment) === '';
		},
		onSegmentClick(entry: Object): void
		{
			this.$emit('open-segment', entry.segment);
		},
		// Identity for tests: the segments of a path differ only by their label, which is the title of
		// a document - so a test names them by what they point at.
		segmentTestId(segment: Object): string
		{
			return segment?.isBase === true
				? `note-document-path-base-${Number(segment?.collectionId ?? 0)}`
				: `note-document-path-segment-${Number(segment?.documentId ?? 0)}`
			;
		},
	},
	// language=Vue
	template: `
		<div v-if="visibleSegments.length > 0" class="note-document-path">
			<template v-for="(entry, position) in shownSegments" :key="entry.index">
				<template v-if="position > 0">
					<span
						v-if="isCollapsed"
						class="note-document-path__separator"
						aria-hidden="true"
					>/</span>
					<span
						v-if="isCollapsed"
						class="note-document-path__ellipsis"
						:title="fullPath"
						role="img"
						:aria-label="expandLabel"
					>&hellip;</span>
					<span class="note-document-path__separator" aria-hidden="true">/</span>
				</template>
				<button
					type="button"
					class="note-document-path__segment"
					:title="entry.segment.title"
					:data-testid="segmentTestId(entry.segment)"
					@click.stop="onSegmentClick(entry)"
				>
					<BIcon
						v-if="stateIcon(entry.segment)"
						class="note-document-path__icon"
						:name="stateIcon(entry.segment)"
						:size="12"
					/>
					<span
						v-else-if="showBaseIcon(entry.segment)"
						class="note-document-path__base-icon"
						aria-hidden="true"
					></span>
					<span class="note-document-path__label">{{ entry.segment.title }}</span>
				</button>
			</template>
		</div>
	`,
};

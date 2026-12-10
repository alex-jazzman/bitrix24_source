import { BLine } from 'ui.system.skeleton.vue';

/**
 * A wait with nothing on screen draws what will come in its place: one-line rows under the heading of a group, or the
 * preview with its base, icon and title, change line and the opening lines of the text.
 */
export const LoadingSkeleton = {
	name: 'NoteSearchLoadingSkeleton',
	components: { BLine },
	props: {
		preview: { type: Boolean, default: false },
		recent: { type: Boolean, default: false },
	},
	setup()
	{
		return { widths: [45, 70, 55, 80, 60, 40], lines: [100, 92, 100, 70, 100, 85, 60] };
	},
	template: `
		<div class="note-search-window__skeleton" :class="{ '--preview': preview }" aria-hidden="true"
			:data-testid="preview ? 'note-search-preview-skeleton' : 'note-search-skeleton'">
			<template v-if="preview">
				<BLine class="note-search-skeleton --place" :height="10"/>
				<div class="note-search-window__preview-heading">
					<BLine class="note-search-skeleton --icon" :height="20"/>
					<BLine class="note-search-skeleton --heading" :height="20" :radius="6"/>
				</div>
				<BLine class="note-search-skeleton --change"/>
				<div class="note-search-window__skeleton-text">
					<BLine v-for="(width, index) in lines" :key="index"
						class="note-search-skeleton" :style="{ width: width + '%' }"/>
				</div>
			</template>
			<template v-else>
				<div v-if="recent" class="note-search-window__group"><BLine class="note-search-skeleton --group"/></div>
				<div v-for="(width, index) in widths" :key="index"
					class="note-search-window__row note-search-window__skeleton-row">
					<div class="note-search-window__row-main">
						<BLine class="note-search-skeleton --icon" :height="20"/>
						<div class="note-search-window__skeleton-title">
							<BLine class="note-search-skeleton" :style="{ width: width + '%' }"/>
							<BLine v-if="!recent" class="note-search-skeleton --path" :height="10"
								:style="{ width: width / 2 + '%' }"/>
						</div>
					</div>
				</div>
			</template>
		</div>
	`,
};

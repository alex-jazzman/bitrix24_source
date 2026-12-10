import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { Outline as OutlineIcons } from 'ui.icon-set.api.vue';
import { defineComponent, type PropType } from 'ui.vue3';

import {
	buildSliderId,
	closeSourceSlider,
	releaseSourceSliderPlace,
	takeSourceSliderPlace,
	SourceListSlider,
	type SourceEntry,
} from './components/list-slider/list-slider';

import './source-chip.css';

// @vue/component
export const SourceChip = defineComponent({
	name: 'SourceChip',
	components: { Chip, SourceListSlider } as {
		Chip: typeof Chip,
		SourceListSlider: typeof SourceListSlider,
	},
	props: {
		sources: {
			type: Array as PropType<SourceEntry[]>,
			default: () => [],
		},
		messageId: {
			type: [Number, String],
			required: true,
		},
	},
	data(): { showSlider: boolean }
	{
		return { showSlider: false };
	},
	computed: {
		// Typed as plain strings on purpose: exposing the design system enums here would inline
		// their types into the public .d.ts of every block that carries a footer (CHEF_DTS).
		chipIcon: (): string => OutlineIcons.EARTH,
		chipDesign: (): string => ChipDesign.FilledNoAccent,
		chipSize: (): string => ChipSize.Sm,
		hasSources(): boolean
		{
			return this.sources.length > 0;
		},
		sliderId(): string
		{
			return buildSliderId(this.messageId);
		},
		title(): string
		{
			return this.loc('IM_MESSAGE_BUILDER_SOURCES_BUTTON');
		},
	},
	beforeUnmount(): void
	{
		// The slider itself is closed by SourceListSlider.beforeUnmount; here only the place is
		// given up, and only when this chip is the one holding it.
		releaseSourceSliderPlace(this.sliderId);
	},
	methods: {
		handleChipClick(): void
		{
			if (this.showSlider)
			{
				closeSourceSlider(this.sliderId);

				return;
			}

			takeSourceSliderPlace(this.sliderId);
			this.showSlider = true;
		},
		handleSliderClose(): void
		{
			this.showSlider = false;
			releaseSourceSliderPlace(this.sliderId);
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<template v-if="hasSources">
			<Chip
				class="bx-im-message-source-chip"
				:text="title"
				:icon="chipIcon"
				:design="chipDesign"
				:size="chipSize"
				:title="title"
				rounded
				trimmable
				role="button"
				aria-haspopup="dialog"
				data-testid="im-message-source-chip"
				@click="handleChipClick"
				@keydown.space.prevent="handleChipClick"
			/>
			<SourceListSlider
				v-if="showSlider"
				:sources="sources"
				:messageId="messageId"
				@close="handleSliderClose"
			/>
		</template>
	`,
});

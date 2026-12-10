import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { ChipDesign, ChipSize, IMAGE_STACK_LIMIT } from './const';
import { type ChipImage } from './types';

import './chip.css';

export * from './const';
export * from './types';

type ChipComponent = {
	text: string | null;
	images: ChipImage[];
	stackedImages: ChipImage[];
	$emit(event: 'click' | 'clear'): void;
};

// @vue/component
export const Chip = {
	name: 'UiChip',
	components: {
		BIcon,
	},
	props: {
		size: {
			type: String,
			default: ChipSize.Lg,
		},
		design: {
			type: String,
			default: ChipDesign.Outline,
		},
		icon: {
			type: String,
			default: null,
		},
		iconColor: {
			type: String,
			default: null,
		},
		iconBackground: {
			type: String,
			default: null,
		},
		image: {
			/** @type ChipImage */
			type: Object,
			default: null,
		},
		images: {
			/** @type ChipImage[] */
			type: Array,
			default: () => [],
		},
		text: {
			type: String,
			default: '',
		},
		rounded: {
			type: Boolean,
			default: false,
		},
		collapsed: {
			type: Boolean,
			default: false,
		},
		withClear: {
			type: Boolean,
			default: false,
		},
		dropdown: {
			type: Boolean,
			default: false,
		},
		lock: {
			type: Boolean,
			default: false,
		},
		compact: {
			type: Boolean,
			default: true,
		},
		trimmable: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['click', 'clear'],
	setup(): Object
	{
		return {
			Outline,
		};
	},
	computed: {
		displayText(this: ChipComponent): string
		{
			return this.text ?? '';
		},
		stackedImages(this: ChipComponent): ChipImage[]
		{
			return this.images.slice(0, IMAGE_STACK_LIMIT);
		},
		hasStackedImages(this: ChipComponent): boolean
		{
			return this.stackedImages.length > 0;
		},
	},
	methods: {
		handleKeydown(this: ChipComponent, event: KeyboardEvent): void
		{
			if (event.key === 'Enter' && !(event.ctrlKey || event.metaKey))
			{
				this.$emit('click');
			}
		},
	},
	template: `
		<div
			class="ui-chip"
			:class="[
				'--' + design,
				'--' + size,
				{
					'--rounded': rounded,
					'--collapsed': collapsed,
					'--compact': compact,
					'--trimmable': trimmable,
					'--with-right-icon': withClear || dropdown,
					'--no-text': displayText.length === 0,
				},
			]"
			tabindex="0"
			@keydown="handleKeydown"
			@click="$emit('click')"
		>
			<div v-if="hasStackedImages" class="ui-chip-icon-stack">
				<img
					v-for="(stackedImage, index) in stackedImages"
					:key="index"
					class="ui-chip-icon --image"
					:src="stackedImage.src"
					:alt="stackedImage.alt || ''"
				>
			</div>
			<img v-else-if="image" class="ui-chip-icon --image" :src="image.src" :alt="image.alt || ''">
			<div
				v-else-if="icon"
				class="ui-chip-icon"
				:class="{ '--with-background': Boolean(iconBackground) }"
				:style="{ '--icon-background': iconBackground }"
			>
				<BIcon :name="icon" :color="iconColor"/>
			</div>
			<div class="ui-chip-text">{{ displayText }}</div>
			<BIcon v-if="dropdown" class="ui-chip-right-icon" :name="Outline.CHEVRON_DOWN_M"/>
			<BIcon v-if="withClear" class="ui-chip-right-icon" :name="Outline.CROSS_M" @click.stop="$emit('clear')"/>
			<BIcon v-if="lock" class="ui-chip-lock" :name="Outline.LOCK_M"/>
		</div>
	`,
};

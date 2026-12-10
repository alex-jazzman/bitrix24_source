import { BIcon, Solid as SolidIcons } from 'ui.icon-set.api.vue';

import './css/vote-head-star-rating.css';

const MAX_RATING = 5;
const STAR_SIZE = 28;

// @vue/component
export const VoteHeadStarRating = {
	name: 'VoteHeadStarRating',
	components: { BIcon },
	props:
	{
		modelValue: {
			type: Number,
			default: 0,
		},
	},
	emits: ['update:modelValue'],
	data(): Object
	{
		return {
			hovered: 0,
		};
	},
	computed:
	{
		SolidIcons: () => SolidIcons,
		StarSize: () => STAR_SIZE,
		stars(): number[]
		{
			return Array.from({ length: MAX_RATING }, (_, index) => index + 1);
		},
	},
	methods:
	{
		isActive(star: number): boolean
		{
			const value = this.hovered > 0 ? this.hovered : this.modelValue;

			return star <= value;
		},
		onSelect(star: number): void
		{
			this.$emit('update:modelValue', star);
		},
		onHover(star: number): void
		{
			this.hovered = star;
		},
		onLeave(): void
		{
			this.hovered = 0;
		},
	},
	template: `
		<div class="bx-imol-vote-head__stars" @mouseleave="onLeave">
			<span
				v-for="star in stars"
				:key="star"
				class="bx-imol-vote-head__star"
				:class="{ '--active': isActive(star) }"
				@click="onSelect(star)"
				@mouseenter="onHover(star)"
			>
				<BIcon :name="SolidIcons.FAVORITE" :size="StarSize" />
			</span>
		</div>
	`,
};

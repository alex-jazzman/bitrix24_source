import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { defineComponent, type PropType } from 'ui.vue3';

import { EdgeScroll, type EdgeScrollDirection } from '../../lib/edge-scroll/edge-scroll';

import './scroll-ear.css';

/**
 * A tab on the edge of a table wider than its frame. Holding the pointer on it
 * scrolls the table sideways, as the ears of the platform grid do; a click takes
 * the table to that edge.
 */
export const ScrollEar = defineComponent({
	name: 'UiDataGridScrollEar',
	components: {
		BIcon,
	},
	props: {
		direction: {
			type: String as PropType<EdgeScrollDirection>,
			required: true,
		},
		shown: {
			type: Boolean,
			default: false,
		},
		scrollContainer: {
			type: Object as PropType<HTMLElement | null>,
			default: null,
		},
		followWindow: {
			type: Boolean,
			default: false,
		},
	},
	setup()
	{
		return {
			edgeScroll: new EdgeScroll(),
			Outline,
		};
	},
	watch: {
		shown(shown: boolean): void
		{
			if (!shown)
			{
				this.edgeScroll.release();
			}
		},
	},
	beforeUnmount(): void
	{
		this.edgeScroll.stop();
	},
	methods: {
		handleEnter(): void
		{
			if (this.scrollContainer)
			{
				this.edgeScroll.start(this.scrollContainer, this.direction);
			}
		},
		handleLeave(): void
		{
			this.edgeScroll.release();
		},
		/** A shortcut for the pointer: the keyboard scrolls the table itself, so the tab stays out of the tab order. */
		handleClick(): void
		{
			if (this.scrollContainer)
			{
				this.edgeScroll.jump(this.scrollContainer, this.direction);
			}
		},
	},
	template: `
		<div
			class="ui-data-grid-scroll-ear"
			:class="['--' + direction, { '--shown': shown, '--follow-window': followWindow }]"
			:aria-hidden="shown ? null : 'true'"
		>
			<button
				type="button"
				class="ui-data-grid-scroll-ear__tab"
				tabindex="-1"
				:aria-label="loc(direction === 'left' ? 'UI_DATA_GRID_SCROLL_TO_START' : 'UI_DATA_GRID_SCROLL_TO_END')"
				:data-testid="'ui-data-grid-ear-' + direction"
				@pointerenter="handleEnter"
				@pointerleave="handleLeave"
				@mousedown.prevent
				@click.stop="handleClick"
			>
				<BIcon
					:name="direction === 'left' ? Outline.CHEVRON_LEFT_L : Outline.CHEVRON_RIGHT_L"
					:size="24"
					color="var(--ui-color-base-3)"
				/>
			</button>
		</div>
	`,
});

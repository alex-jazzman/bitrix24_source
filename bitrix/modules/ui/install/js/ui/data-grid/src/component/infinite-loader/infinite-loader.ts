import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { defineComponent, type PropType } from 'ui.vue3';

import { GRID_CONTEXT_KEY, LoadingState } from '../../const/const';
import { retryLoad, showMore } from '../../feature/change-query/change-query';
import { useGridStore } from '../../model/grid/grid';
import { type GridContext } from '../../model/grid/types';

import './infinite-loader.css';

/**
 * A mark under the last row: once it comes within a screen of the visible area,
 * the next page is requested. A page too short to push the mark out of reach
 * is followed by the next one as soon as it arrives. A page that failed to load is not
 * asked for again by itself: the user asks by the button or by coming back to the end.
 */
export const InfiniteLoader = defineComponent({
	name: 'UiDataGridInfiniteLoader',
	components: {
		UiButton,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	props: {
		root: {
			type: Object as PropType<HTMLElement | null>,
			default: null,
		},
	},
	setup()
	{
		return {
			grid: useGridStore(),
			AirButtonStyle,
			ButtonSize,
			watcher: {
				observer: null as IntersectionObserver | null,
			},
		};
	},
	data()
	{
		return {
			isNear: false,
		};
	},
	computed: {
		hasFailed(): boolean
		{
			return this.grid.loadError === LoadingState.Append;
		},
	},
	watch: {
		root: 'observe',
		/** Coming back to the end asks again for the page that failed. */
		isNear(isNear: boolean): void
		{
			if (isNear && this.hasFailed)
			{
				this.retry();
			}
		},
		// The mark is where the new rows have put it only once they are laid out: the observer tells it anew
		// then, where the old answer would ask for page after page while the source answers fast.
		'grid.loading': function(loading: string): void
		{
			if (loading === LoadingState.Idle)
			{
				this.recheck();
			}
		},
	},
	mounted(): void
	{
		this.observe();
	},
	beforeUnmount(): void
	{
		this.watcher.observer?.disconnect();
	},
	methods: {
		observe(): void
		{
			this.watcher.observer?.disconnect();
			this.watcher.observer = new IntersectionObserver(
				(entries: IntersectionObserverEntry[]): void => {
					this.isNear = entries[entries.length - 1].isIntersecting;
					// A page too short to push the mark out of reach is followed by the next one at once.
					this.loadIfNeeded();
				},
				{ root: this.root, rootMargin: '0px 0px 100% 0px' },
			);
			this.watcher.observer.observe(this.$el as HTMLElement);
		},
		/** A mark observed anew is told in the next frame, after the layout, even if it has not moved. */
		recheck(): void
		{
			const mark = this.$el as HTMLElement;
			this.watcher.observer?.unobserve(mark);
			this.watcher.observer?.observe(mark);
		},
		loadIfNeeded(): void
		{
			if (this.isNear && this.grid.hasMorePages && !this.grid.isLoading && !this.hasFailed)
			{
				void showMore(this.grid, (this.context as GridContext).dataSource);
			}
		},
		retry(): void
		{
			void retryLoad(this.grid, (this.context as GridContext).dataSource);
		},
	},
	template: `
		<div
			class="ui-data-grid-infinite-loader"
			:class="{ '--failed': hasFailed }"
			:aria-hidden="!hasFailed"
			data-testid="ui-data-grid-infinite-sentinel"
		>
			<UiButton
				v-if="hasFailed"
				:text="loc('UI_DATA_GRID_LOAD_RETRY')"
				:size="ButtonSize.MEDIUM"
				:style="AirButtonStyle.OUTLINE_NO_ACCENT"
				:dataset="{ testid: 'ui-data-grid-load-retry' }"
				@click="retry"
			/>
		</div>
	`,
});

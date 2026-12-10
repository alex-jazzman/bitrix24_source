import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { defineComponent } from 'ui.vue3';

import { GRID_CONTEXT_KEY, LoadingState } from '../../const/const';
import { showMore } from '../../feature/change-query/change-query';
import { useGridStore } from '../../model/grid/grid';
import { type GridContext } from '../../model/grid/types';

import './show-more-row.css';

/** The last row of a paged table: the next page joins the rows above it. */
export const ShowMoreRow = defineComponent({
	name: 'UiDataGridShowMoreRow',
	components: {
		UiButton,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	setup()
	{
		return {
			grid: useGridStore(),
			AirButtonStyle,
			ButtonSize,
		};
	},
	computed: {
		isAppending(): boolean
		{
			return this.grid.loading === LoadingState.Append;
		},
		/** The rows of a new sort or filter are on their way: a page of the old ones would mix with them. */
		isReplacing(): boolean
		{
			return this.grid.loading === LoadingState.Replace;
		},
	},
	methods: {
		handleClick(): void
		{
			void showMore(this.grid, (this.context as GridContext).dataSource);
		},
	},
	template: `
		<div class="ui-data-grid-show-more-row" data-testid="ui-data-grid-show-more-row">
			<UiButton
				:text="loc('UI_DATA_GRID_SHOW_MORE')"
				:size="ButtonSize.MEDIUM"
				:style="AirButtonStyle.OUTLINE_NO_ACCENT"
				:dataset="{ testid: 'ui-data-grid-show-more' }"
				:loading="isAppending"
				:disabled="isReplacing"
				@click="handleClick"
			/>
		</div>
	`,
});

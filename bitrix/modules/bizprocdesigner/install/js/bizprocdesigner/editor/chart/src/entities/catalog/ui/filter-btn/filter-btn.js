import { BIcon, Outline } from 'ui.icon-set.api.vue';

import './filter-btn.css';

type FilterBtnSetup = {
	iconSet: { [string]: string },
};

// @vue/component
export const FilterBtn = {
	name: 'filter-btn',
	components: {
		BIcon,
	},
	setup(): FilterBtnSetup
	{
		return {
			iconSet: Outline,
		};
	},
	template: `
		<button class="editor-chart-catalog-filter-btn">
			<BIcon
				:name="iconSet.FILTER_2_LINES"
				:size="24"
			/>
		</button>
	`,
};

import { Loc } from 'main.core';
import { Illustration as UiIllustration, IllustrationName } from 'ui.system.illustration.vue';
import { HeadlineXs, TextSm } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { defineComponent } from 'ui.vue3';

import { GRID_CONTEXT_KEY, LoadingState } from '../../const/const';
import { retryLoad } from '../../feature/change-query/change-query';
import { useGridStore } from '../../model/grid/grid';
import { type EmptyStateView, type GridContext } from '../../model/grid/types';

import './empty-state.css';

/**
 * No rows: none match the filter, none at all, or they failed to load, which is no reason to reset the filter.
 * The component of the host takes the place of the texts, but not of the failed load: that one offers to retry.
 */
export const EmptyState = defineComponent({
	name: 'UiDataGridEmptyState',
	components: {
		HeadlineXs,
		TextSm,
		UiButton,
		UiIllustration,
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
			IllustrationName,
		};
	},
	computed: {
		options(): EmptyStateView
		{
			return this.grid.emptyView;
		},
		hasFailed(): boolean
		{
			return this.grid.loadError === LoadingState.Replace;
		},
		isCustom(): boolean
		{
			return !this.hasFailed && Boolean(this.options.component);
		},
		title(): string
		{
			if (this.hasFailed)
			{
				return Loc.getMessage('UI_DATA_GRID_LOAD_ERROR_TITLE') ?? '';
			}

			return this.options.title ?? Loc.getMessage('UI_DATA_GRID_EMPTY_TITLE') ?? '';
		},
		description(): string
		{
			if (this.hasFailed)
			{
				return Loc.getMessage('UI_DATA_GRID_LOAD_ERROR_DESCRIPTION') ?? '';
			}

			return this.options.description ?? Loc.getMessage('UI_DATA_GRID_EMPTY_DESCRIPTION') ?? '';
		},
		actionText(): string
		{
			return this.hasFailed ? (Loc.getMessage('UI_DATA_GRID_LOAD_RETRY') ?? '') : (this.options.actionText ?? '');
		},
	},
	methods: {
		handleAction(): void
		{
			if (this.hasFailed)
			{
				void retryLoad(this.grid, (this.context as GridContext).dataSource);

				return;
			}

			this.options.onAction?.();
		},
	},
	template: `
		<div
			class="ui-data-grid-empty-state"
			:class="{ '--custom': isCustom }"
			:data-failed="hasFailed || null"
			data-testid="ui-data-grid-empty-state"
		>
			<component :is="options.component" v-if="isCustom" :filtered="grid.isFiltered"/>
			<template v-else>
				<UiIllustration :name="options.illustration ?? IllustrationName.EMPTY_SEARCH" :size="120"/>
				<HeadlineXs tag="div">{{ title }}</HeadlineXs>
				<TextSm tag="p" class="ui-data-grid-empty-state__description">{{ description }}</TextSm>
				<span v-if="actionText" class="ui-data-grid-empty-state__action">
					<UiButton
						:text="actionText"
						:size="ButtonSize.MEDIUM"
						:style="AirButtonStyle.OUTLINE"
						:dataset="{ testid: 'ui-data-grid-empty-state-action' }"
						@click="handleAction"
					/>
				</span>
			</template>
		</div>
	`,
});

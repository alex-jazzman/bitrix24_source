import { BInput, InputDesign } from 'ui.system.input.vue';
import { BMenu } from 'ui.system.menu.vue';
import { Checkbox } from 'ui.system.checkbox.vue';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { defineComponent, type PropType } from 'vue';

import { type ExclusionQuery } from '../../infrastructure/service/search/types';
import './exclusion-toolbar.css';

export const ExclusionToolbar = defineComponent({
	name: 'CrmDuplicateSearchExclusionToolbar',
	components: { BInput, BMenu, Checkbox, UiButton },
	props: {
		query: { type: Object as PropType<ExclusionQuery>, required: true },
		selectedCount: { type: Number, required: true },
		selectableCount: { type: Number, required: true },
		busy: { type: Boolean, default: false },
	},
	emits: ['filter', 'sort', 'pageSize', 'selectPage', 'selectAll', 'restorePage'],
	setup()
	{
		return {
			inputDesign: InputDesign.LightGrey,
			disabledInputDesign: InputDesign.Disabled,
			buttonStyle: AirButtonStyle.OUTLINE_NO_ACCENT,
			buttonSize: ButtonSize.SMALL,
		};
	},
	data(): { showSortMenu: boolean, showPageSizeMenu: boolean }
	{
		return { showSortMenu: false, showPageSizeMenu: false };
	},
	computed: {
		sortOptions(): Object
		{
			const button = this.$refs.sortButton as { $el?: HTMLElement } | HTMLElement | undefined;

			return {
				bindElement: button && '$el' in button ? button.$el : button,
				closeOnItemClick: true,
				items: [
					{ id: 'id-asc', title: this.loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SORT_ID_ASC'), onClick: () => this.$emit('sort', 'id', 'asc') },
					{ id: 'id-desc', title: this.loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SORT_ID_DESC'), onClick: () => this.$emit('sort', 'id', 'desc') },
					{ id: 'name-asc', title: this.loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SORT_NAME_ASC'), onClick: () => this.$emit('sort', 'name', 'asc') },
					{ id: 'name-desc', title: this.loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SORT_NAME_DESC'), onClick: () => this.$emit('sort', 'name', 'desc') },
				],
			};
		},
		pageSizeOptions(): Object
		{
			const button = this.$refs.pageSizeButton as { $el?: HTMLElement } | HTMLElement | undefined;

			return {
				bindElement: button && '$el' in button ? button.$el : button,
				closeOnItemClick: true,
				items: [20, 50, 100].map((pageSize) => ({
					id: `page-size-${pageSize}`,
					title: String(pageSize),
					onClick: () => this.$emit('pageSize', pageSize),
				})),
			};
		},
	},
	template: `
		<div class="crm-duplicate-search-exclusion-toolbar" data-testid="crm-duplicate-search-exclusion-toolbar">
			<BInput :readonly="busy" data-testid="crm-duplicate-search-exclusion-id-filter" :design="busy ? disabledInputDesign : inputDesign"
				:aria-label="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_ARIA_ID_FILTER')"
				:placeholder="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_ID_FILTER')"
				:model-value="query.filter.entityId ? String(query.filter.entityId) : ''"
				@update:model-value="$emit('filter', 'entityId', $event)" />
			<BInput :readonly="busy" data-testid="crm-duplicate-search-exclusion-name-filter" :design="busy ? disabledInputDesign : inputDesign"
				:aria-label="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_ARIA_NAME_FILTER')"
				:placeholder="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_NAME_FILTER')"
				:model-value="query.filter.name ?? ''" @update:model-value="$emit('filter', 'name', $event)" />
			<div class="crm-duplicate-search-exclusion-toolbar__menu-anchor">
				<UiButton :disabled="busy" ref="sortButton" :dataset="{ testid: 'crm-duplicate-search-exclusion-sort' }" :text="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SORT')"
					:style="buttonStyle" :size="buttonSize" aria-haspopup="menu" :aria-expanded="String(showSortMenu)" @click="showSortMenu = true" />
				<BMenu v-if="showSortMenu" :options="sortOptions" @close="showSortMenu = false" />
			</div>
			<div class="crm-duplicate-search-exclusion-toolbar__menu-anchor">
				<UiButton :disabled="busy" ref="pageSizeButton" :dataset="{ testid: 'crm-duplicate-search-exclusion-page-size' }" :text="String(query.pageSize)"
					:style="buttonStyle" :size="buttonSize" :aria-label="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_ARIA_PAGE_SIZE')" aria-haspopup="menu" @click="showPageSizeMenu = true" />
				<BMenu v-if="showPageSizeMenu" :options="pageSizeOptions" @close="showPageSizeMenu = false" />
			</div>
			<Checkbox data-testid="crm-duplicate-search-exclusion-select-page" :model-value="selectedCount === selectableCount && selectableCount > 0"
				:indeterminate="selectedCount > 0 && selectedCount < selectableCount" :disabled="busy || selectableCount === 0"
				:aria-label="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_ARIA_SELECT_PAGE')"
				@update:model-value="$emit('selectPage', $event)" />
			<UiButton :dataset="{ testid: 'crm-duplicate-search-exclusion-select-all' }" :text="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SELECT_ALL')"
				:style="buttonStyle" :size="buttonSize" :disabled="busy" @click="$emit('selectAll')" />
			<UiButton :dataset="{ testid: 'crm-duplicate-search-exclusion-restore-page' }" :text="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE')"
				:style="buttonStyle" :size="buttonSize" :disabled="busy || selectedCount === 0" @click="$emit('restorePage')" />
		</div>
	`,
});

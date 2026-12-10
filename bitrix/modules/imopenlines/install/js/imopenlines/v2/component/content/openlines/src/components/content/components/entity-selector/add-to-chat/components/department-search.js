import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';

import { SearchItemLayout } from 'im.v2.component.elements.search-item-layout';

import { type ImolModelDepartment } from 'imopenlines.v2.model';
import { DepartmentService } from 'imopenlines.v2.provider.service';

import './css/department-search.css';

// search runs over the whole structure, only the rendered list is capped
const DEPARTMENT_LIST_LIMIT = 50;

// @vue/component
export const DepartmentSearch = {
	name: 'DepartmentSearch',
	components: { BIcon, SearchItemLayout },
	props: {
		query: {
			type: String,
			default: '',
		},
		selectedItems: {
			type: Array,
			default: () => [],
		},
	},
	emits: ['clickItem'],
	computed:
	{
		OutlineIcons: () => OutlineIcons,
		departments(): ImolModelDepartment[]
		{
			return this.$store.getters['openLines/department/getList']();
		},
		filteredDepartments(): ImolModelDepartment[]
		{
			if (this.query.length === 0)
			{
				return this.departments.slice(0, DEPARTMENT_LIST_LIMIT);
			}

			const processedQuery = this.query.toLowerCase();

			return this.departments
				.filter((department) => department.name.toLowerCase().includes(processedQuery))
				.slice(0, DEPARTMENT_LIST_LIMIT);
		},
		hasDepartments(): boolean
		{
			return this.filteredDepartments.length > 0;
		},
	},
	created()
	{
		void new DepartmentService().loadList();
	},
	methods:
	{
		isSelected(departmentId: number): boolean
		{
			return this.selectedItems.includes(departmentId);
		},
		selectDepartment(department: ImolModelDepartment, nativeEvent: PointerEvent)
		{
			this.$emit('clickItem', { departmentId: department.id, name: department.name, nativeEvent });
		},
		loc(key: string): string
		{
			return this.$Bitrix.Loc.getMessage(key);
		},
	},
	template: `
		<div v-if="hasDepartments" class="bx-imol-add-to-chat-entity-selector__department-list">
			<div class="bx-imol-add-to-chat-entity-selector__department-list-title">
				{{ loc('IMOL_ENTITY_SELECTOR_ADD_TO_CHAT_DEPARTMENT_SECTION') }}
			</div>
			<SearchItemLayout
				v-for="department in filteredDepartments"
				:key="department.id"
				:selected="isSelected(department.id)"
				@click="selectDepartment(department, $event)"
			>
				<template #avatar>
					<div class="bx-imol-add-to-chat-entity-selector__department-avatar">
						<BIcon :name="OutlineIcons.DEPARTMENT" />
					</div>
				</template>
				<template #header>
					<div class="bx-imol-add-to-chat-entity-selector__department-title">{{ department.name }}</div>
				</template>
				<template #subtitle>
					{{ loc('IMOL_ENTITY_SELECTOR_ADD_TO_CHAT_DEPARTMENT_ITEM_SUBTITLE') }}
				</template>
			</SearchItemLayout>
		</div>
	`,
};

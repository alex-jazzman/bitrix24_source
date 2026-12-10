import { Loc, Type } from 'main.core';
import { Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Chip, ChipDesign, ChipSize, type ChipImage } from 'ui.system.chip.vue';
import { defineComponent } from 'ui.vue3';

import { vHint } from '../../../lib/hint/v-hint';
import { vOverflowHint } from '../../../lib/overflow-hint/overflow-hint';
import { GRID_CONTEXT_KEY, UserView, type UserViewValue } from '../../../const/const';
import { getFilterItem, isFilterItemActive, toggleFilterItem } from '../../../feature/filter-by-value/filter-by-value';
import { useGridStore } from '../../../model/grid/grid';
import { type ColumnFilter, type FilterItem, type GridContext, type UserValue } from '../../../model/grid/types';
import { hint, type HintValue } from '../../../lib/hint/hint';
import { cellProps } from '../cell-props';

import { AVATAR_CONSTANTS, getAvatarTemplate, getAvatarView, type AvatarView } from './user-avatar';
import { UserName } from './user-name';

import './user-cell.css';

const VIEWS: Set<string> = new Set(Object.values(UserView));

/**
 * One user in the look the column chooses: the name next to the avatar, a pill that narrows
 * the list by the user (a chip with the photo), the avatar alone or a card with the job title
 * under the name.
 */
export const UserCell = defineComponent({
	name: 'UiDataGridUserCell',
	components: {
		Chip,
		UserName,
	},
	directives: {
		hint: vHint,
		'overflow-hint': vOverflowHint,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	props: cellProps,
	setup()
	{
		return {
			grid: useGridStore(),
			ChipDesign,
			ChipSize,
			Outline,
			UserView,
			...AVATAR_CONSTANTS,
		};
	},
	computed: {
		user(): UserValue | null
		{
			return Type.isPlainObject(this.value) ? this.value as UserValue : null;
		},
		/** Drawn by the cell itself (getAvatarTemplate): a card shows a larger one. */
		avatar(): AvatarView | null
		{
			return this.user ? getAvatarView(this.user, this.view === UserView.Card ? 32 : 24) : null;
		},
		/** A pill with nothing to filter by is the plain name. */
		view(): UserViewValue
		{
			const view = VIEWS.has(this.column.view ?? '') ? this.column.view as UserViewValue : UserView.Name;

			return view === UserView.Pill && !this.filterItem ? UserView.Name : view;
		},
		filterItem(): FilterItem | null
		{
			if (!(this.context as GridContext).filterId || !this.column.filter || !this.user)
			{
				return null;
			}

			return getFilterItem(this.column, this.user);
		},
		isFilterActive(): boolean
		{
			return this.filterItem !== null
				&& isFilterItemActive(this.grid.filterValues, this.column.filter as ColumnFilter, this.filterItem);
		},
		/** The chip draws no initials: a user without a photo gets the icon of a person. */
		pillImage(): ChipImage | null
		{
			return this.user?.avatar ? { src: this.user.avatar, alt: '' } : null;
		},
		/** Under the pill, so that it never covers the profile balloon over the avatar. */
		filterHint(): HintValue
		{
			const phrase = this.isFilterActive ? 'UI_DATA_GRID_HINT_FILTER_REMOVE' : 'UI_DATA_GRID_HINT_FILTER';

			return hint(Loc.getMessage(phrase) ?? '', 'bottom');
		},
		filterLabel(): string
		{
			const phrase = this.isFilterActive ? 'UI_DATA_GRID_FILTER_REMOVE' : 'UI_DATA_GRID_FILTER_ONLY';

			return Loc.getMessage(phrase, { '#VALUE#': this.filterItem?.label ?? '' }) ?? '';
		},
	},
	methods: {
		toggleFilter(): void
		{
			if (this.filterItem)
			{
				toggleFilterItem(
					(this.context as GridContext).filterId as string,
					this.column.filter as ColumnFilter,
					this.filterItem,
				);
			}
		},
	},
	template: `
		<div
			v-if="user"
			class="ui-data-grid-user-cell"
			:class="'--' + view"
			:data-testid="'ui-data-grid-user-' + rowId + '-' + column.id"
		>
			<Chip
				v-if="view === UserView.Pill"
				v-overflow-hint="filterHint ? filterHint.content : ''"
				:size="ChipSize.Sm"
				:design="isFilterActive ? ChipDesign.Tinted : ChipDesign.Outline"
				:text="user.name"
				:image="pillImage"
				:icon="pillImage ? null : Outline.PERSON"
				:withClear="isFilterActive"
				rounded
				trimmable
				role="button"
				:aria-pressed="isFilterActive"
				:aria-label="filterLabel"
				:data-testid="'ui-data-grid-user-pill-' + rowId + '-' + column.id"
				@click="toggleFilter"
				@clear="toggleFilter"
				@keydown.space.prevent="toggleFilter"
			/>
			<template v-else-if="view === UserView.Avatar">
				${getAvatarTemplate('avatar', 'role="img" :aria-label="user.name"')}
			</template>
			<template v-else-if="view === UserView.Card">
				${getAvatarTemplate('avatar', 'aria-hidden="true"')}
				<div class="ui-data-grid-user-cell__lines">
					<UserName :user="user"/>
					<span
						v-if="user.position"
						v-overflow-hint
						class="ui-text --xs --truncate ui-data-grid-user-cell__position"
					>{{ user.position }}</span>
				</div>
			</template>
			<template v-else>
				${getAvatarTemplate('avatar', 'aria-hidden="true"')}
				<UserName :user="user"/>
			</template>
		</div>
	`,
});

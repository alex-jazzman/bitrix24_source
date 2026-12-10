import { Loc, Type } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Popup } from 'ui.vue3.components.popup';
import { defineComponent } from 'ui.vue3';

import { vHint } from '../../../lib/hint/v-hint';
import { GRID_CONTEXT_KEY, UserView } from '../../../const/const';
import { getFilterItem, isFilterItemActive, toggleFilterItem } from '../../../feature/filter-by-value/filter-by-value';
import { useGridStore } from '../../../model/grid/grid';
import { type ColumnFilter, type FilterItem, type GridColumn, type GridContext, type UserValue } from '../../../model/grid/types';
import { hint, type HintValue } from '../../../lib/hint/hint';
import { cellProps } from '../cell-props';
import { openUserProfile } from '../user-cell/open-user-profile';
import { AVATAR_CONSTANTS, getAvatarTemplate, getAvatarView, UserAvatar, type AvatarView } from '../user-cell/user-avatar';
import { UserCell } from '../user-cell/user-cell';
import { UserName } from '../user-cell/user-name';

import '../photo-stack/photo-stack.css';
import './users-cell.css';

const MAX_STACKED_USERS = 3;

type PopupRef = { contains: (node: Node) => boolean };

/**
 * A list of users as a stack of the first avatars; the rest is counted on a button that opens
 * the whole list, a static AIR button xs: a cell needs no component for it. A list of one user
 * shows the name next to the avatar. With a filter field a click on an avatar narrows the list
 * by that user, and so does the filter button of the list.
 */
export const UsersCell = defineComponent({
	name: 'UiDataGridUsersCell',
	components: {
		BIcon,
		Popup,
		UserAvatar,
		UserCell,
		UserName,
	},
	directives: {
		hint: vHint,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	props: cellProps,
	setup()
	{
		return {
			grid: useGridStore(),
			Outline,
			...AVATAR_CONSTANTS,
		};
	},
	data()
	{
		return {
			isPopupShown: false,
		};
	},
	computed: {
		users(): UserValue[]
		{
			const users = Type.isArray(this.value) ? this.value as unknown[] : [];

			return users.filter((user: unknown): boolean => Type.isPlainObject(user)) as UserValue[];
		},
		stackedUsers(): UserValue[]
		{
			return this.users.slice(0, MAX_STACKED_USERS);
		},
		/** The avatars of the stack are drawn by the cell itself (getAvatarTemplate), those of the popup by UserAvatar. */
		stackedMembers(): { user: UserValue, avatar: AvatarView }[]
		{
			return this.stackedUsers.map((user: UserValue): { user: UserValue, avatar: AvatarView } => {
				return { user, avatar: getAvatarView(user) };
			});
		},
		restCount(): number
		{
			return this.users.length - this.stackedUsers.length;
		},
		showAllTitle(): string
		{
			return Loc.getMessage('UI_DATA_GRID_USERS_SHOW_ALL', { '#COUNT#': String(this.users.length) }) ?? '';
		},
		canFilter(): boolean
		{
			return Boolean((this.context as GridContext).filterId && this.column.filter);
		},
		/** One user of a list filters like the pill of a user column. */
		singleColumn(): GridColumn
		{
			return { ...this.column, view: this.canFilter ? UserView.Pill : UserView.Name };
		},
	},
	methods: {
		togglePopup(): void
		{
			this.isPopupShown = !this.isPopupShown;
		},
		getPopupOptions(): { [option: string]: unknown }
		{
			return {
				bindElement: this.$refs.more,
				className: 'ui-data-grid-users-cell__popup',
				padding: 0,
				offsetTop: 4,
				ariaLabel: this.column.title,
				// The button toggles the list itself: closing it on that click would open it again.
				autoHideHandler: (event: MouseEvent): boolean => {
					const target = event.target as Node;

					return !(this.$refs.more as HTMLElement).contains(target)
						&& !(this.$refs.popup as PopupRef | undefined)?.contains(target);
				},
			};
		},
		filterItem(user: UserValue): FilterItem | null
		{
			return this.canFilter ? getFilterItem(this.column, user) : null;
		},
		isFilterActive(user: UserValue): boolean
		{
			const item = this.filterItem(user);

			return item !== null && isFilterItemActive(this.grid.filterValues, this.column.filter as ColumnFilter, item);
		},
		filterTitle(user: UserValue): string
		{
			const phrase = this.isFilterActive(user) ? 'UI_DATA_GRID_FILTER_REMOVE' : 'UI_DATA_GRID_FILTER_ONLY';

			return Loc.getMessage(phrase, { '#VALUE#': user.name }) ?? '';
		},
		/** Under the avatar, so that it never covers the profile balloon above it. */
		filterHint(user: UserValue, position: 'top' | 'bottom' = 'bottom'): HintValue
		{
			if (!this.filterItem(user))
			{
				return '';
			}

			const phrase = this.isFilterActive(user) ? 'UI_DATA_GRID_HINT_FILTER_REMOVE' : 'UI_DATA_GRID_HINT_FILTER';

			return hint(Loc.getMessage(phrase) ?? '', position);
		},
		toggleFilter(user: UserValue): void
		{
			const item = this.filterItem(user);
			if (item)
			{
				this.isPopupShown = false;
				toggleFilterItem((this.context as GridContext).filterId as string, this.column.filter as ColumnFilter, item)
					.catch(() => {});
			}
		},
		handleUserClick(event: MouseEvent, user: UserValue): void
		{
			if (!user.url)
			{
				return;
			}

			openUserProfile(event, user.url);
			this.isPopupShown = false;
		},
	},
	template: `
		<UserCell
			v-if="users.length === 1"
			:column="singleColumn"
			:value="users[0]"
			:rowId="rowId"
			:editable="editable"
			:lines="lines"
		/>
		<div
			v-else-if="users.length > 1"
			class="ui-data-grid-users-cell"
			:data-testid="'ui-data-grid-users-' + rowId + '-' + column.id"
		>
			<div class="ui-data-grid-photo-stack">
				<span
					v-for="{ user, avatar } in stackedMembers"
					:key="user.id"
					v-hint="filterHint(user)"
					class="ui-data-grid-photo-stack__photo ui-data-grid-users-cell__member"
					:class="{ '--filter': filterItem(user), '--active': isFilterActive(user) }"
					:role="filterItem(user) ? 'button' : 'img'"
					:tabindex="filterItem(user) ? 0 : null"
					:aria-pressed="filterItem(user) ? isFilterActive(user) : null"
					:aria-label="filterItem(user) ? filterTitle(user) : user.name"
					:data-testid="'ui-data-grid-users-member-' + rowId + '-' + column.id + '-' + user.id"
					@click="toggleFilter(user)"
					@keydown.enter.prevent="toggleFilter(user)"
				>
					${getAvatarTemplate('avatar', 'aria-hidden="true"')}
				</span>
			</div>
			<button
				v-if="restCount > 0"
				ref="more"
				type="button"
				class="ui-data-grid-users-cell__more ui-btn --air ui-btn-xs --style-plain-no-accent ui-btn-no-caps"
				:aria-label="showAllTitle || null"
				aria-haspopup="dialog"
				:aria-expanded="isPopupShown"
				:data-testid="'ui-data-grid-users-more-' + rowId + '-' + column.id"
				@click="togglePopup"
			><span class="ui-btn-text"><span class="ui-btn-text-inner">+{{ restCount }}</span></span></button>
			<Popup
				v-if="isPopupShown"
				ref="popup"
				:options="getPopupOptions()"
				@close="isPopupShown = false"
			>
				<ul class="ui-data-grid-users-cell__list">
					<li v-for="user in users" :key="user.id" class="ui-data-grid-users-cell__entry">
						<component
							:is="user.url ? 'a' : 'div'"
							:href="user.url"
							class="ui-data-grid-users-cell__item"
							:data-testid="'ui-data-grid-users-item-' + rowId + '-' + column.id + '-' + user.id"
							@click="handleUserClick($event, user)"
						>
							<UserAvatar :user="user" aria-hidden="true"/>
							<UserName :user="user" :link="false" :balloon="false"/>
						</component>
						<button
							v-if="filterItem(user)"
							type="button"
							class="ui-data-grid-users-cell__filter"
							:class="{ '--active': isFilterActive(user) }"
							:aria-pressed="isFilterActive(user)"
							v-hint="filterHint(user, 'top')"
							:aria-label="filterTitle(user)"
							:data-testid="'ui-data-grid-users-filter-' + rowId + '-' + column.id + '-' + user.id"
							@click="toggleFilter(user)"
						>
							<BIcon
								:name="Outline.FILTER"
								:size="18"
								:color="isFilterActive(user) ? 'var(--ui-color-accent-main-primary)' : 'var(--ui-color-base-4)'"
							/>
						</button>
					</li>
				</ul>
			</Popup>
		</div>
	`,
});

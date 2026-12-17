import { Type } from 'main.core';
import type { PopupOptions } from 'main.popup';

import { Popup } from 'ui.vue3.components.popup';
import { RichLoc } from 'ui.vue3.components.rich-loc';
import { Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { Core } from 'tasks.v2.core';
import { Model } from 'tasks.v2.const';
import { HoverPill } from 'tasks.v2.component.elements.hover-pill';
import { FieldHoverButton } from 'tasks.v2.component.elements.field-hover-button';
import { FieldAdd } from 'tasks.v2.component.elements.field-add';
import { Hint } from 'tasks.v2.component.elements.hint';
import { UserLabel } from 'tasks.v2.component.elements.user-label';
import { showLimit } from 'tasks.v2.lib.show-limit';
import { idUtils } from 'tasks.v2.lib.id-utils';
import { usersDialog, type UserDialogItem } from 'tasks.v2.lib.user-selector-dialog';
import { loadUsersAbsenceInfo } from 'tasks.v2.component.absence-popup';
import { userService } from 'tasks.v2.provider.service.user-service';
import type { UserModel } from 'tasks.v2.model.users';

import { Users } from './users/users';
import { More } from './more/more';
import './participants.css';

const maxUsers = 4;
const hintActionPlaceholder = /\[\/?action]/g;

// @vue/component
export const Participants = {
	name: 'TaskParticipants',
	components: {
		RichLoc,
		Popup,
		HoverPill,
		FieldAdd,
		FieldHoverButton,
		Hint,
		UserLabel,
		Users,
		More,
	},
	props: {
		taskId: {
			type: [Number, String],
			required: true,
		},
		context: {
			type: String,
			required: true,
		},
		userIds: {
			type: Array,
			required: true,
		},
		canAdd: {
			type: Boolean,
			default: true,
		},
		canRemove: {
			type: Boolean,
			default: true,
		},
		withHint: {
			type: Boolean,
			default: false,
		},
		hintAction: {
			type: Function,
			default: null,
		},
		hintText: {
			type: String,
			default: '',
		},
		useRemoveAll: {
			type: Boolean,
			default: false,
		},
		single: {
			type: Boolean,
			default: false,
		},
		multipleOnPlus: {
			type: Boolean,
			default: false,
		},
		inline: {
			type: Boolean,
			default: false,
		},
		avatarOnly: {
			type: Boolean,
			default: false,
		},
		dataset: {
			type: Object,
			required: true,
		},
		isLocked: {
			type: Boolean,
			default: false,
		},
		featureId: {
			type: String,
			default: '',
		},
		showMenu: {
			type: Boolean,
			default: true,
		},
		forceEdit: {
			type: Boolean,
			default: false,
		},
		updateOnSelection: {
			type: Boolean,
			default: false,
		},
		warnAboutAbsence: {
			type: [Boolean, String],
			default: false,
		},
		ariaLabel: {
			type: String,
			default: '',
		},
		userAriaLabelTemplate: {
			type: String,
			default: '',
		},
		addAriaLabel: {
			type: String,
			default: '',
		},
		ariaHaspopup: {
			type: String,
			default: '',
		},
		clearAriaLabel: {
			type: String,
			default: '',
		},
	},
	emits: ['update', 'hintClick', 'absenceLoaded'],
	setup(): Object
	{
		return {
			Outline,
		};
	},
	data(): Object
	{
		return {
			isDialogShown: false,
			isMoreShown: false,
			isHintShown: false,
			isHintActionPending: false,
			isHovered: false,
			isFocusWithin: false,
			returnFocusElement: null,
			dialogUserIds: [],
		};
	},
	computed: {
		isEdit(): boolean
		{
			return idUtils.isReal(this.taskId);
		},
		removableUserId(): number
		{
			if (this.multipleOnPlus)
			{
				return 0;
			}

			return this.canAdd ? Core.getParams().currentUser.id : 0;
		},
		userCount(): number
		{
			return this.userIds.length;
		},
		popupOptions(): Function
		{
			return (): PopupOptions => ({
				id: 'tasks-field-users-more-popup',
				bindElement: this.$refs.anchor,
				padding: 18,
				maxWidth: 300,
				maxHeight: 300,
				offsetTop: 8,
				focusTrap: true,
				closeByEsc: true,
				ariaLabel: this.loc('TASKS_V2_USERS_MORE_POPUP_ARIA_LABEL'),
				targetContainer: document.body,
			});
		},
		hintOptions(): PopupOptions
		{
			return {
				focusTrap: { initialFocus: false },
				ariaLabel: this.hintText.replaceAll(hintActionPlaceholder, ''),
			};
		},
		bodyUserIds(): number[]
		{
			return this.userIds.slice(0, maxUsers);
		},
		moreUserIds(): number[]
		{
			return this.userIds.slice(maxUsers);
		},
		popupUserIds(): number[]
		{
			return this.inline && !this.canAdd ? this.userIds : this.moreUserIds;
		},
		withRemove(): boolean
		{
			if (!this.canRemove)
			{
				return false;
			}

			if (!this.useRemoveAll || this.userCount <= maxUsers)
			{
				return false;
			}

			return this.isDialogShown || this.isHovered;
		},
	},
	watch: {
		userCount(): void
		{
			if (this.popupUserIds.length === 0)
			{
				this.isMoreShown = false;
			}
		},
	},
	mounted(): void
	{
		void userService.list(this.userIds);
	},
	methods: {
		getUser(userId: number): UserModel
		{
			return this.$store.getters[`${Model.Users}/getById`](userId);
		},
		handleClick(): void
		{
			if (this.canAdd)
			{
				void this.showDialog();

				return;
			}

			if (this.userIds.length === 1)
			{
				BX.SidePanel.Instance.emulateAnchorClick(userService.getUrl(this.userIds[0]));

				return;
			}

			this.isMoreShown = true;
		},
		handleMore(): void
		{
			if ((!this.isEdit || this.inline) && this.canAdd)
			{
				void this.showDialog();

				return;
			}

			this.isMoreShown = true;
		},
		async showDialog(plus: boolean = false): Promise<void>
		{
			if (this.isLocked)
			{
				void showLimit({
					featureId: this.featureId,
					bindElement: this.$refs.anchor,
				});

				return;
			}

			this.returnFocusElement = document.activeElement;

			if (this.withHint)
			{
				this.isHintShown = true;
				this.hintPromise = new Resolvable();

				if (await this.hintPromise === false)
				{
					return;
				}
			}

			this.isDialogShown = true;
			this.dialogUserIds = [...this.userIds];
			void usersDialog.show({
				targetNode: this.$refs.anchor,
				ids: this.userIds,
				selectableIds: this.canRemove ? null : new Set([this.removableUserId]),
				onClose: this.handleDialogClose,
				onSelect: this.updateOnSelection ? this.handleDialogSelection : null,
				onDeselect: this.updateOnSelection ? this.handleDialogSelection : null,
				isMultiple: !this.single && (!this.multipleOnPlus || plus),
			});
		},
		handleDialogSelection(): void
		{
			const userIds = this.getUserIds(usersDialog.getDialog().getSelectedItems());
			void userService.list(userIds);
			this.updateUsers(userIds, true, this.dialogUserIds);
		},
		async handleDialogClose(userIds: number[], items: UserDialogItem[]): Promise<void>
		{
			this.isDialogShown = false;
			if (usersDialog.getDialog().isLoaded())
			{
				this.updateUsers(this.getUserIds(items), false, this.dialogUserIds);

				if (this.warnAboutAbsence)
				{
					void this.loadUsersAbsenceInfo(items);
				}
			}

			await this.focusTrigger();
		},
		async focusTrigger(): Promise<void>
		{
			const captured = this.returnFocusElement;
			this.returnFocusElement = null;

			await this.$nextTick();

			if (captured?.isConnected)
			{
				captured.focus?.();

				return;
			}

			const trigger = this.$refs.root?.querySelector('.b24-hover-pill-content');
			if (trigger?.isConnected)
			{
				trigger.focus();
			}
		},
		getUserIds(items: UserDialogItem[]): number[]
		{
			if (!Array.isArray(items))
			{
				return [];
			}

			const itemsNew = [...items];
			const itemsSorted = itemsNew.sort((a, b) => {
				const getIsOnVacation = (item: UserDialogItem): boolean => {
					return item.customData?.get?.('isOnVacation') === true;
				};

				const isOnVacationA = getIsOnVacation(a);
				const isOnVacationB = getIsOnVacation(b);

				if (isOnVacationA === isOnVacationB)
				{
					return 0;
				}

				return isOnVacationA ? 1 : -1;
			});
			const ids = itemsSorted.map(({ id }) => id);

			return ids.filter((id) => Type.isNumber(id) || Number.isNaN(id));
		},
		async removeUser(userId: number): Promise<void>
		{
			const remover = document.activeElement?.closest?.('.b24-hover-pill-remover') ?? null;
			const list = remover?.closest('.tasks-field-users') ?? null;
			const index = list ? [...list.querySelectorAll('.b24-hover-pill-remover')].indexOf(remover) : 0;

			this.updateUsers(this.userIds.filter((id) => id !== userId));

			await this.focusAfterRemove(list, index);
		},
		async removeAll(): Promise<void>
		{
			this.updateUsers([]);

			await this.focusAfterRemove(null, 0);
		},
		async focusAfterRemove(list: ?HTMLElement, index: number): Promise<void>
		{
			await this.$nextTick();

			const removers = list?.isConnected ? [...list.querySelectorAll('.b24-hover-pill-remover')] : [];
			const neighbour = removers[index] ?? removers.at(-1);
			if (neighbour)
			{
				neighbour.focus();

				return;
			}

			const root = this.$refs.root;
			const trigger = root?.querySelector('.b24-field-hover-button')
				?? root?.querySelector('.b24-hover-pill-content');
			if (trigger?.isConnected)
			{
				trigger.focus();
			}
		},
		updateUsers(userIds: number[], isIntermediateSelection: boolean = false, initialUserIds?: number[]): void
		{
			this.$emit('update', userIds, isIntermediateSelection, initialUserIds);
		},
		async handleHintClick(): Promise<void>
		{
			if (this.isHintActionPending)
			{
				return;
			}

			this.isHintActionPending = true;
			try
			{
				if (this.hintAction && await this.hintAction() === false)
				{
					return;
				}

				if (!this.isHintShown)
				{
					return;
				}

				this.$emit('hintClick');
				this.hintPromise.resolve(true);
				this.isHintShown = false;
			}
			catch (error)
			{
				console.error(error);
			}
			finally
			{
				this.isHintActionPending = false;
			}
		},
		closeHint(): void
		{
			this.hintPromise.resolve(false);

			this.isHintShown = false;
		},
		async loadUsersAbsenceInfo(items: UserDialogItem[] = []): Promise<void>
		{
			const loadedUserIds = await loadUsersAbsenceInfo(items);

			if (loadedUserIds.length > 0)
			{
				this.$emit('absenceLoaded', loadedUserIds);
			}
		},
	},
	template: `
		<div
			ref="root"
			v-bind="dataset"
			@mouseenter="isHovered = true"
			@mouseleave="isHovered = false"
			@focusin="isFocusWithin = true"
			@focusout="isFocusWithin = false"
		>
			<FieldAdd
				v-if="userCount === 0"
				:icon="Outline.PERSON"
				:ariaLabel="addAriaLabel || ariaLabel"
				:ariaHaspopup
				:ariaExpanded="ariaLabel ? isDialogShown : null"
				:isLocked
				@click="showDialog"
			/>
			<div v-else-if="inline && userCount > 1 || avatarOnly" class="tasks-field-users-inline">
				<HoverPill
					compact
					:ariaLabel
					:ariaHaspopup
					:ariaExpanded="ariaLabel ? isDialogShown : null"
					@click="handleClick"
				>
					<template v-for="userId in bodyUserIds" :key="userId">
						<UserLabel class="tasks-field-user --inline" :user="getUser(userId)" avatarOnly/>
					</template>
				</HoverPill>
				<More
					:count="moreUserIds.length"
					:withRemove
					inline
					@showMore="handleMore"
					@removeAll="removeAll"
				/>
			</div>
			<div v-else class="tasks-field-users-value">
				<Users
					:taskId
					:isEdit
					:userIds="bodyUserIds"
					:canAdd
					:canRemove="canRemove && !multipleOnPlus"
					:removableUserId
					:single
					:inline
					:showMenu
					:forceEdit
					:ariaLabel
					:userAriaLabelTemplate
					:ariaHaspopup
					:ariaExpanded="ariaLabel ? isDialogShown : null"
					:clearAriaLabel
					@edit="showDialog"
					@remove="removeUser"
				>
					<template #user="slotProps">
						<slot name="user" v-bind="slotProps"/>
					</template>
				</Users>
				<FieldHoverButton
					v-if="canAdd && !inline"
					:icon="Outline.PLUS_L"
					:isVisible="isDialogShown || isHovered || isFocusWithin"
					:isLocked
					:ariaLabel
					:ariaHaspopup
					:ariaExpanded="ariaLabel ? isDialogShown : null"
					@click="showDialog(true)"
				/>
				<More
					:count="moreUserIds.length"
					:withRemove
					@showMore="handleMore"
					@removeAll="removeAll"
				/>
			</div>
			<div ref="anchor"/>
		</div>
		<Popup v-if="isMoreShown" :options="popupOptions()" @close="isMoreShown = false">
			<Users
				:taskId
				:isEdit
				:userIds="popupUserIds"
				:canAdd
				:canRemove
				:removableUserId
				:single
				:showMenu
				:forceEdit
				:clearAriaLabel
				fromPopup
				@edit="showDialog"
				@remove="removeUser"
			>
				<template #user="slotProps">
					<slot name="user" v-bind="slotProps"/>
				</template>
			</Users>
		</Popup>
		<Hint v-if="isHintShown" :bindElement="$refs.anchor" :options="hintOptions" @close="closeHint">
			<RichLoc class="tasks-field-users-hint" :text="hintText" placeholder="[action]">
				<template #action="{ text }">
					<span @click="handleHintClick">{{ text }}</span>
				</template>
			</RichLoc>
		</Hint>
	`,
};

function Resolvable(): Promise
{
	const promise = new Promise((resolve) => {
		this.resolve = resolve;
	});

	promise.resolve = this.resolve;

	return promise;
}

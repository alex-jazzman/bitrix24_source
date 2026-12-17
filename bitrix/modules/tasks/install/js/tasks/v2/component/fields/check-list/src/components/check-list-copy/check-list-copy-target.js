import { Event, Tag, Text } from 'main.core';

import { BMenu } from 'ui.system.menu.vue';
import { type MenuOptions, type MenuItemOptions } from 'ui.system.menu';

import { EntitySelectorDialog, restoreOpenerFocus } from 'tasks.v2.lib.entity-selector-dialog';
import { type TaskId } from 'tasks.v2.lib.id-utils';

import {
	CopyCreateActionPlacement,
	getCopyTargetConfig,
	type CopyTargetConfig,
} from '../../lib/copy/copy-target-config';

import './check-list-copy-target.css';

export const CopyTargetKind = Object.freeze({
	This: 'this',
	Other: 'other',
	Create: 'create',
});

export type CopyTargetSelection = {
	kind: string,
	entityId: ?TaskId,
	title: string,
};

// @vue/component
export const CheckListCopyTarget = {
	name: 'CheckListCopyTarget',
	components: {
		BMenu,
	},
	props: {
		bindElement: {
			type: Object,
			default: null,
		},
		sourceEntityId: {
			type: [Number, String],
			required: true,
		},
		sourceEntity: {
			type: Object,
			required: true,
		},
		checkListId: {
			type: [Number, String],
			required: true,
		},
	},
	emits: ['select', 'close'],
	data(): Object
	{
		return {
			isMenuShown: true,
			isPickerShown: false,
		};
	},
	computed: {
		config(): CopyTargetConfig
		{
			return getCopyTargetConfig(this.sourceEntityId);
		},
		canReceive(): boolean
		{
			return this.config.canReceive(this.sourceEntity);
		},
		canCreateHere(): boolean
		{
			const { createAction } = this.config;

			return createAction.placement === CopyCreateActionPlacement.Menu && createAction.isVisible();
		},
		canCreateInPicker(): boolean
		{
			const { createAction } = this.config;

			return createAction.placement === CopyCreateActionPlacement.Footer && createAction.isVisible();
		},
		menuOptions(): MenuOptions
		{
			return {
				id: `check-list-copy-target-menu-${Text.getRandom()}`,
				className: 'tasks-check-list-copy-target-menu',
				bindElement: this.bindElement,
				ariaLabel: this.loc(this.config.labels.pickerLabel),
				minWidth: 250,
				offsetLeft: -100,
				items: this.menuItems,
				targetContainer: document.body,
				closeByEsc: true,
				closeOnItemClick: false,
			};
		},
		menuItems(): MenuItemOptions[]
		{
			const { labels, icons } = this.config;

			return [
				...(this.canReceive ? [{
					title: this.loc(labels.targetThis),
					icon: icons.targetThis,
					dataset: {
						id: `CheckListCopyTargetThis-${this.checkListId}`,
						testid: 'tasks-check-list-copy-target-this',
					},
					onClick: this.handleThisTarget,
				}] : []),
				{
					title: this.loc(labels.targetOther),
					icon: icons.targetOther,
					dataset: {
						id: `CheckListCopyTargetOther-${this.checkListId}`,
						testid: 'tasks-check-list-copy-target-other',
					},
					onClick: this.handleOtherTarget,
				},
				...(this.canCreateHere ? [{
					title: this.loc(labels.targetCreate),
					icon: icons.targetCreate,
					dataset: {
						id: `CheckListCopyTargetCreate-${this.checkListId}`,
						testid: 'tasks-check-list-copy-target-create',
					},
					onClick: this.handleCreateTarget,
				}] : []),
			];
		},
	},
	created(): void
	{
		this.picker = null;
	},
	beforeUnmount(): void
	{
		this.picker?.destroy();
	},
	methods: {
		handleThisTarget(): void
		{
			this.selectTarget(CopyTargetKind.This, this.sourceEntityId);
		},
		handleOtherTarget(): void
		{
			this.isMenuShown = false;
			this.isPickerShown = true;

			this.picker ??= this.createPicker();
			this.picker.showTo(this.bindElement);
		},
		handleCreateTarget(): void
		{
			const title = this.picker?.getTagSelectorQuery() ?? '';

			this.isPickerShown = false;
			this.picker?.hide();

			this.selectTarget(CopyTargetKind.Create, this.config.newEntityId(), title);
		},
		createPickerFooter(): HTMLElement
		{
			const footer = Tag.render`
				<button
					type="button"
					class="ui-selector-footer-link ui-selector-footer-link-add tasks-check-list-copy-target-create"
					data-testid="tasks-check-list-copy-target-create"
				>${this.loc(this.config.labels.targetCreate)}</button>
			`;

			Event.bind(footer, 'click', this.handleCreateTarget);

			return footer;
		},
		createPicker(): EntitySelectorDialog
		{
			const { labels, selectorEntity, selectorOptions } = this.config;

			return new EntitySelectorDialog({
				context: 'tasks-card',
				ariaLabel: this.loc(labels.pickerLabel),
				width: 385,
				height: 385,
				multiple: false,
				enableSearch: true,
				dropdownMode: true,
				entities: [
					{
						id: selectorEntity,
						options: selectorOptions(this.sourceEntityId),
					},
				],
				footer: this.canCreateInPicker ? this.createPickerFooter() : null,
				events: {
					'Item:onSelect': this.handlePickerSelect,
				},
				popupOptions: {
					className: 'popup-window_entity-picker-no-check',
					events: {
						onClose: this.handlePickerClose,
					},
				},
			});
		},
		handlePickerSelect(): void
		{
			const [item] = this.picker.getSelectedItems();
			if (!item)
			{
				return;
			}

			this.isPickerShown = false;
			this.picker.hide();

			this.selectTarget(CopyTargetKind.Other, this.config.toEntityId(item.getId()));
		},
		handlePickerClose(): void
		{
			if (!this.isPickerShown)
			{
				return;
			}

			this.isPickerShown = false;
			restoreOpenerFocus(this.bindElement);
			this.$emit('close');
		},
		handleMenuClose(): void
		{
			this.isMenuShown = false;

			if (!this.isPickerShown)
			{
				this.$emit('close');
			}
		},
		selectTarget(kind: string, entityId: ?TaskId, title: string = ''): void
		{
			this.$emit('select', ({ kind, entityId, title }: CopyTargetSelection));
			this.$emit('close');
		},
	},
	template: `
		<div class="tasks-check-list-copy-target">
			<BMenu v-if="isMenuShown" :options="menuOptions" @close="handleMenuClose"/>
		</div>
	`,
};

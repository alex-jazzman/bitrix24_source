import { Event, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { type Popup } from 'main.popup';
import { FocusNavigator } from 'ui.a11y';
import { Outline } from 'ui.icon-set.api.core';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { type MenuOptions, type MenuItemOptions } from 'ui.vue3.components.menu';

import { MenuButton } from '../../../../shared/ui';
import { findDialogPopup } from '../../../../shared/utils';
import './template-name-input.css';

const TEMPLATE_NAME_MENU_TEST_ID = 'bizprocdesigner-editor-template-name-menu';
const TEMPLATE_NAME_MENU_SELECTOR = `[data-testid="${TEMPLATE_NAME_MENU_TEST_ID}"]`;

type TemplateNameInputData = {
	isEditing: boolean,
	editedTitle: string,
};

// @vue/component
export const TemplateNameInput = {
	name: 'TemplateNameInput',
	components:
	{
		UiButton,
		MenuButton,
	},
	props:
	{
		title:
		{
			type: String,
			default: '',
		},
		readonly:
		{
			type: Boolean,
			default: false,
		},
		/** @type MenuOptions */
		dropdownOptions:
		{
			type: [Object],
			default: () => ({}),
		},
	},
	emits: ['update:title'],
	setup(): Object
	{
		return {
			ButtonSize,
			AirButtonStyle,
			Outline,
			Type,
			TEMPLATE_NAME_MENU_TEST_ID,
		};
	},
	data(): TemplateNameInputData
	{
		return {
			isEditing: false,
			editedTitle: this.title,
		};
	},
	computed:
	{
		preparedOptions(): MenuOptions
		{
			const options = this.dropdownOptions;
			const items = Type.isArrayFilled(options.items) ? options.items : [];
			const preparedItems = Type.isArrayFilled(items)
				? this.prepareItems(items)
				: items;

			return {
				...options,
				items: [
					this.getEditingMenuItems(),
					...preparedItems,
				],
			};
		},
		menuAriaLabel(): string
		{
			return this.$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_TOP_PANEL_TITLE_MENU_ARIA_LABEL');
		},
		inputAriaLabel(): string
		{
			return this.$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_TOP_PANEL_TITLE_INPUT_ARIA_LABEL');
		},
	},
	watch: {
		isEditing(isEditing: boolean): void
		{
			if (isEditing)
			{
				Event.bind(document, 'click', this.onClickOutside, { capture: true });
			}
			else
			{
				Event.unbind(document, 'click', this.onClickOutside, { capture: true });
			}
		},
	},
	updated(): void
	{
		this.nameRenameButtons();
	},
	methods:
	{
		/**
		 * UiButton builds its native button imperatively, so an attribute bound in the template never
		 * reaches it. The buttons of the rename mode come and go with it, hence the naming on every update.
		 */
		nameRenameButtons(): void
		{
			this.$refs.saveButton?.button?.setProps({
				'aria-label': this.$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_TOP_PANEL_TITLE_SAVE_ARIA_LABEL'),
			});
			this.$refs.cancelButton?.button?.setProps({
				'aria-label': this.$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_TOP_PANEL_TITLE_CANCEL_ARIA_LABEL'),
			});
		},
		getEditingMenuItems(): MenuItemOptions
		{
			return {
				title: this.$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_TOP_PANEL_TITLE_ACTION_CHANGE'),
				icon: Outline.EDIT_M,
				onClick: this.onStartEditing,
			};
		},
		onStartEditing(): void
		{
			if (this.readonly)
			{
				return;
			}

			// "Rename" is chosen in the menu of the name, and the focus is on its item. The menu closes right
			// after the choice and fades out, and until it is gone the focus is fought over: the menu gives it
			// back to its arrow, the arrow leaves together with the view mode, the focus falls to the page.
			// The field takes it on appearing and once more when the menu is gone for good.
			const menuPopup = findDialogPopup(document.activeElement);

			this.isEditing = true;
			this.editedTitle = this.title;

			if (menuPopup !== null && !menuPopup.isDestroyed())
			{
				menuPopup.subscribeOnce('onDestroy', this.confirmEditInputFocus);
			}

			this.$nextTick(() => {
				this.$refs?.editInput?.focus();
			});
		},
		/**
		 * The menu is gone and moves the focus no more. The field takes the focus only if nobody holds it:
		 * it is lost, or still in the menu that is going away. The focus the user has moved elsewhere stays.
		 */
		confirmEditInputFocus(event: BaseEvent): void
		{
			const input = this.$refs.editInput;
			if (!this.isEditing || !input?.isConnected)
			{
				return;
			}

			const menuPopup: Popup = event.getTarget();
			const activeElement = document.activeElement;
			const isInMenu = Boolean(activeElement && menuPopup.getPopupContainer()?.contains(activeElement));
			if (FocusNavigator.isFocusLost() || !activeElement?.isConnected || isInMenu)
			{
				input.focus();
			}
		},
		onSaveTitle(): void
		{
			if (this.readonly)
			{
				this.onCancelEditing();

				return;
			}

			this.$emit('update:title', this.editedTitle);
			this.stopEditing();
		},
		onCancelEditing(): void
		{
			this.stopEditing();
		},
		/**
		 * The field and its buttons leave together with the rename mode. A focus that was in them would fall
		 * to the page, so it goes to the arrow of the menu of the name, which comes back with the view mode.
		 * Without the arrow (readonly) the focus stays where it falls.
		 */
		stopEditing(): void
		{
			const hadFocus = this.$el.contains(document.activeElement);

			this.isEditing = false;

			if (hadFocus)
			{
				this.$nextTick(() => {
					this.$el?.querySelector(TEMPLATE_NAME_MENU_SELECTOR)?.focus();
				});
			}
		},
		prepareItems(items: Array): Array<MenuItemOptions>
		{
			return items.map((item) => {
				if (Type.isString(item.onClick) && Type.isFunction(this[item.onClick]))
				{
					return {
						...item,
						onClick: this[item.onClick].bind(this),
					};
				}

				return item;
			});
		},
		onClickOutside(event: MouseEvent): void
		{
			// The click has put the focus where the user wanted it, so it is not moved to the arrow.
			if (!this.$el.contains(event.target))
			{
				this.isEditing = false;
			}
		},
	},
	template: `
		<div
			v-if="!isEditing"
			class="ui-top-panel-editable-title-box"
			data-testid="bizprocdesigner-editor-template-name-box"
		>
			<div class="ui-top-panel-editable-title">
				<span
					data-testid="bizprocdesigner-editor-template-name"
					@click="onStartEditing"
				>{{ title }}</span>
			</div>
			<MenuButton
				v-if="!readonly"
				:options="preparedOptions"
				:icon="Outline.CHEVRON_DOWN_M"
				:buttonStyle="AirButtonStyle.PLAIN_NO_ACCENT"
				:dataset="{ testid: TEMPLATE_NAME_MENU_TEST_ID }"
				:ariaLabel="menuAriaLabel"
			/>
		</div>
		<div
			v-else
			class="ui-top-panel-editable-title-edit-box"
			data-testid="bizprocdesigner-editor-template-name-edit-box"
		>
			<input
				v-model="editedTitle"
				ref="editInput"
				class="ui-top-panel-editable-title-edit-input"
				:aria-label="inputAriaLabel"
				data-testid="bizprocdesigner-editor-template-name-input"
				@keydown.enter.prevent="onSaveTitle"
			/>
			<div class="ui-top-panel-editable-title-edit-buttons">
				<UiButton
					:leftIcon="Outline.CHECK_M"
					:size="ButtonSize.EXTRA_EXTRA_SMALL"
					:dataset="{ testid: 'bizprocdesigner-editor-template-name-save' }"
					ref="saveButton"
					@click="onSaveTitle"
				/>
				<UiButton
					:leftIcon="Outline.CROSS_L"
					:size="ButtonSize.EXTRA_EXTRA_SMALL"
					:style="AirButtonStyle.OUTLINE"
					:dataset="{ testid: 'bizprocdesigner-editor-template-name-cancel' }"
					ref="cancelButton"
					@click="onCancelEditing"
				/>
			</div>
		</div>
	`,
};

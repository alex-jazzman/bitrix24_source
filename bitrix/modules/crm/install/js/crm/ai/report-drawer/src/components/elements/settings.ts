import { defineComponent, PropType, markRaw } from 'ui.vue3';
import { AirButtonStyle, Button, ButtonIcon, ButtonSize } from 'ui.vue3.components.button';
import { Text, Loc, Type } from 'main.core';
import { type MenuItemOptions, MenuManager } from 'main.popup';

import { LaunchAvailability, LaunchControl } from 'crm.ai.launch-availability';

import { type DrawerLaunchState, type SettingButton, type SettingButtonId } from '../../types';
import { copyToClipboard } from '../../lib/clipboard';

type SettingsMenuOnclick = (
	event?: MouseEvent,
	menuItem?: { setText: (text: string) => void },
) => Object;

const SETTING_BUTTON_ID = {
	CHOOSE_NEW_SCRIPT: 'choose-new-script',
	ANALYTICS: 'analytics',
	DELIMITER: 'delimiter',
	SHARE_SLIDER: 'share-slider',
	HOW_IT_WORKS: 'how-it-works',
} as const;

export const Settings = defineComponent({
	name: 'Settings',

	components: {
		Button,
	},

	props: {
		launchState: {
			type: Object as PropType<DrawerLaunchState>,
			required: true,
		},
		buttons: {
			type: Array as PropType<SettingButton[]>,
			required: true,
		},
		shareLink: {
			type: String,
			default: null,
		},
	},

	emits: ['chooseNewScript', 'refreshLaunchAvailability'],

	setup()
	{
		return {
			launchBinding: markRaw({ control: null as LaunchControl | null }),
			AirButtonStyle,
			ButtonIcon,
			ButtonSize,
		};
	},

	data(): { settingsMenuId: string }
	{
		return {
			settingsMenuId: `crm-ai-report-drawer-settings-menu-${Text.getRandom()}`,
		};
	},

	watch: {
		launchState: {
			deep: true,
			handler(): void
			{
				this.updateLaunchControl();
			},
		},
	},

	methods: {
		updateLaunchControl(): void
		{
			this.launchBinding.control?.dispose();
			this.launchBinding.control = new LaunchControl();
			const item = MenuManager.getMenuById(this.settingsMenuId)
				?.getMenuItem(SETTING_BUTTON_ID.CHOOSE_NEW_SCRIPT);
			if (item)
			{
				if (this.launchState.disabled || (LaunchAvailability.isEnabled() && this.launchState.availability?.allowed !== true))
				{
					item.disable();
				}
				else
				{
					item.enable();
				}
				const availability = this.launchState.disabled && this.launchState.availability?.allowed
					? null
					: this.launchState.availability
				;
				this.launchBinding.control.apply(item.getContainer(), availability);
			}
		},
		closeSettingsMenu(): void
		{
			MenuManager.getMenuById(this.settingsMenuId)?.close();
		},

		openSettings(): Object
		{
			const existingMenu = MenuManager.getMenuById(this.settingsMenuId);
			if (existingMenu)
			{
				const popupWindow = existingMenu.getPopupWindow();
				if (popupWindow?.isShown())
				{
					existingMenu.close();
				}
				else
				{
					this.$emit('refreshLaunchAvailability');
					existingMenu.show();
					this.updateLaunchControl();
				}

				return {};
			}

			const menu = MenuManager.create({
				id: this.settingsMenuId,
				bindElement: this.$refs.container as HTMLElement,
				className: 'crm-ai-report-drawer-settings-menu ui-icon-set__scope',
				autoHide: true,
				closeByEsc: true,
				angle: false,
				cacheable: true,
				navigationOptions: {
					initialFocusPosition: 'first',
				},
				events: {
					onClose: () => {
						this.launchBinding.control?.dispose();
						this.launchBinding.control = null;
						this.resetShareSliderText();
					},
				},
				items: this.getSettingsMenuItems(),
			});

			this.$emit('refreshLaunchAvailability');
			menu.show();
			this.updateLaunchControl();

			return {};
		},

		getSettingsMenuItems(): MenuItemOptions[]
		{
			const items: MenuItemOptions[] = [];

			this.buttons.forEach((button) => {
				const menuItem = this.getSettingButton(button);
				if (!Type.isNull(menuItem))
				{
					items.push(menuItem);
				}
			});

			return items;
		},

		executeOnClick(jsCode: string): Object
		{
			this.closeSettingsMenu();

			(new Function(jsCode))();

			return {};
		},

		getSettingMenuItemData(id: SettingButtonId): null | { messageCode: string, className: string }
		{
			const baseClassName = 'crm-ai-report-drawer-settings-item';

			switch (id)
			{
				case SETTING_BUTTON_ID.CHOOSE_NEW_SCRIPT:
					return {
						messageCode: 'CRM_AI_REPORT_DRAWER_SETTINGS_ITEM_RESELECT_SCRIPT',
						className: `${baseClassName} ${baseClassName}--choose-new-script`,
					};

				case SETTING_BUTTON_ID.ANALYTICS:
					return {
						messageCode: 'CRM_AI_REPORT_DRAWER_SETTINGS_ITEM_ANALYTICS',
						className: `${baseClassName} ${baseClassName}--analytics`,
					};

				case SETTING_BUTTON_ID.SHARE_SLIDER:
					return {
						messageCode: 'CRM_AI_REPORT_DRAWER_SETTINGS_ITEM_SHARE_SLIDER',
						className: `${baseClassName} ${baseClassName}--share-slider`,
					};

				case SETTING_BUTTON_ID.HOW_IT_WORKS:
					return {
						messageCode: 'CRM_AI_REPORT_DRAWER_SETTINGS_ITEM_HOW_IT_WORKS',
						className: `${baseClassName} ${baseClassName}--how-it-works`,
					};

				default:
					return null;
			}
		},

		createSettingMenuItem(button: SettingButton, onclick: SettingsMenuOnclick): null | MenuItemOptions
		{
			const settingMenuItemData = this.getSettingMenuItemData(button.id);
			if (!settingMenuItemData)
			{
				return null;
			}

			const text = Loc.getMessage(settingMenuItemData.messageCode) ?? '';
			if (!Type.isStringFilled(text))
			{
				return null;
			}

			return {
				text,
				onclick,
				id: button.id,
				delimiter: false,
				className: settingMenuItemData.className,
				attrs: button.id === SETTING_BUTTON_ID.SHARE_SLIDER
					? { 'data-testid': 'crm-ai-report-drawer-share-link' }
					: {},
			};
		},

		resetShareSliderText(): void
		{
			MenuManager.getMenuById(this.settingsMenuId)
				?.getMenuItem(SETTING_BUTTON_ID.SHARE_SLIDER)
				?.setText(Loc.getMessage('CRM_AI_REPORT_DRAWER_SETTINGS_ITEM_SHARE_SLIDER') ?? '');
		},

		markShareSliderAsCopied(menuItem?: { setText: (text: string) => void }): void
		{
			const copiedText = Loc.getMessage('CRM_AI_REPORT_DRAWER_SETTINGS_ITEM_SHARE_SLIDER_COPIED');
			if (!Type.isStringFilled(copiedText))
			{
				return;
			}

			menuItem?.setText(copiedText);
		},

		async handleShareSliderClick(
			event?: MouseEvent,
			menuItem?: { setText: (text: string) => void },
		): Promise<Object>
		{
			if (!Type.isStringFilled(this.shareLink))
			{
				return {};
			}

			const isCopied = await copyToClipboard(this.shareLink);
			if (isCopied)
			{
				this.markShareSliderAsCopied(menuItem);
			}

			return {};
		},

		getSettingButton(button: SettingButton): null | MenuItemOptions
		{
			if (button.id === SETTING_BUTTON_ID.DELIMITER)
			{
				return {
					delimiter: true,
					attrs: {},
				};
			}

			if (button.id === SETTING_BUTTON_ID.CHOOSE_NEW_SCRIPT)
			{
				return this.createSettingMenuItem(button, () => {
					if (this.launchState.disabled || (LaunchAvailability.isEnabled() && this.launchState.availability?.allowed !== true))
					{
						return {};
					}

					this.closeSettingsMenu();
					this.$emit('chooseNewScript', this.$refs.container as HTMLElement);

					return {};
				});
			}

			if (button.id === SETTING_BUTTON_ID.SHARE_SLIDER)
			{
				return this.createSettingMenuItem(
					button,
					(event?: MouseEvent, menuItem?: { setText: (text: string) => void }) => {
						void this.handleShareSliderClick(event, menuItem);

						return {};
					},
				);
			}

			if (!Type.isStringFilled(button.onclick))
			{
				return null;
			}

			return this.createSettingMenuItem(button, () => this.executeOnClick(button.onclick as string));
		},
	},

	beforeUnmount(): void
	{
		this.launchBinding.control?.dispose();
		this.launchBinding.control = null;
		MenuManager.destroy(this.settingsMenuId);
	},

	template: `
		<div ref="container" class="crm-ai-report-drawer__settings" data-testid="crm-ai-report-drawer-settings-button">
			<Button
				:style="AirButtonStyle.OUTLINE_NO_ACCENT"
				:size="ButtonSize.SMALL"
				:collapsedIcon="ButtonIcon.DOTS"
				@click="openSettings"
			/>
		</div>
	`,
});

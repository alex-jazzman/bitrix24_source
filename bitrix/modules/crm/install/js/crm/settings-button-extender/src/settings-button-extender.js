import { TodoNotificationSkipMenu } from 'crm.activity.todo-notification-skip-menu';
import { TodoPingSettingsMenu } from 'crm.activity.todo-ping-settings-menu';
import { NameService } from 'crm.ai.name-service';
import { type DuplicateSearch } from 'crm.duplicate-search';
import { type DuplicateSearchOnboarding } from 'crm.duplicate-search-onboarding';
import { Restriction } from 'crm.kanban.restriction';
import { SettingsController, Type as SortType } from 'crm.kanban.sort';
import { ToolbarComponent } from 'crm.toolbar-component';
import { Loc, Reflection, Runtime, Text, Type } from 'main.core';
import { Menu, type MenuItem, type MenuItemOptions } from 'main.popup';
import { CHECKED_CLASS, NOT_CHECKED_CLASS } from './constants';
import { isDuplicateSearchMenuItemAvailable } from './duplicate-search-availability';

import { SortController as GridSortController } from './grid/sort-controller.js';

import { requireArrayOfString, requireClass, requireClassOrNull, requireStringOrNull } from './params-handling';

const EntityType = Reflection.getClass('BX.CrmEntityType');

export type SettingsButtonExtenderParams = {
	entityTypeId: number,
	categoryId: ?number,
	isAutomationSliderAvailable: ?boolean,
	pingSettings: Object,
	rootMenu: Menu,
	todoCreateNotificationSkipPeriod: ?string,
	targetItemId: ?string,
	expandsBehindThan: Array<string>;
	controller: ?SettingsController,
	restriction: ?Restriction,
	grid: ?BX.Main.grid,
	gridId: ?string,
	onboardingTarget?: ?HTMLElement,
	smartActivityNotificationSupported: ?boolean,
	duplicateSearchAvailable: ?boolean,
};

/**
 * @memberOf BX.Crm
 */
export class SettingsButtonExtender
{
	static #instances: Map<string, SettingsButtonExtender> = new Map();

	static destroyInstance(gridId: string): void
	{
		this.#instances.get(gridId)?.destroy();
	}

	#entityTypeId: number;
	#categoryId: ?number;
	#pingSettings: Object;
	#rootMenu: Menu;
	#targetItemId: ?string;
	#expandsBehindThan: Array<string>;
	#kanbanController: ?SettingsController;
	#restriction: ?Restriction;
	#gridController: ?GridSortController = null;
	#gridId: ?string;
	#onboardingTarget: ?HTMLElement = null;
	#duplicateSearchOnboarding: ?DuplicateSearchOnboarding = null;
	#createdMenuItemIds: Array<string> = [];
	#onRootMenuShow = (): void => {
		if (this.#gridId)
		{
			this.#duplicateSearchOnboarding?.onMenuOpen(this.#gridId);
		}

		const items = this.#getItems();
		if (items.length <= 0)
		{
			return;
		}

		while (this.#createdMenuItemIds.length > 0)
		{
			this.#rootMenu.removeMenuItem(this.#createdMenuItemIds.pop());
		}

		let targetItemId = this.#resolveEarlyTargetId();
		for (const item of items.reverse()) // new item is *prepended* on top of target item, therefore reverse
		{
			const newItem = this.#rootMenu.addMenuItem(item, targetItemId);

			if (newItem)
			{
				targetItemId = newItem.getId();
				this.#createdMenuItemIds.push(newItem.getId());
			}
		}
	};

	#todoSkipMenu: TodoNotificationSkipMenu;
	#todoPingSettingsMenu: TodoPingSettingsMenu;

	#isSetSortRequestRunning: boolean = false;
	#smartActivityNotificationSupported: boolean = false;
	#isDestroyed: boolean = false;

	#isAutomationSliderAvailable: boolean = false;

	#duplicateSearchAvailable: boolean = false;
	#duplicateSearchTool: ?DuplicateSearch = null;

	constructor(params: SettingsButtonExtenderParams)
	{
		this.#initializeProperties(params);
		if (this.#gridId)
		{
			SettingsButtonExtender.destroyInstance(this.#gridId);
			SettingsButtonExtender.#instances.set(this.#gridId, this);
		}
		this.#initializeMenus(params);
		this.#bindEvents();
		this.#registerOnboardingAha();
	}

	destroy(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}
		this.#isDestroyed = true;

		this.#rootMenu.unsubscribe('onShow', this.#onRootMenuShow);
		while (this.#createdMenuItemIds.length > 0)
		{
			this.#rootMenu.removeMenuItem(this.#createdMenuItemIds.pop());
		}
		if (this.#duplicateSearchOnboarding && this.#gridId)
		{
			this.#duplicateSearchOnboarding.disposeGrid(this.#gridId);
		}
		if (this.#gridId && SettingsButtonExtender.#instances.get(this.#gridId) === this)
		{
			SettingsButtonExtender.#instances.delete(this.#gridId);
		}
	}

	#initializeProperties(params: SettingsButtonExtenderParams): void
	{
		this.#entityTypeId = Text.toInteger(params.entityTypeId);
		this.#categoryId = Type.isInteger(params.categoryId) ? params.categoryId : null;
		this.#pingSettings = Type.isPlainObject(params.pingSettings) ? params.pingSettings : {};
		this.#expandsBehindThan = requireArrayOfString(params.expandsBehindThan ?? [], 'params.expandsBehindThan');
		this.#smartActivityNotificationSupported = Text.toBoolean(params.smartActivityNotificationSupported);

		if (EntityType && !EntityType.isDefined(this.#entityTypeId))
		{
			throw new Error(`Provided entityTypeId is invalid: ${this.#entityTypeId}`);
		}

		this.#rootMenu = requireClass(params.rootMenu, Menu, 'params.rootMenu');
		this.#targetItemId = requireStringOrNull(params.targetItemId, 'params.targetItemId');

		this.#kanbanController = requireClassOrNull(params.controller, SettingsController, 'params.controller');
		this.#restriction = requireClassOrNull(params.restriction, Restriction, 'params.restriction');

		if (Reflection.getClass('BX.Main.grid') && params.grid)
		{
			this.#gridController = new GridSortController(this.#entityTypeId, params.grid);
		}

		this.#gridId = requireStringOrNull(params.gridId, 'params.gridId');
		if (Type.isElementNode(params.onboardingTarget))
		{
			this.#onboardingTarget = params.onboardingTarget;
		}

		this.#isAutomationSliderAvailable = params.isAutomationSliderAvailable === true;
		this.#duplicateSearchAvailable = params.duplicateSearchAvailable === true;
	}

	#initializeMenus(params: SettingsButtonExtenderParams): void
	{
		this.#todoSkipMenu = new TodoNotificationSkipMenu({
			entityTypeId: this.#entityTypeId,
			selectedValue: requireStringOrNull(params.todoCreateNotificationSkipPeriod, 'params.todoCreateNotificationSkipPeriod'),
		});

		if (Object.keys(this.#pingSettings).length > 0)
		{
			this.#todoPingSettingsMenu = new TodoPingSettingsMenu({
				entityTypeId: this.#entityTypeId,
				settings: this.#pingSettings,
			});
		}
	}

	#bindEvents(): void
	{
		this.#rootMenu.subscribe('onShow', this.#onRootMenuShow);
	}

	#registerOnboardingAha(): void
	{
		if (
			!this.#onboardingTarget
			|| !Type.isStringFilled(this.#gridId)
			|| !isDuplicateSearchMenuItemAvailable(this.#entityTypeId, this.#duplicateSearchAvailable)
		)
		{
			return;
		}

		const onboardingClass = Reflection.getClass('BX.Crm.DuplicateSearchOnboarding');
		if (!onboardingClass?.getInstance)
		{
			return;
		}

		this.#duplicateSearchOnboarding = onboardingClass.getInstance();
		this.#duplicateSearchOnboarding.registerAha({
			gridId: this.#gridId,
			target: this.#onboardingTarget,
			isAvailable: () => isDuplicateSearchMenuItemAvailable(
				this.#entityTypeId,
				this.#duplicateSearchAvailable,
			),
			isMenuOpen: () => this.#rootMenu.isShown(),
			openSearch: this.#openDuplicateControl.bind(this),
		});
	}

	#getItems(): MenuItemOptions[]
	{
		const items = [];

		const pushCrmSettings = this.#getPushCrmSettings();
		if (pushCrmSettings)
		{
			items.push(pushCrmSettings);
		}

		const coPilotSettings = this.#getCoPilotSettings();
		if (coPilotSettings)
		{
			items.push(coPilotSettings);
		}

		const duplicateControlSettings = this.#getDuplicateControlSettings();
		if (duplicateControlSettings)
		{
			items.push(duplicateControlSettings);
		}

		return items;
	}

	#resolveEarlyTargetId(): string | null
	{
		const items = this.#rootMenu.getMenuItems();
		const earlyItem = items.find((item: MenuItem) => this.#expandsBehindThan.includes(item.getId()));

		return earlyItem?.getId() ?? this.#targetItemId;
	}

	#getPushCrmSettings(): ?MenuItemOptions
	{
		const pushCrmItems = [];

		if (this.#shouldShowLastActivitySortToggle())
		{
			pushCrmItems.push(this.#getLastActivitySortToggle());
		}

		if (this.#shouldShowTodoSkipMenu())
		{
			pushCrmItems.push(...this.#todoSkipMenu.getItems());
		}

		if (this.#shouldShowTodoPingSettingsMenu())
		{
			pushCrmItems.push(...this.#todoPingSettingsMenu.getItems());
		}

		if (pushCrmItems.length <= 0)
		{
			return null;
		}

		return {
			text: Loc.getMessage('CRM_SETTINGS_BUTTON_EXTENDER_PUSH_CRM'),
			// crm.toolbar-component does not auto-close the settings menu inside this branch:
			// pings are toggled several in a row, other items close the menu themselves;
			// without a toolbar that knows the mark the branch just keeps the old behaviour
			dataset: ToolbarComponent?.SETTINGS_MENU_KEEP_OPEN_DATASET,
			items: pushCrmItems,
		};
	}

	#shouldShowLastActivitySortToggle(): boolean
	{
		const shouldShowInKanban = (
			this.#kanbanController?.getCurrentSettings().isTypeSupported(SortType.BY_LAST_ACTIVITY_TIME)
			&& this.#restriction?.isSortTypeChangeAvailable()
		);

		return !!(shouldShowInKanban || this.#gridController?.isLastActivitySortSupported());
	}

	#getLastActivitySortToggle(): MenuItemOptions
	{
		return {
			text: Loc.getMessage('CRM_SETTINGS_BUTTON_EXTENDER_PUSH_CRM_TOGGLE_SORT'),
			disabled: this.#isSetSortRequestRunning,
			className: this.#isLastActivitySortEnabled() ? CHECKED_CLASS : NOT_CHECKED_CLASS,
			onclick: this.#handleLastActivitySortToggleClick.bind(this),
		};
	}

	#isLastActivitySortEnabled(): boolean
	{
		if (this.#kanbanController)
		{
			return this.#kanbanController.getCurrentSettings().getCurrentType() === SortType.BY_LAST_ACTIVITY_TIME;
		}

		if (this.#gridController)
		{
			return this.#gridController.isLastActivitySortEnabled();
		}

		return false;
	}

	#handleLastActivitySortToggleClick(event: PointerEvent, item: MenuItem): void
	{
		item.getMenuWindow()?.getRootMenuWindow()?.close();
		item.disable();

		if (this.#kanbanController)
		{
			if (this.#isSetSortRequestRunning)
			{
				return;
			}

			this.#isSetSortRequestRunning = true;

			const settings = this.#kanbanController.getCurrentSettings();

			const newSortType = settings.getCurrentType() === SortType.BY_LAST_ACTIVITY_TIME
				? settings.getSupportedTypes().find((sortType) => sortType !== SortType.BY_LAST_ACTIVITY_TIME)
				: SortType.BY_LAST_ACTIVITY_TIME
			;

			this.#kanbanController.setCurrentSortType(newSortType)
				.then(() => {})
				.catch(() => {})
				.finally(() => {
					this.#isSetSortRequestRunning = false;
					item.enable();
				})
			;
		}
		else if (this.#gridController)
		{
			this.#gridController.toggleLastActivitySort();
			item.enable();
		}
		else
		{
			throw new Error('Can not handle last activity toggle click');
		}
	}

	#shouldShowTodoSkipMenu(): boolean
	{
		return this.#smartActivityNotificationSupported;
	}

	#shouldShowTodoPingSettingsMenu(): boolean
	{
		return this.#todoPingSettingsMenu && this.#shouldShowLastActivitySortToggle();
	}

	#getCoPilotSettings(): ?MenuItemOptions
	{
		if (!this.#isAutomationSliderAvailable)
		{
			return null;
		}

		return {
			text: Loc.getMessage('CRM_SETTINGS_BUTTON_EXTENDER_COPILOT_IN_CRM', NameService.copilotNameReplacement()),
			onclick: this.#openAutomationSlider.bind(this),
		};
	}

	async #openAutomationSlider(): Promise<void>
	{
		this.#rootMenu.close();

		try
		{
			const { SettingsSliderApp } = await Runtime.loadExtension('crm.ai.settings-slider');

			const slider = new SettingsSliderApp(this.#entityTypeId, this.#categoryId);
			slider.open();
		}
		catch (error)
		{
			console.error(error);
		}
	}

	#getDuplicateControlSettings(): ?MenuItemOptions
	{
		if (!isDuplicateSearchMenuItemAvailable(
			this.#entityTypeId,
			this.#duplicateSearchAvailable,
		) || !Type.isStringFilled(this.#gridId))
		{
			return null;
		}

		return {
			id: 'crm-duplicate-search',
			html: `<span title="${Text.encode(Loc.getMessage('CRM_SETTINGS_BUTTON_EXTENDER_DUPLICATE_CONTROL_HINT'))}">${Text.encode(Loc.getMessage('CRM_SETTINGS_BUTTON_EXTENDER_DUPLICATE_CONTROL'))}</span>`,
			onclick: this.#openDuplicateControl.bind(this),
		};
	}

	async #openDuplicateControl(): Promise<void>
	{
		this.#rootMenu.close();

		try
		{
			const { DuplicateSearch: DuplicateSearchTool } = await Runtime.loadExtension('crm.duplicate-search');

			this.#duplicateSearchTool = DuplicateSearchTool.getOrCreate({
				entityTypeId: this.#entityTypeId,
				gridId: this.#gridId,
				progressContainer: null,
			});

			await this.#duplicateSearchTool.openRuleEditor({ entityIds: null });
		}
		catch (error)
		{
			console.error(error);
		}
	}
}

import { Dom, Loc, Type } from 'main.core';
import { Menu } from 'main.popup';
import { UI } from 'ui.notification';

import {
	cloneSectionSettings,
	createDefaultSectionSettings,
	sectionSettingsApi,
} from './section-settings-api.ts';

const MenuId = 'tasks-replication-popup-menu';
const AcceptClass = 'menu-popup-item-accept';
const NoneClass = 'menu-popup-item-none';

const GroupOptions = [
	{ value: 'none', getText: () => Loc.getMessage('TASKS_REPLICATION_SETTINGS_GROUP_NONE') },
	{ value: 'project', getText: () => Loc.getMessage('TASKS_REPLICATION_SETTINGS_GROUP_PROJECT') },
];

const SortOptions = [
	{ value: 'my', getText: () => Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_MY') },
	{ value: 'activity', getText: () => Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_ACTIVITY') },
	{ value: 'name', getText: () => Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_NAME') },
	{ value: 'deadline', getText: () => Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_DEADLINE') },
	{ value: 'regularity', getText: () => Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_REGULARITY') },
	{ value: 'originator', getText: () => Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_ORIGINATOR') },
	{ value: 'assignee', getText: () => Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_ASSIGNEE') },
	{ value: 'priority', getText: () => Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_PRIORITY') },
	{ value: 'created', getText: () => Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_CREATED') },
	{ value: 'changed', getText: () => Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_CHANGED') },
];

const SortDirectionOptions = [
	{ value: 'asc', getText: () => Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_DIR_ASC') },
	{ value: 'desc', getText: () => Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_DIR_DESC') },
];

export class SectionSettingsMenu
{
	#buttonId;
	#getSettings;
	#saveSettings;
	#onSave;
	#button = null;
	#menu = null;
	#settings = createDefaultSectionSettings();
	#groupItemValues = [];
	#sortItemOptions = [];
	#sortDirectionItemOptions = [];
	#isSaving = false;
	#isDestroyed = false;

	constructor({ buttonId, getSettings, saveSettings, onSave })
	{
		this.#buttonId = buttonId;
		this.#getSettings = getSettings;
		this.#saveSettings = saveSettings ?? ((settings) => sectionSettingsApi.saveSettings(settings));
		this.#onSave = onSave;
	}

	open()
	{
		if (this.#isDestroyed)
		{
			return;
		}

		if (this.#menu)
		{
			// the menu is built once and reused, so the confirmed settings are re-read here:
			// they could have changed outside it, by a click on a sortable column header
			this.#settings = cloneSectionSettings(this.#getSettings() ?? createDefaultSectionSettings());
			this.#refreshSelection();
			this.#menu.show();

			return;
		}

		this.#button = document.getElementById(this.#buttonId);
		if (!this.#button)
		{
			return;
		}

		this.#settings = cloneSectionSettings(this.#getSettings() ?? createDefaultSectionSettings());
		const buttonRect = this.#button.getBoundingClientRect();

		this.#menu = new Menu({
			id: MenuId,
			bindElement: this.#button,
			// the menu popup is a named surface for a screen reader: the name comes from the
			// button that opens it, so no separate phrase duplicates it
			ariaLabelledBy: this.#buttonId,
			items: this.#getMenuItems(),
			closeByEsc: true,
			angle: true,
			offsetLeft: buttonRect.width / 2,
		});
		this.#menu.subscribe('onShow', this.#handleShow);
		this.#menu.subscribe('onClose', this.#handleClose);
		this.#initializeCheckableItems();
		this.#menu.show();
	}

	destroy()
	{
		this.#isDestroyed = true;
		this.#button?.setAttribute('aria-expanded', 'false');
		this.#menu?.destroy();
		this.#menu = null;
		this.#button = null;
		this.#groupItemValues = [];
		this.#sortItemOptions = [];
		this.#sortDirectionItemOptions = [];
	}

	#handleShow = () => {
		this.#button?.setAttribute('aria-expanded', 'true');
		const popup = this.#menu?.getPopupWindow()?.getPopupContainer();
		if (popup)
		{
			popup.dataset.testid = 'tasks-replication-settings-menu';
		}
	};

	#handleClose = () => {
		this.#button?.setAttribute('aria-expanded', 'false');
	};

	/**
	 * The menu shows only options the server marked as available: an option that cannot be
	 * applied is not rendered at all instead of being shown as a disabled item.
	 */
	#getMenuItems()
	{
		const availableGroups = GroupOptions.filter(
			({ value }) => this.#settings.capabilities?.groupBy?.[value] === true,
		);
		this.#groupItemValues = availableGroups.map(({ value }) => value);

		const groupItems = availableGroups.map(({ value, getText }) => ({
			id: this.#getGroupItemId(value),
			text: getText(),
			className: this.#settings.groupBy === value ? AcceptClass : NoneClass,
			dataset: {
				testid: `tasks-replication-settings-group-${value}`,
			},
			onclick: () => {
				void this.#select('groupBy', value);
			},
		}));

		this.#sortItemOptions = SortOptions
			.filter(({ value }) => this.#settings.capabilities?.sortBy?.[value] === true)
			.map(({ value, getText }) => this.#createSortSubMenuOption(
				'sortBy',
				value,
				getText(),
				this.#getSortItemId(value),
				`tasks-replication-settings-sort-${value}`,
			))
		;

		// the direction is a separate group of the same submenu, as in the task list settings
		this.#sortDirectionItemOptions = SortDirectionOptions
			.filter(({ value }) => this.#settings.capabilities?.sortDirection?.[value] === true)
			.map(({ value, getText }) => this.#createSortSubMenuOption(
				'sortDirection',
				value,
				getText(),
				this.#getSortDirectionItemId(value),
				`tasks-replication-settings-sort-dir-${value}`,
			))
		;

		const sortSubMenuItems = [this.#sortItemOptions, this.#sortDirectionItemOptions]
			.filter((group) => group.length > 0)
			.flatMap((group, index) => (index === 0 ? group : [{ delimiter: true }, ...group]))
		;

		const sortItems = sortSubMenuItems.length > 0
			? [{
				id: 'tasks-replication-settings-sort',
				text: Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_TITLE'),
				className: NoneClass,
				dataset: {
					testid: 'tasks-replication-settings-sort-menu',
				},
				items: sortSubMenuItems,
			}]
			: []
		;

		return [groupItems, sortItems, this.#getActionItems()]
			.filter((group) => group.length > 0)
			.flatMap((group, index) => (index === 0 ? group : [{ delimiter: true }, ...group]))
		;
	}

	#createSortSubMenuOption(field, value, text, id, testId)
	{
		return {
			id,
			field,
			value,
			text,
			className: this.#settings[field] === value ? AcceptClass : NoneClass,
			dataset: {
				testid: testId,
			},
			onclick: () => {
				void this.#select(field, value);
			},
		};
	}

	#getActionItems()
	{
		const capabilities = this.#settings.capabilities;
		const importUrl = this.#settings.importUrl;
		const items = [];

		if (capabilities?.canImport === true && Type.isStringFilled(importUrl))
		{
			items.push({
				id: 'tasks-replication-settings-import',
				text: Loc.getMessage('TASKS_REPLICATION_SETTINGS_IMPORT'),
				className: NoneClass,
				href: importUrl,
				dataset: {
					testid: 'tasks-replication-settings-import',
				},
			});
		}

		if (capabilities?.canExport === true)
		{
			items.push({
				id: 'tasks-replication-settings-export',
				text: Loc.getMessage('TASKS_REPLICATION_SETTINGS_EXPORT'),
				className: NoneClass,
				dataset: {
					testid: 'tasks-replication-settings-export',
				},
			});
		}

		if (capabilities?.canSync === true)
		{
			items.push({
				id: 'tasks-replication-settings-sync',
				text: Loc.getMessage('TASKS_REPLICATION_SETTINGS_SYNC'),
				className: NoneClass,
				dataset: {
					testid: 'tasks-replication-settings-sync',
				},
			});
		}

		return items;
	}

	async #select(field, value)
	{
		const available = this.#settings.capabilities?.[field]?.[value] === true;
		if (this.#isSaving || !available || this.#settings[field] === value)
		{
			return;
		}

		const settings = {
			groupBy: this.#settings.groupBy,
			sortBy: this.#settings.sortBy,
			sortDirection: this.#settings.sortDirection,
			calendarSync: this.#settings.calendarSync,
			[field]: value,
		};

		this.#isSaving = true;
		this.#setSelectionItemsDisabled(true);
		this.#setPopupBusy(true);

		try
		{
			const normalizedSettings = await this.#saveSettings(settings, { [field]: value });
			await this.#onSave(normalizedSettings);
			this.#settings = cloneSectionSettings(normalizedSettings);
			this.#refreshSelection();
		}
		catch
		{
			UI.Notification.Center.notify({
				content: Loc.getMessage('TASKS_REPLICATION_SETTINGS_SAVE_ERROR'),
			});
		}
		finally
		{
			this.#isSaving = false;
			this.#setSelectionItemsDisabled(false);
			this.#setPopupBusy(false);
		}
	}

	#setSelectionItemsDisabled(disabled)
	{
		for (const value of this.#groupItemValues)
		{
			const item = this.#menu?.getMenuItem(this.#getGroupItemId(value));
			if (disabled)
			{
				item?.disable();
			}
			else
			{
				item?.enable();
			}
		}

		const sortMenu = this.#getSortSubMenu();
		for (const option of this.#getSortSubMenuOptions())
		{
			// the submenu is built lazily from these configs, so the flag is kept in both places
			option.disabled = disabled;

			const item = sortMenu?.getMenuItem(option.id);
			if (disabled)
			{
				item?.disable();
			}
			else
			{
				item?.enable();
			}
		}
	}

	#refreshSelection()
	{
		this.#syncGroupItemsSelection();

		const sortMenu = this.#getSortSubMenu();
		for (const option of this.#getSortSubMenuOptions())
		{
			const selected = this.#settings[option.field] === option.value;
			option.className = selected ? AcceptClass : NoneClass;
			this.#setItemSelected(sortMenu?.getMenuItem(option.id), selected);
		}
	}

	#initializeCheckableItems()
	{
		this.#syncGroupItemsSelection();

		this.#menu
			?.getMenuItem('tasks-replication-settings-sort')
			?.subscribe('SubMenu:onShow', this.#syncSortItemsAccessibility);
	}

	#syncGroupItemsSelection()
	{
		for (const value of this.#groupItemValues)
		{
			this.#setItemSelected(
				this.#menu?.getMenuItem(this.#getGroupItemId(value)),
				this.#settings.groupBy === value,
			);
		}
	}

	#syncSortItemsAccessibility = () => {
		const sortMenu = this.#getSortSubMenu();

		for (const option of this.#getSortSubMenuOptions())
		{
			this.#setItemSelected(
				sortMenu?.getMenuItem(option.id),
				this.#settings[option.field] === option.value,
			);
		}
	};

	#getSortSubMenuOptions()
	{
		return [...this.#sortItemOptions, ...this.#sortDirectionItemOptions];
	}

	#getSortSubMenu()
	{
		return this.#menu
			?.getMenuItem('tasks-replication-settings-sort')
			?.getSubMenu();
	}

	#setItemSelected(item, selected)
	{
		if (!item)
		{
			return;
		}

		const container = item.getContainer();
		Dom.removeClass(container, `${AcceptClass} ${NoneClass}`);
		Dom.addClass(container, selected ? AcceptClass : NoneClass);
		Dom.attr(container, {
			role: 'menuitemradio',
			'aria-checked': selected ? 'true' : 'false',
		});
	}

	#setPopupBusy(isBusy)
	{
		const popup = this.#menu?.getPopupWindow()?.getPopupContainer();
		if (popup)
		{
			Dom.attr(popup, 'aria-busy', isBusy ? 'true' : null);
		}
	}

	#getGroupItemId(value)
	{
		return `tasks-replication-settings-group-${value}`;
	}

	#getSortItemId(value)
	{
		return `tasks-replication-settings-sort-${value}`;
	}

	#getSortDirectionItemId(value)
	{
		return `tasks-replication-settings-sort-dir-${value}`;
	}
}

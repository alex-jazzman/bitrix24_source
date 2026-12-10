import { Popup } from 'main.popup';
import { ajax, Cache, Dom, Event, Loc, Tag, Type } from 'main.core';
import { withMenuDefaults } from 'catalog.store-a11y';
import type {BaseEvent} from 'main.core.events';
import type {Editor} from './product.list.editor';

export default class SettingsPopup
{
	#target: HTMLElement;
	#settings: [];
	#editor: Editor;
	#cache = new Cache.MemoryCache();

	constructor(target: HTMLElement, settings = [], editor: Editor)
	{
		this.#target = target;
		this.#settings = settings;
		this.#editor = editor;
	}

	show()
	{
		this.getPopup().show();
		this.#focusItem(0);
	}

	isShown(): boolean
	{
		return this.#cache.has('settings-popup') && this.getPopup().isShown();
	}

	getPopup()
	{
		return this.#cache.remember('settings-popup', () => {
			const popup = new Popup(
				this.#editor.getId() + '_' + Math.random() * 100,
				this.#target,
				withMenuDefaults(
					{
						autoHide: true,
						draggable: false,
						offsetLeft: 0,
						offsetTop: 0,
						angle: { position: 'top', offset: 43 },
						noAllPaddings: true,
						bindOptions: { forceBindPosition: true },
						closeByEsc: true,
						focusTrap: false,
						content: this.#prepareSettingsContent(),
						events: {
							onShow: () => this.#setExpanded(true),
							onClose: () => this.#onClose(),
						},
					},
					Loc.getMessage('CATALOG_DOCUMENT_PRODUCT_LIST_SETTINGS_ARIA'),
				),
			);
			Event.bind(popup.getPopupContainer(), 'keydown', this.#onMenuKeyDown.bind(this));

			return popup;
		});
	}

	#getBindElement(): ?HTMLElement
	{
		const bindElement = this.#cache.has('settings-popup') ? this.getPopup().bindElement : this.#target;

		return Type.isElementNode(bindElement) ? bindElement : null;
	}

	#setExpanded(expanded: boolean): void
	{
		const button = this.#getBindElement();
		if (button)
		{
			Dom.attr(button, 'aria-expanded', expanded ? 'true' : 'false');
		}
	}

	#onClose(): void
	{
		this.#setExpanded(false);
		const button = this.#getBindElement();
		const active = document.activeElement;
		const focusLost = !active || active === document.body
			|| this.getPopup().getPopupContainer().contains(active)
		;
		if (button && focusLost)
		{
			button.focus();
		}
	}

	#getItems(): HTMLElement[]
	{
		return [...this.getPopup().getContentContainer().querySelectorAll('[role="menuitemcheckbox"]')];
	}

	#focusItem(index: number): void
	{
		const items = this.#getItems();
		if (items.length === 0)
		{
			return;
		}

		const nextIndex = (index + items.length) % items.length;
		items.forEach((item, itemIndex) => {
			Dom.attr(item, 'tabindex', itemIndex === nextIndex ? '0' : '-1');
		});
		items[nextIndex].focus();
	}

	#onMenuKeyDown(event: KeyboardEvent): void
	{
		const items = this.#getItems();
		const index = items.indexOf(document.activeElement);
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp')
		{
			event.preventDefault();
			this.#focusItem(index + (event.key === 'ArrowDown' ? 1 : -1));
		}
		else if (event.key === 'Home' || event.key === 'End')
		{
			event.preventDefault();
			this.#focusItem(event.key === 'Home' ? 0 : items.length - 1);
		}
		else if ((event.key === 'Enter' || event.key === ' ') && index !== -1)
		{
			event.preventDefault();
			items[index].querySelector('input[type="checkbox"]')?.click();
		}
		else if (event.key === 'Tab')
		{
			const button = this.#getBindElement();
			this.getPopup().close();
			button?.focus();
		}
	}

	handleButtonKeyDown(event: KeyboardEvent): void
	{
		if (event.key !== 'ArrowDown')
		{
			return;
		}

		event.preventDefault();
		if (this.isShown())
		{
			this.#focusItem(0);
		}
		else
		{
			this.show();
		}
	}

	#getSetting(id: string)
	{
		return this.#settings.filter(item => {
			return item.id === id;
		})[0];
	}

	#prepareSettingsContent(): HTMLElement
	{
		const content = Tag.render`
			<div class='ui-entity-editor-popup-create-field-list' role="menu"></div>
		`;
		Dom.attr(content, 'aria-label', Loc.getMessage('CATALOG_DOCUMENT_PRODUCT_LIST_SETTINGS_ARIA'));

		this.#settings.forEach(item => {
			content.append(this.#getSettingItem(item));
		});

		return content;
	}

	#getSettingItem(item): HTMLElement
	{
		const input = Tag.render`
			<input type="checkbox" tabindex="-1" aria-hidden="true">
		`;
		input.checked = item.checked;
		input.dataset.settingId = item.id;

		const descriptionNode = (
			Type.isStringFilled(item.desc)
				? Tag.render`<span class="ui-entity-editor-popup-create-field-item-desc">${item.desc}</span>`
				: ''
		);

		const setting = Tag.render`
			<label
				class="ui-ctl-block ui-entity-editor-popup-create-field-item ui-ctl-w100"
				role="menuitemcheckbox"
				tabindex="-1"
				aria-checked="${item.checked ? 'true' : 'false'}"
			>
				<div class="ui-ctl-w10" style="text-align: center">${input}</div>
				<div class="ui-ctl-w75">
					<span class="ui-entity-editor-popup-create-field-item-title">${item.title}</span>
					${descriptionNode}
				</div>
			</label>
		`;

		Event.bind(setting, 'change', (event) => {
			Dom.attr(setting, 'aria-checked', input.checked ? 'true' : 'false');
			this.#setSetting(event);
		});

		return setting;
	}

	#setSetting(event: BaseEvent): void
	{
		const settingItem = this.#getSetting(event.target.dataset.settingId);
		if (!settingItem)
		{
			return;
		}

		const settingEnabled = event.target.checked;
		this.#requestGridSettings(settingItem, settingEnabled);
	}

	#requestGridSettings(setting, enabled)
	{
		const headers = [];
		const cells = this.#editor.getGrid().getRows().getHeadFirstChild().getCells();

		Array.from(cells).forEach((header) => {
			if ('name' in header.dataset)
			{
				headers.push(header.dataset.name);
			}
		});
		ajax.runComponentAction(
			this.#editor.getComponentName(),
			'setGridSetting',
			{
				mode: 'class',
				data: {
					signedParameters: this.#editor.getSignedParameters(),
					settingId: setting.id,
					selected: enabled,
					currentHeaders: headers
				}
			}
		).then(() => {
			setting.checked = enabled;
			if (setting.id === 'ADD_NEW_ROW_TOP')
			{
				const panel = enabled ? 'top' : 'bottom';
				this.#editor.setSettingValue('newRowPosition', panel);
				const activePanel = this.#editor.changeActivePanelButtons(panel);
				const settingButton = activePanel.querySelector('[data-role="product-list-settings-button"]');
				this.getPopup().setBindElement(settingButton);
			}
			else
			{
				this.#editor.reloadGrid();
			}
			this.getPopup().close();

			const message = enabled
				? Loc.getMessage('CATALOG_DOCUMENT_PRODUCT_LIST_SETTING_ENABLED')
				: Loc.getMessage('CATALOG_DOCUMENT_PRODUCT_LIST_SETTING_DISABLED');

			this.#showNotification(message.replace('#NAME#', setting.title), {
				category: 'popup-settings'
			});
		});
	}

	#showNotification(content: string, options)
	{
		options = options || {};

		BX.UI.Notification.Center.notify({
			content: content,
			stack: options.stack || null,
			position: 'top-right',
			width: 'auto',
			category: options.category || null,
			autoHideDelay: options.autoHideDelay || 3000
		});
	}

	updateCheckboxState(): void
	{
		const popupContainer = this.getPopup().getContentContainer();

		this.#settings
			.filter(item => item.action === 'grid' && Type.isArray(item.columns))
			.forEach(item => {
				let allColumnsExist = true;

				item.columns.forEach(columnName => {
					if (!this.#editor.getGrid().getColumnHeaderCellByName(columnName))
					{
						allColumnsExist = false;
					}
				})

				const checkbox = popupContainer.querySelector('input[data-setting-id="' + item.id + '"]');
				if (Type.isDomNode(checkbox))
				{
					checkbox.checked = allColumnsExist;
					const menuItem = checkbox.closest('[role="menuitemcheckbox"]');
					if (menuItem)
					{
						Dom.attr(menuItem, 'aria-checked', allColumnsExist ? 'true' : 'false');
					}
				}
			});
	}
}
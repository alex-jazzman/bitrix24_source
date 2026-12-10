import { Type, Tag, Dom, Event } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { TagSelector, type Item, type ItemNode, type TagItem } from 'ui.entity-selector';

import Footer from './footer';
import { openEntitySlider, type SavedEntity } from './slider-link';

const HIDE_ON_SELECT_DELAY = 1000;
const ProjectEntityId = 'project';

export type EntitySelectorOptions = {
	containerId: string,
	config?: Record<string, any>,
	inputName: string,
	property: Record<string, any>,
	initialValue?: string | Array;
};

export class EntitySelector
{
	static selectors: WeakMap<HTMLElement, EntitySelector> | null = null;

	#containerId: string;
	#config: Record<string, any>;
	#inputName: string;
	#property: Record<string, any>;
	#initialValue: string | Array;

	#container: HTMLElement | null = null;
	#selector: TagSelector | null = null;

	#hiddenInputsContainer: HTMLElement | null = null;
	#hideTimeout: number | null = null;

	constructor(options: EntitySelectorOptions)
	{
		this.#containerId = options.containerId;
		this.#config = options.config || {};
		this.#inputName = options.inputName;
		this.#property = options.property;
		this.#initialValue = options.initialValue || '';
	}

	init(): void
	{
		this.#container = document.getElementById(this.#containerId);
		if (!this.#container)
		{
			return;
		}

		this.#createSelector();
		this.#createHiddenInputsContainer();
		this.#renderHiddenInputs(this.#parseInitialValue(this.#initialValue));
		this.#bindEvents();
	}

	#isMultiple(): boolean
	{
		const multiple = this.#property.Multiple;

		return multiple === true;
	}

	#useObjectResponse(): boolean
	{
		return this.#config.useObjectResponse === true;
	}

	#createSelector(): void
	{
		if (this.#config.dialogOptions.footerOptions)
		{
			this.#config.dialogOptions.footer = Footer;
		}
		this.#config.dialogOptions.id = `entityselector_${this.#inputName}`;
		if (this.#useObjectResponse())
		{
			this.#config.dialogOptions.preselectedItems = this.#getPreselectedItems();
		}

		this.#selector = new TagSelector(this.#config);
		this.#selector.renderTo(this.#container);
	}

	#getPreselectedItems(): Array
	{
		const preselectedItems = [];

		const initialValue = Type.isArray(this.#initialValue)
			? this.#initialValue
			: [this.#initialValue]
		;

		initialValue
			.forEach((initialValueItem) => {
				if (
					Type.isStringFilled(initialValueItem.id)
					&& Type.isStringFilled(initialValueItem.entityId)
				)
				{
					preselectedItems.push([initialValueItem.entityId, initialValueItem.id]);
				}
			});

		return preselectedItems;
	}

	#createHiddenInputsContainer(): void
	{
		this.#hiddenInputsContainer = Tag.render`<div></div>`;
		Dom.hide(this.#hiddenInputsContainer);
		Dom.append(this.#hiddenInputsContainer, this.#container);
	}

	#bindEvents(): void
	{
		if (!this.#selector?.dialog)
		{
			return;
		}

		this.#selector.dialog.subscribe('Item:onSelect', (event: BaseEvent) => {
			this.#handleItemSelect(event);
			if (this.#config.dialogOptions.hideOnSelect === false)
			{
				this.#scheduleHide();
			}
		});

		this.#selector.dialog.subscribe('Item:onDeselect', (event) => {
			this.#updateInputValues();
		});

		this.#selector.dialog.subscribe('onHide', () => {
			this.#clearHideTimeout();
		});
		if (this.#isProjectSelector())
		{
			this.#selector.dialog.subscribe('Tab:onSelect', () => {
				this.#addSelectedProjectItemsToProjectTabs();
			});
		}

		if (this.#config.openLinkInSlider === true)
		{
			this.#bindLinkOpening();
		}
	}

	#bindLinkOpening(): void
	{
		this.#selector.dialog.subscribe('ItemNode:onLinkClick', (event: BaseEvent) => {
			const { node, event: clickEvent }: { node: ItemNode, event: MouseEvent } = event.getData();
			this.#openLinkInSlider(clickEvent, node.getItem());
		});

		Event.bind(this.#container, 'click', this.#handleTagLinkClick);
	}

	#handleTagLinkClick = (event: MouseEvent): void => {
		const anchor = event.target.closest('a.ui-tag-selector-tag-content');
		const tag = anchor && this.#selector?.getTags().find((tagItem: TagItem) => {
			return tagItem.getContentContainer() === anchor;
		});

		if (tag)
		{
			this.#openLinkInSlider(event, tag);
		}
	};

	#openLinkInSlider(event: MouseEvent, entity: Item | TagItem): void
	{
		const link = entity.getLink();
		if (event.defaultPrevented || !Type.isStringFilled(link))
		{
			return;
		}

		event.preventDefault();

		const itemId = { id: entity.getId(), entityId: entity.getEntityId() };
		openEntitySlider(link, ({ title }: SavedEntity) => this.#updateTitle(itemId, title));
	}

	#updateTitle(itemId: { id: string | number, entityId: string }, title: string): void
	{
		if (!Type.isStringFilled(title))
		{
			return;
		}

		this.#selector?.getDialog()?.getItem(itemId)?.setTitle(title);

		const tag = this.#selector?.getTag(itemId);
		tag?.setTitle(title);
		tag?.render();
	}

	#scheduleHide(): void
	{
		this.#clearHideTimeout();

		this.#hideTimeout = setTimeout(() => {
			this.#selector?.getDialog()?.hide();
			this.#hideTimeout = null;
		}, HIDE_ON_SELECT_DELAY);
	}

	#clearHideTimeout(): void
	{
		if (this.#hideTimeout === null)
		{
			return;
		}

		clearTimeout(this.#hideTimeout);
		this.#hideTimeout = null;
	}

	#isProjectSelector(): boolean
	{
		const entities = Type.isArray(this.#config.dialogOptions?.entities)
			? this.#config.dialogOptions.entities
			: []
		;

		return (
			this.#config.entity?.id === ProjectEntityId
			|| entities.some((entity) => entity.id === ProjectEntityId)
			|| this.#getDialogEntityId() === ProjectEntityId
		);
	}

	#handleItemSelect(event: BaseEvent): void
	{
		const item = this.#getEventItem(event);
		if (this.#isProjectSelector() && this.#isProjectItem(item))
		{
			this.#addProjectItemToProjectTabs(item);
		}

		this.#updateInputValues();
	}

	#getEventItem(event: BaseEvent): ?Item
	{
		if (!event || !Type.isFunction(event.getData))
		{
			return null;
		}

		const data = event.getData();

		return Type.isObjectLike(data) && this.#isProjectItem(data.item) ? data.item : null;
	}

	#addSelectedProjectItemsToProjectTabs(): void
	{
		const dialog = this.#selector?.getDialog();
		if (!dialog)
		{
			return;
		}
		dialog
			.getSelectedItems()
			.filter((item: Item) => this.#isProjectItem(item))
			.forEach((item: Item) => this.#addProjectItemToProjectTabs(item))
		;
	}

	#addProjectItemToProjectTabs(item: Item): void
	{
		const tabIds = this.#getProjectTabIds();
		if (tabIds.length === 0)
		{
			return;
		}

		if (Type.isFunction(item.getSort) && Type.isFunction(item.setSort) && item.getSort() === null)
		{
			item.setSort(2);
		}

		this.#addProjectItemToTabs(item, tabIds);
	}

	#isProjectItem(item: ?Item): boolean
	{
		if (!item || !Type.isFunction(item.getEntityId))
		{
			return false;
		}

		return item.getEntityId() === ProjectEntityId;
	}

	#addProjectItemToTabs(item: Item, tabIds: string[]): void
	{
		const dialog = this.#selector?.getDialog();
		if (!dialog)
		{
			return;
		}

		tabIds.forEach((tabId) => {
			if (this.#hasProjectItemNode(item, tabId))
			{
				return;
			}

			const tab = dialog.getTab(tabId);
			if (tab)
			{
				tab.getRootNode().addItem(item);
			}
		});
	}

	#hasProjectItemNode(item: Item, tabId: string): boolean
	{
		return [...item.getNodes()].some((node) => {
			return node.getTab().getId() === tabId;
		});
	}

	#getProjectTabIds(): string[]
	{
		if (!this.#selector)
		{
			return [];
		}

		const dialog = this.#selector.getDialog();
		if (!dialog)
		{
			return [];
		}

		const tabs = [
			dialog.getTab(ProjectEntityId),
			dialog.getTab('projects'),
		];

		const tabIds = [];
		tabs.forEach((tab) => {
			const tabId = tab ? tab.getId() : null;
			if (Type.isStringFilled(tabId) && !tabIds.includes(tabId))
			{
				tabIds.push(tabId);
			}
		});

		return tabIds;
	}

	#getDialogEntityId(): string
	{
		if (!this.#selector?.dialog)
		{
			return '';
		}

		const entity = this.#selector.dialog.getEntities()[0];
		if (!entity)
		{
			return '';
		}

		return entity.id || (Type.isFunction(entity.getId) ? entity.getId() : '');
	}

	#updateInputValues(): void
	{
		if (!this.#selector)
		{
			return;
		}

		const dialog = this.#selector.getDialog();
		if (!dialog)
		{
			return;
		}

		const items = dialog
			.getSelectedItems()
			.map((item: Item) => {
				return {
					id: item.getId(),
					entityId: item.getEntityId(),
				};
			})
		;

		this.#renderHiddenInputs(items);
		this.#notifyValueChange();
	}

	// The hidden inputs holding the value are written by hand, so no native event reaches the host form.
	// Sent on a change of the value by the user only: on the initial render it would read as an edit.
	#notifyValueChange(): void
	{
		const input = this.#hiddenInputsContainer?.firstElementChild;
		if (input)
		{
			input.dispatchEvent(new window.Event('change', { bubbles: true }));
		}
	}

	#renderHiddenInputs(items: { id: string | number, entityId: string }[]): void
	{
		if (!this.#hiddenInputsContainer)
		{
			return;
		}

		Dom.clean(this.#hiddenInputsContainer);
		let index = 0;

		if (items.length === 0)
		{
			this.#appendInput(null, index);

			return;
		}

		items.forEach((item) => this.#appendInput(item, index++));
	}

	#appendInput(item: ?{ id: string | number, entityId: string }, index: number): void
	{
		if (!this.#hiddenInputsContainer)
		{
			return;
		}

		if (this.#useObjectResponse())
		{
			if (item === null)
			{
				const nullInput = Tag.render`<input type="hidden" name="${this.#inputName}[]" value="">`;
				Dom.append(nullInput, this.#hiddenInputsContainer);

				return;
			}

			const idInput = Tag.render`<input type="hidden">`;
			idInput.name = this.#isMultiple() ? `${this.#inputName}[${index}][id]` : `${this.#inputName}[id]`;
			idInput.value = item.id;

			Dom.append(idInput, this.#hiddenInputsContainer);

			const entityIdInput = Tag.render`<input type="hidden">`;
			entityIdInput.name = this.#isMultiple() ? `${this.#inputName}[${index}][entityId]` : `${this.#inputName}[entityId]`;
			entityIdInput.value = item.entityId;

			Dom.append(entityIdInput, this.#hiddenInputsContainer);

			return;
		}

		const input = Tag.render`<input type="hidden" />`;
		input.name = this.#isMultiple() ? `${this.#inputName}[]` : this.#inputName;
		input.value = item?.id ?? '';

		Dom.append(input, this.#hiddenInputsContainer);
	}

	#parseInitialValue(value): Array
	{
		if (!value)
		{
			return [];
		}

		if (this.#useObjectResponse())
		{
			const values = Type.isArray(value) ? value : [value];

			return values
				.map((valueItem) => {
					if (Type.isStringFilled(valueItem.id) && Type.isStringFilled(valueItem.entityId))
					{
						return {
							id: valueItem.id,
							entityId: valueItem.entityId,
						};
					}

					return null;
				})
				.filter((valueItem) => valueItem !== null)
			;
		}

		const values = this.#isMultiple() && Type.isArray(value) ? value : [value];

		return values
			.map((valueItem) => {
				if (Type.isStringFilled(valueItem.id))
				{
					return {
						id: valueItem.id,
					};
				}

				return {
					id: valueItem,
				};
			})
		;
	}

	static create(options: EntitySelectorOptions): EntitySelector
	{
		const instance = new EntitySelector(options);
		instance.init();

		return instance;
	}

	static decorateNode(container: ?HTMLElement, options: Object): ?EntitySelector
	{
		if (!container)
		{
			return null;
		}

		if (!EntitySelector.selectors)
		{
			EntitySelector.selectors = new WeakMap();
		}

		let selector = EntitySelector.selectors.get(container);
		if (!selector)
		{
			const config = JSON.parse(container.dataset.config || '{}');
			config.containerId = container.id;
			const configs = Type.isPlainObject(options) ? options : {};
			config.config = { ...config.config, ...configs };

			selector = BX.Bizproc.EntitySelector.create(config);
			EntitySelector.selectors.set(container, selector);
		}

		return selector;
	}

	destroy(): void
	{
		this.#clearHideTimeout();
		Event.unbind(this.#container, 'click', this.#handleTagLinkClick);

		this.#container = null;
		this.#selector = null;
		this.#hiddenInputsContainer = null;
	}
}

BX.Bizproc.EntitySelector = EntitySelector;

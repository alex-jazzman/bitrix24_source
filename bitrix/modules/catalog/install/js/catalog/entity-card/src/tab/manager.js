import { Event, Text, Type } from 'main.core';
import Tab from './tab';
import {EventEmitter} from "main.core.events";

export default class Manager
{
	constructor(id, settings)
	{
		this.id = Type.isStringFilled(id) ? id : Text.getRandom();
		this.settings = Type.isObjectLike(settings) ? settings : {};

		this.container = this.settings.container;
		this.menuContainer = this.settings.menuContainer;

		this.items = [];

		if (Type.isArray(this.settings.data))
		{
			this.settings.data.forEach(item => {
				this.items.push(
					new Tab(item.id, {
						manager: this,
						data: item,
						container: this.findPanel(item.id),
						menuContainer: this.menuContainer.querySelector('[data-tab-id="' + item.id + '"]')
					})
				);
			});
		}

		Event.bind(this.menuContainer, 'keydown', this.onMenuKeyDown.bind(this));

		EventEmitter.subscribe('BX.Catalog.EntityCard.TabManager:onOpenTab', (event) => {
			let tabId = event.data.tabId;
			let item = this.findItemById(tabId);
			if (item)
			{
				this.selectItem(item);
			}
		});
	}

	findPanel(id)
	{
		return this.container.querySelector('[data-tab-panel-id="' + id + '"]')
			|| this.container.querySelector('[data-tab-id="' + id + '"]')
		;
	}

	onMenuKeyDown(event)
	{
		if (event.key === ' ' || event.key === 'Spacebar')
		{
			this.activateFocusedTab(event);

			return;
		}

		const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
		if (!keys.includes(event.key))
		{
			return;
		}

		const links = this.items
			.filter((item) => item.isEnabled())
			.map((item) => item.getLink())
			.filter((link) => link && link.getAttribute('role') === 'tab')
		;
		const index = links.indexOf(event.target);
		if (index === -1)
		{
			return;
		}

		let nextIndex = index;
		if (event.key === 'ArrowLeft')
		{
			nextIndex = (index - 1 + links.length) % links.length;
		}
		else if (event.key === 'ArrowRight')
		{
			nextIndex = (index + 1) % links.length;
		}
		else if (event.key === 'Home')
		{
			nextIndex = 0;
		}
		else
		{
			nextIndex = links.length - 1;
		}

		event.preventDefault();
		links.forEach((link, linkIndex) => {
			link.setAttribute('tabindex', linkIndex === nextIndex ? '0' : '-1');
		});
		links[nextIndex].focus();
	}

	/**
	 * Space activates a tab as Enter does on the link, instead of scrolling the page.
	 */
	activateFocusedTab(event)
	{
		const item = this.items.find((current) => current.getLink() === event.target);
		if (!item || event.target.getAttribute('role') !== 'tab')
		{
			return;
		}

		event.preventDefault();
		event.target.click();
	}

	findItemById(id)
	{
		return this.items.find(item => item.id === id) || null;
	}

	selectItem(item)
	{
		EventEmitter.emit('BX.Catalog.EntityCard.TabManager:onSelectItem', {tabId: item.id});
		this.items.forEach(current => current.setActive(current === item));
	}
}

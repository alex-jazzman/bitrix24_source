import { Loc, Tag, Event, Dom, Text as CoreText } from 'main.core';
import 'ui.icon-set.outline';
import 'ui.design-tokens.air';
import { Text } from 'ui.system.typography';
import { Button, AirButtonStyle, ButtonSize, ButtonState } from 'ui.buttons';
import 'ui.icon-set.outline';

import './css/main.css';

const COLLAPSE_DURATION = 300;
let contentCounter = 0;

export type Dashboard = {
	link: string,
	isExternal: boolean,
	title: string,
	owner?: Owner,
};

export type Entity = {
	title: string,
	type: 'dashboard'|'chart',
	link: string,
	entities: SubEntity[],
}

export type SubEntity = {
	title: string,
	type: 'chart'|'dataset',
	link: string,
}

class DashboardRelatedEntitiesList
{
	#entities: Entity[];
	#onOpen: ?Function;

	constructor(entities: Entity[], options: {onOpen?: Function} = {})
	{
		this.#entities = entities;
		this.#onOpen = options.onOpen || null;
	}

	render(): HTMLElement
	{
		const items = [];
		for (let i = 0; i < this.#entities.length; i++)
		{
			items.push(this.#getItemNode(this.#entities[i], i === this.#entities.length - 1));
		}

		const container = Tag.render`
			<div class="superset-dashboard-related-entities-list">
				${items}
			</div>
		`;

		this.#addEventListeners(container);

		return container;
	}

	#openEntity(url: string, onDone: ?Function = null): void
	{
		if (this.#onOpen)
		{
			this.#onOpen(url, onDone);

			return;
		}

		window.open(url, '_blank');
		if (onDone)
		{
			onDone();
		}
	}

	#addEventListeners(container)
	{
		const headers = container.querySelectorAll('.superset-dashboard-related-entities-list-item__header');
		headers.forEach(header => {

			Event.bind(header, 'click', (event) => {
				const item = header.closest('.superset-dashboard-related-entities-list-item');
				if (item) {
					const wasExpanded = item.classList.contains('--expanded');
					const content = item.querySelector('.superset-dashboard-related-entities-list-item__content');
					const toggle = item.querySelector('.superset-dashboard-related-entities-list-item__toggle');

					if (!wasExpanded)
					{
						content.hidden = false;
						content.inert = false;
						// Reading the layout applies the collapsed state, so the opening is animated from it.
						void content.offsetHeight;
						Dom.addClass(item, '--expanded');
						toggle.setAttribute('aria-expanded', 'true');
						content.style.maxHeight = content.scrollHeight + 'px';
						this.#scrollToItem(item, container);
					}
					else
					{
						Dom.removeClass(item, '--expanded');
						toggle.setAttribute('aria-expanded', 'false');
						content.style.maxHeight = '0';
						// The links leave the Tab order at once, the section is hidden when it has collapsed.
						content.inert = true;
						this.#hideWhenCollapsed(item, content);
					}
				}
			});
		});

		const entityLinks = container.querySelectorAll('[data-entity-url]');
		entityLinks.forEach((link) => {
			Event.bind(link, 'click', (event) => {
				event.preventDefault();
				event.stopPropagation();
				this.#openEntity(link.dataset.entityUrl);
			});
		});
	}

	#hideWhenCollapsed(item: HTMLElement, content: HTMLElement): void
	{
		let timer = null;
		const hide = (event: ?TransitionEvent) => {
			if (event && event.target !== content)
			{
				return;
			}

			clearTimeout(timer);
			Event.unbind(content, 'transitionend', hide);
			if (!Dom.hasClass(item, '--expanded'))
			{
				Dom.attr(content, 'hidden', true);
			}
		};

		Event.bind(content, 'transitionend', hide);
		timer = setTimeout(() => hide(), COLLAPSE_DURATION);
	}

	#scrollToItem(item, container)
	{
		const isLastItem =
			item.classList.contains('superset-dashboard-related-entities-list-item')
			&& item === container.querySelector('.superset-dashboard-related-entities-list-item:last-child')
		;

		if (!isLastItem || this.#entities.length <= 1) {
			return;
		}

		setTimeout(() => {
			const itemRect = item.getBoundingClientRect();
			const containerRect = container.getBoundingClientRect();

			// if element is hide by bottom edge of list - scroll to element after open
			if (itemRect.bottom > containerRect.bottom) {
				const scrollTop = container.scrollTop + (itemRect.bottom - containerRect.bottom) + 20; // +20px for padding
				container.scrollTo({
					top: scrollTop,
					behavior: 'smooth'
				});
			}
		}, 200);
	}

	#getTypeName(type: string): string
	{
		switch (type) {
			case 'dashboard':
				return Loc.getMessage('BI_DASHBOARD_RELATED_ITEMS_LIST_TYPE_DASHBOARD');
			case 'chart':
				return Loc.getMessage('BI_DASHBOARD_RELATED_ITEMS_LIST_TYPE_CHART');
			default:
				return '';
		}
	}

	#getItemNode(item: Entity, lastItem: boolean): HTMLElement
	{
		contentCounter++;
		const contentId = `superset-dashboard-related-entities-list-content-${contentCounter}`;
		const toggleLabel = Loc.getMessage('BI_DASHBOARD_RELATED_ITEMS_LIST_TOGGLE_ARIA', { '#TITLE#': item.title });

		return Tag.render`
			<div class="superset-dashboard-related-entities-list-item">
				<div class="--ui-hoverable superset-dashboard-related-entities-list-item__header">
					<div class="superset-dashboard-related-entities-list-item__info">
						<div class="superset-dashboard-related-entities-list-item__title-wrapper">
							<a class="superset-dashboard-related-entities-list-item__title" href="#" data-entity-url="${item.link}">
								${Text.render(item.title, {size: 'md', className: '--ui-hoverable'})}
							</a>
						</div>
						${Text.render(this.#getTypeName(item.type), {tag: 'div', size: '2xs', className: 'superset-dashboard-related-entities-list-item__type'})}
					</div>
					<button
						type="button"
						class="superset-dashboard-related-entities-list-item__toggle"
						aria-expanded="false"
						aria-controls="${contentId}"
						aria-label="${CoreText.encode(toggleLabel)}"
					>
						<span
							class="superset-dashboard-related-entities-list-item__chevron ui-icon-set --chevron-down-l"
							aria-hidden="true"
						></span>
					</button>
				</div>
				${lastItem ? '' : '<div class="superset-dashboard-related-entities-list-item__divider-header"></div>'}
				<div
					id="${contentId}"
					hidden
					class="
						superset-dashboard-related-entities-list-item__content
						${lastItem ? 'superset-dashboard-related-entities-list-item__content_last' : ''}
					"
				>
					${
						lastItem ?
							'<div class="superset-dashboard-related-entities-list-item__divider-header superset-dashboard-related-entities-list-item__divider-last-item"></div>'
							: ''
					}
					${item.entities.map(subItem => this.#getSubItemNode(subItem))}
				</div>
			</div>
		`;
	}

	#getSubItemNode(item: SubEntity): HTMLElement
	{
		const openLabel = Loc.getMessage('BI_DASHBOARD_RELATED_ITEMS_LIST_OPEN_ARIA', { '#TITLE#': item.title });
		const button = new Button({
			text: Loc.getMessage('BI_DASHBOARD_RELATED_ITEMS_LIST_OPEN_BTN'),
			useAirDesign: true,
			style: AirButtonStyle.OUTLINE,
			size: ButtonSize.EXTRA_SMALL,
			onclick: () => {
				if (button.isWaiting())
				{
					return;
				}

				// Not setWaiting(): its native disabled would drop the focus from the button to the page.
				button.setState(ButtonState.WAITING);
				Dom.attr(buttonNode, 'aria-disabled', 'true');
				this.#openEntity(item.link, () => {
					button.setState(null);
					Dom.attr(buttonNode, 'aria-disabled', null);
				});
			},
		});

		const buttonNode = button.render();
		buttonNode.setAttribute('aria-label', openLabel);

		return Tag.render`
			<div class="superset-dashboard-related-entities-list-sub-item">
				<a
					class="superset-dashboard-related-entities-list-sub-item__icon"
					href="#"
					data-entity-url="${item.link}"
					aria-label="${CoreText.encode(openLabel)}"
				>
					${this.#getSubItemIconByType(item.type)}
				</a>
				<a class="superset-dashboard-related-entities-list-sub-item__title" href="#" data-entity-url="${item.link}">
					${Text.render(item.title, {size: 'sm', className: '--ui-hoverable'})}
				</a>
				<div class="superset-dashboard-related-entities-list-sub-item__button">
					${buttonNode}
				</div>
			</div>
		`;
	}

	#getSubItemIconByType(type: string): ?HTMLElement
	{
		switch (type) {
			case 'chart':
				return Tag.render`
					<span
						class="ui-icon-set --statistics-arrow superset-dashboard-related-entities-list-item__icon"
						aria-hidden="true"
					></span>
				`;
			case 'dataset':
				return Tag.render`
					<span
						class="ui-icon-set --o-database superset-dashboard-related-entities-list-item__icon"
						aria-hidden="true"
					></span>
				`;
		}

		return null;
	}
}


export {
	DashboardRelatedEntitiesList
};

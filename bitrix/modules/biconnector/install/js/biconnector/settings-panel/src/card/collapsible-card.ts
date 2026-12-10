import { Tag, Dom, Event, Text } from 'main.core';
import { type CardOptions } from '../types';
import './collapsible-card.css';

declare const BX: any;

const USER_OPTION_CATEGORY = 'biconnector';
const USER_OPTION_NAME = 'settings_panel_collapsed';

export class CollapsibleCard
{
	#options: CardOptions;
	#container: HTMLElement | null = null;
	#contentWrapper: HTMLElement | null = null;
	#toggleButton: HTMLElement | null = null;
	#collapsed: boolean;

	constructor(options: CardOptions)
	{
		this.#options = options;
		this.#collapsed = options.collapsed ?? false;
	}

	getLayout(): HTMLElement
	{
		if (this.#container)
		{
			return this.#container;
		}

		const chevronIcon = Tag.render`
			<div class="biconnector-settings-card__chevron-wrapper" aria-hidden="true">
				<div class="ui-icon-set --chevron-top-m biconnector-settings-card__chevron"></div>
			</div>
		`;

		this.#contentWrapper = Tag.render`
			<div class="biconnector-settings-card__content" id="${this.#getContentId()}"></div>
		`;

		this.#toggleButton = Tag.render`
			<button
				type="button"
				class="biconnector-settings-card__toggle"
				id="${this.getTitleId()}"
				aria-controls="${this.#getContentId()}"
			>${Text.encode(this.#options.title)}</button>
		`;

		const header: HTMLElement = Tag.render`
			<div
				class="biconnector-settings-card__header"
				data-testid="biconnector-settings-card-${this.#options.id}-header"
			>
				<div
					class="ui-icon-set ${this.#options.iconClass} biconnector-settings-card__icon"
					aria-hidden="true"
				></div>
				<h2 class="biconnector-settings-card__title">${this.#toggleButton}</h2>
				${chevronIcon}
			</div>
		`;

		this.#container = Tag.render`
			<div
				class="biconnector-settings-card"
				data-card-id="${this.#options.id}"
				data-testid="biconnector-settings-card-${this.#options.id}"
			>
				${header}
				${this.#contentWrapper}
			</div>
		`;

		// A click on the toggle bubbles up to the header, so one handler serves both.
		Event.bind(header, 'click', this.#toggle.bind(this));

		this.#applyState();

		return this.#container!;
	}

	getContentContainer(): HTMLElement
	{
		if (!this.#contentWrapper)
		{
			this.getLayout();
		}

		return this.#contentWrapper!;
	}

	getTitleId(): string
	{
		return `biconnector-settings-card-${this.#options.id}-toggle`;
	}

	isCollapsed(): boolean
	{
		return this.#collapsed;
	}

	#toggle(): void
	{
		this.#collapsed = !this.#collapsed;
		this.#applyState();
		this.#persistState();
	}

	#applyState(): void
	{
		if (this.#collapsed)
		{
			Dom.addClass(this.#container, '--collapsed');
			Dom.attr(this.#contentWrapper, 'inert', '');
		}
		else
		{
			Dom.removeClass(this.#container, '--collapsed');
			this.#contentWrapper?.removeAttribute('inert');
		}

		Dom.attr(this.#toggleButton, 'aria-expanded', this.#collapsed ? 'false' : 'true');
	}

	#getContentId(): string
	{
		return `biconnector-settings-card-${this.#options.id}-content`;
	}

	#persistState(): void
	{
		BX.userOptions?.save(
			USER_OPTION_CATEGORY,
			USER_OPTION_NAME,
			this.#options.id,
			this.#collapsed ? 'Y' : 'N',
		);
	}
}

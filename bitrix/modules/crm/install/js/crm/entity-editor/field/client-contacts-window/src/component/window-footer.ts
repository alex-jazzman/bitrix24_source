import { Dom, Event, Extension, Loc, onCustomEvent, Tag, Text, Type } from 'main.core';
import 'ui.buttons';

import { type Counters } from '../feature/contact-changes';

import './window-footer.css';

const EXTENSION_NAME = 'crm.entity-editor.field.client-contacts-window';
const CONTACTS_TAB_ID = 'tab_client_contacts';
const DETAIL_CONTAINER_SELECTOR = '[data-role="crm-item-detail-container"]';

export type WindowFooterOptions = {
	onOpenTab?: () => void,
};

/**
 * The link "More (M)" under the contacts of the field to the "Contacts" tab, only when M > 0.
 */
export class WindowFooter
{
	#onOpenTab: () => void;
	#container: HTMLElement;
	#label: HTMLElement;
	#button: HTMLButtonElement;

	constructor(options?: WindowFooterOptions)
	{
		this.#onOpenTab = options?.onOpenTab ?? (() => {
			// The same request as the other blocks of the card use: EntityDetailManager opens the tab in place.
			onCustomEvent(window, 'OpenEntityDetailTab', [CONTACTS_TAB_ID]);
			this.#focusContactsTab();
		});

		this.#label = this.#renderLabel('');
		this.#button = Tag.render<HTMLButtonElement>`
			<button
				type="button"
				class="ui-link ui-link-secondary ui-link-dashed crm-entity-editor-client-contacts-window__more"
				data-editor-control-type="button"
			>${this.#label}</button>
		`;
		this.#container = Tag.render`
			<div class="crm-entity-editor-client-contacts-window">${this.#button}</div>
		`;
		Dom.style(this.#container, 'display', 'none');
		Event.bind(this.#button, 'click', this.#handleMoreClick);
	}

	render(): HTMLElement
	{
		return this.#container;
	}

	update(counters: Counters): void
	{
		if (counters.hidden <= 0)
		{
			Dom.style(this.#container, 'display', 'none');

			return;
		}

		const text = Loc.getMessage('CRM_CLIENT_CONTACTS_WINDOW_MORE', {
			'#COUNT#': this.#formatCount(counters.hidden),
		}) ?? '';
		// the same button keeps the focus: only its text changes
		const label = this.#renderLabel(text);
		Dom.replace(this.#label, label);
		this.#label = label;
		Dom.style(this.#container, 'display', null);
	}

	destroy(): void
	{
		Event.unbind(this.#button, 'click', this.#handleMoreClick);
		Dom.remove(this.#container);
	}

	// The button stays in the hidden tab: the focus goes to the item of the tab in the menu of the card,
	// or to the content of the tab when the item is out of sight in the "More" menu.
	// main.interface.buttons does not hide the overflowing items: they wrap to the next line
	// under overflow: hidden, so the item is visible only on the first line (see isVisibleItem there).
	#focusContactsTab(): void
	{
		const root: ParentNode = this.#container.closest(DETAIL_CONTAINER_SELECTOR) ?? this.#container.ownerDocument;
		const menuItem = root.querySelector<HTMLElement>(`.main-buttons-item[data-id="${CONTACTS_TAB_ID}"]`);
		if (menuItem === null || !Dom.hasClass(menuItem, 'main-buttons-item-active'))
		{
			return;
		}

		const link = menuItem.querySelector<HTMLElement>('.main-buttons-item-link');
		if (link !== null && this.#isVisibleMenuItem(menuItem) && link.getClientRects().length > 0)
		{
			link.focus();

			return;
		}

		const content = root.querySelector<HTMLElement>(`[data-tab-id="${CONTACTS_TAB_ID}"]`);
		if (content !== null)
		{
			if (!content.hasAttribute('tabindex'))
			{
				Dom.attr(content, 'tabindex', '-1');
			}

			// WebKit does not scroll an element with tabindex="-1" into view on focus()
			content.scrollIntoView({ block: 'nearest' });
			content.focus({ preventScroll: true });
		}
	}

	#isVisibleMenuItem(menuItem: HTMLElement): boolean
	{
		return menuItem.offsetTop === 0 && !Dom.hasClass(menuItem, '--hidden');
	}

	// The number by the locale of the portal language (b_language.CODE from config.php, not LANGUAGE_ID);
	// an unknown locale or no Intl - the plain number.
	#formatCount(count: number): string
	{
		const locale = Extension.getSettings(EXTENSION_NAME).get('locale', null);
		if (!Type.isStringFilled(locale) || !Type.isFunction(globalThis.Intl?.NumberFormat))
		{
			return String(count);
		}

		try
		{
			return new Intl.NumberFormat(locale).format(count);
		}
		catch
		{
			return String(count);
		}
	}

	#renderLabel(text: string): HTMLElement
	{
		return Tag.render`
			<span class="crm-entity-editor-client-contacts-window__more-text">${Text.encode(text)}</span>
		`;
	}

	#handleMoreClick = (): void => {
		this.#onOpenTab();
	};
}

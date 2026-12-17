import { Dom, Event } from 'main.core';
import { Menu, MenuManager, type MenuItem } from 'main.popup';
import { Selector, type SelectorItem, type SelectorParams } from './selector';

export type SelectorMenuInputItem = {
	id: string;
	text: string;
	className?: string;
	[key: string]: unknown;
};

export type SelectorMenuParams = Omit<SelectorParams, 'items'> & {
	items?: SelectorMenuInputItem[];
};

export type SelectorMenuItem = SelectorItem & {
	id?: string;
	text?: string;
	className?: string;
	onclick?: (event: MouseEvent, item: MenuItem) => void;
	[key: string]: unknown;
};

export class SelectorMenu extends Selector
{
	#menu!: Menu;

	constructor(params: SelectorMenuParams)
	{
		const items: SelectorMenuItem[] = (params.items ?? []).map((item) => ({
			value: item.id,
			name: item.text,
			...item,
			onclick: (event: MouseEvent, menuItem: MenuItem) => {
				this.#selectValue(String((menuItem as unknown as SelectorMenuItem).value));
				this.#menu.close();
			},
		}));

		super({ ...params, items });

		Dom.style(this.getInputNode(), 'pointer-events', 'none');
		Dom.style(this.getSelector(), 'cursor', 'pointer');
		Event.bind(this.getSelector(), 'click', this.#showMenu.bind(this));
	}

	getItems(): SelectorMenuItem[]
	{
		return super.getItems() as SelectorMenuItem[];
	}

	prefixId(): string
	{
		return 'menu_';
	}

	#selectValue(value: string): void
	{
		const inputNode = this.getInputNode();
		if (inputNode.value === value)
		{
			return;
		}

		inputNode.value = value;
		// Mirror a native select change: Selector updates the hint, the form tracks modifications.
		inputNode.dispatchEvent(new window.Event('change', { bubbles: true }));
	}

	#showMenu(): void
	{
		// The select has pointer-events: none, so Selector's own click/mousedown guards never fire here.
		if (!this.isEnable())
		{
			this.getHelpMessage()?.show();

			return;
		}

		if (this.isFieldDisabled())
		{
			return;
		}

		const handleScroll = () => {
			const popup = this.#menu.getPopupWindow();
			popup.adjustPosition();

			const popupRect = this.getInputNode().getBoundingClientRect();
			if (popupRect.top > window.innerHeight || popupRect.bottom < 0)
			{
				this.#menu.close();
			}
		};

		this.#menu = MenuManager.create({
			id: `ui-form-elements-menu${this.getId()}`,
			bindElement: this.getInputNode(),
			items: this.getItems().map((item) => {
				const selected = item.value === this.getValue() ? 'ui-form-elements-menu-item --selected' : '';

				return {
					...item,
					className: item.className ? `${item.className} ${selected}` : `menu-popup-no-icon ${selected}`,
				};
			}),
			events: {
				onShow: () => {
					const popup = this.#menu.getPopupWindow();
					const elementWidth = this.getInputNode().offsetWidth;

					popup.setOffset({ offsetLeft: 0, offsetTop: 5 });
					popup.setWidth(elementWidth);
					popup.adjustPosition();

					Event.bind(window, 'scroll', handleScroll, true);
				},
				onClose: () => {
					this.#menu.destroy();

					Event.unbind(window, 'scroll', handleScroll, true);
				},
			},
		});

		this.#menu.show();
	}
}

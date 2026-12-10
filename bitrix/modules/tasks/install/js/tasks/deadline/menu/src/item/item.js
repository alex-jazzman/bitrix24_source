import { Loc, Dom, Tag, Type } from 'main.core';
import { BaseEvent } from 'main.core.events';
import { Menu, MenuItem } from 'main.popup';
import { MessageBox } from 'ui.dialogs.messagebox';

export class Item
{
	ACCEPTED_ITEM_CLASS: string = 'menu-popup-item-accept';
	DISABLED_ITEM_CLASS: string = 'menu-popup-item-disabled';
	OPTION_ROLE: string = 'menuitemradio';

	MENU_ID: string;
	HINT_ID: string;
	TITLE: string;

	#item: MenuItem;
	#hintManager: BX.UI.Hint;

	get TEST_ID(): string
	{
		return `tasks-deadline-menu-${this.TITLE}-item`;
	}

	getItem(): MenuItem | null
	{
		if (!Type.isUndefined(this.#item))
		{
			return this.#item;
		}

		if (Type.isUndefined(this.MENU_ID) || Type.isUndefined(this.HINT_ID) || Type.isUndefined(this.TITLE))
		{
			return null;
		}

		this.#item = {
			dataset: { id: this.MENU_ID, testid: this.TEST_ID },
			id: this.MENU_ID,
			html: this.#getHtml(),
			className: `menu-popup-item-none menu-popup-${this.TITLE}-deadline`,
			events: {
				onSubMenuShow: this.#onSubMenuShow.bind(this),
			},
			items: this.getSubItems(),
		};

		return this.#item;
	}

	onPromiseError(error: Object): void
	{
		const errors = error.errors;
		if (Type.isUndefined(errors))
		{
			console.error(error);

			return;
		}

		MessageBox.alert(
			Loc.getMessage('TASKS_DEADLINE_MENU_ERROR_DESCRIPTION'),
			Loc.getMessage('TASKS_DEADLINE_MENU_ERROR_TITLE'),
		);
	}

	getSubItems(): MenuItem[]
	{
		return [];
	}

	getHintText(): string
	{
		return Loc.getMessage(`TASKS_DEADLINE_MENU_${this.TITLE.toUpperCase()}_ITEM_HINT`);
	}

	refreshIcons(subItems: MenuItem[], subMenu: Menu): void
	{}

	/**
	 * The role is set from here and not from the item options: main.popup applies `attrs` before
	 * forcing `role="menuitem"` on the very same node, so a role passed with the options is lost.
	 */
	markOption(item: MenuItem | null, selected: boolean): void
	{
		const node = item?.getLayout().item;
		if (!Type.isElementNode(node) || !item.isFocusable())
		{
			return;
		}

		Dom.attr(node, 'role', this.OPTION_ROLE);
		Dom.attr(node, 'aria-checked', selected ? 'true' : 'false');
	}

	#getHtml(): string
	{
		const node = Tag.render`
			<div class="tasks-deadline-menu_${this.TITLE}-deadline-item__text">
				${Loc.getMessage(`TASKS_DEADLINE_MENU_${this.TITLE.toUpperCase()}_ITEM_TITLE`)}
			</div>
		`;

		this.#hintManager = BX.UI.Hint.createInstance({
			id: this.HINT_ID,
		});
		const hintText = this.getHintText();
		const hint = this.#hintManager.createNode(hintText);
		this.#nameHint(hint, hintText);

		Dom.append(hint, node);

		return node;
	}

	/**
	 * ui.hint shows its text on hover only and leaves the node out of the accessibility tree,
	 * so the text is exposed the same way as in the QuestionMark of tasks.v2 - as a name of the icon.
	 */
	#nameHint(hint: HTMLElement, text: string): void
	{
		if (!Type.isStringFilled(text))
		{
			return;
		}

		Dom.attr(hint, 'role', 'img');
		Dom.attr(hint, 'aria-label', text);
	}

	#onSubMenuShow(event: BaseEvent): void
	{
		const item = event.getTarget();

		const subMenu = item.getSubMenu();
		const subItems = subMenu.getMenuItems();

		this.refreshIcons(subItems, subMenu);
		this.#bringHintToFront(subMenu);
	}

	#bringHintToFront(subMenu: Menu): void
	{
		const subMenuComponent = subMenu.getPopupWindow().getZIndexComponent();

		const hintPopup = this.#hintManager.popup;
		if (!hintPopup)
		{
			return;
		}
		const hintComponent = hintPopup.getZIndexComponent();

		hintComponent.setSort(subMenuComponent.getSort() + 1);

		const stack = hintComponent.getStack();
		stack.sort();
	}
}

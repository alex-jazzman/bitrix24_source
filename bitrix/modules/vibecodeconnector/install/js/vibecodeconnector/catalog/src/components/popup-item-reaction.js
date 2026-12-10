import { Dom, Event, Loc } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Outline, Solid } from 'ui.icon-set.api.core';

import { type CatalogItem } from '../tab-controller';

export class CatalogPopupItemReaction
{
	#item: CatalogItem;
	#onSelect: (selected: boolean) => void;
	#button: Button | null = null;

	constructor(item: CatalogItem, onSelect: (selected: boolean) => void)
	{
		this.#item = item;
		this.#onSelect = onSelect;
	}

	render(): HTMLElement
	{
		if (!this.#button)
		{
			this.#button = new Button({
				size: ButtonSize.EXTRA_SMALL,
				useAirDesign: true,
				style: AirButtonStyle.PLAIN,
				props: { type: 'button' },
				dataset: { testid: 'vibecode-catalog-item-reaction' },
			});
			const node = this.#button.render();
			Dom.addClass(node, 'vibecode-catalog__reaction');
			Event.bind(node, 'click', this.#onClick);
			Event.bind(node, 'keydown', this.#onKeyDown);
			this.update();
		}

		return this.#button.getContainer();
	}

	update(): void
	{
		if (!this.#button)
		{
			return;
		}

		const node = this.#button.getContainer();
		this.#button.setIcon(this.#item.isReacted ? Solid.HEART : Outline.HEART);
		this.#button.setText(this.#item.reactionCount > 0 ? String(this.#item.reactionCount) : '');
		Dom.attr(node, 'aria-label', Loc.getMessage('VIBECODECONNECTOR_CATALOG_REACTION_LABEL'));
		Dom.attr(node, 'aria-pressed', String(this.#item.isReacted));
		Dom.attr(node, 'aria-disabled', String(this.#item.reactionPending === true));
		Dom.attr(node, 'aria-busy', String(this.#item.reactionPending === true));
		Dom.toggleClass(node, '--selected', this.#item.isReacted);
	}

	#onClick = (event: MouseEvent): void => {
		event.preventDefault();
		event.stopPropagation();
		if (this.#item.reactionPending !== true)
		{
			this.#onSelect(!this.#item.isReacted);
		}
	};

	#onKeyDown = (event: KeyboardEvent): void => {
		event.stopPropagation();
	};

	destroy(): void
	{
		if (this.#button)
		{
			const node = this.#button.getContainer();
			Event.unbind(node, 'click', this.#onClick);
			Event.unbind(node, 'keydown', this.#onKeyDown);
			Dom.remove(node);
			this.#button = null;
		}
	}
}

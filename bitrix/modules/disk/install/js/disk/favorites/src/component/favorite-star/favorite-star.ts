import { Dom, Loc, Tag } from 'main.core';
import 'ui.design-tokens';

import { type FavoriteStateStore } from '../../model/favorite-state/favorite-state';
import './favorite-star.css';

export type FavoriteStarOptions = {
	objectId: number,
	isFolder: boolean,
	store: FavoriteStateStore,
	onToggle: () => void,
};

const ACTIVE_CLASS = '--active';

function phrase(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

/**
 * The star of a row of the list or a card of the grid and the tile. It draws the state of the store and only reports
 * the click: the row neither opens nor changes its selection when the star is pressed.
 */
export class FavoriteStar
{
	#options: FavoriteStarOptions;
	#button: HTMLButtonElement | null = null;
	#unsubscribe: (() => void) | null = null;

	constructor(options: FavoriteStarOptions)
	{
		this.#options = options;
	}

	render(): HTMLButtonElement
	{
		if (this.#button)
		{
			return this.#button;
		}

		const { objectId, store } = this.#options;

		const button: HTMLButtonElement = Tag.render`
			<button
				type="button"
				class="disk-favorite-star js-disk-favorite-star"
				data-testid="disk-favorite-star-${objectId}"
				onclick="${(event: MouseEvent): void => this.#handleClick(event)}"
				ondblclick="${(event: MouseEvent): void => event.stopPropagation()}"
				onkeydown="${(event: KeyboardEvent): void => this.#handleKeyDown(event)}"
			>
				<svg class="disk-favorite-star__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
					<path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9z"/>
				</svg>
			</button>
		`;

		this.#button = button;
		this.#update();
		this.#unsubscribe = store.subscribe((id: number): void => {
			if (id === objectId)
			{
				this.#update();
			}
		});

		return button;
	}

	destroy(): void
	{
		this.#unsubscribe?.();
		this.#unsubscribe = null;
		Dom.remove(this.#button);
		this.#button = null;
	}

	#handleClick(event: MouseEvent): void
	{
		// The row and the card select or open on a click; the star is a control of its own.
		event.stopPropagation();
		event.preventDefault();
		this.#options.onToggle();
	}

	#handleKeyDown(event: KeyboardEvent): void
	{
		// The list and the tile open the current object on Enter; the native button turns the keys into a click.
		if (event.key === 'Enter' || event.key === ' ')
		{
			event.stopPropagation();
		}
	}

	#update(): void
	{
		const button = this.#button;
		if (!button)
		{
			return;
		}

		const { objectId, store } = this.#options;
		const isFavorite = store.isFavorite(objectId);
		const label = phrase(isFavorite ? 'DISK_FAVORITES_STAR_REMOVE_ARIA' : 'DISK_FAVORITES_STAR_ADD_ARIA');

		Dom.attr(button, {
			'aria-pressed': isFavorite ? 'true' : 'false',
			'aria-label': label,
			title: label,
		});
		if (isFavorite)
		{
			Dom.addClass(button, ACTIVE_CLASS);
		}
		else
		{
			Dom.removeClass(button, ACTIVE_CLASS);
		}

		if (store.isPending(objectId))
		{
			Dom.attr(button, 'aria-busy', 'true');
		}
		else
		{
			button.removeAttribute('aria-busy');
		}
	}
}

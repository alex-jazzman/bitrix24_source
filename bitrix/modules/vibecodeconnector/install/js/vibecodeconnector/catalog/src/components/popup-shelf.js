import { Dom, Event, Loc, Tag } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Outline } from 'ui.icon-set.api.core';
import { Headline } from 'ui.system.typography';

type ShelfOptions = {
	key: string,
	list: HTMLElement,
	status: HTMLElement,
	offset: number,
	onLoadMore: () => void,
};

type ShelfState = { loading: boolean, hasMore: boolean, failed: boolean };

const TITLE_KEYS: { [string]: string } = {
	department: 'VIBECODECONNECTOR_CATALOG_SHELF_DEPARTMENT',
	new: 'VIBECODECONNECTOR_CATALOG_SHELF_NEW',
	popular: 'VIBECODECONNECTOR_CATALOG_SHELF_POPULAR',
};

export class CatalogPopupShelf
{
	#options: ShelfOptions;
	#node: HTMLElement | null = null;
	#previous: Button | null = null;
	#next: Button | null = null;
	#observer: ResizeObserver | null = null;
	#frame: number | null = null;
	#state: ShelfState = { loading: false, hasMore: false, failed: false };

	constructor(options: ShelfOptions)
	{
		this.#options = options;
	}

	render(): HTMLElement
	{
		if (this.#node)
		{
			return this.#node;
		}

		const title = Loc.getMessage(TITLE_KEYS[this.#options.key]);
		const heading = Headline.render(title, { tag: 'h4', size: 'xs', className: 'vibecode-catalog__shelf-title' });
		const list = this.#options.list;
		Dom.addClass(list, 'vibecode-catalog__shelf-list');
		Dom.attr(list, 'tabindex', '0');
		Dom.attr(list, 'aria-label', title);
		Dom.attr(list, 'data-testid', `vibecode-catalog-shelf-${this.#options.key}`);
		this.#previous = this.#createButton(-1);
		this.#next = this.#createButton(1);
		this.#node = Tag.render`
			<section class="vibecode-catalog__group vibecode-catalog__shelf"
				data-testid="vibecode-catalog-group-${this.#options.key}">
				<div class="vibecode-catalog__shelf-header">
					${heading}
					<div class="vibecode-catalog__shelf-navigation">
						${this.#previous.render()}${this.#next.render()}
					</div>
				</div>
				${list}
				${this.#options.status}
			</section>
		`;
		Event.bind(list, 'scroll', this.#onScroll, { passive: true });
		Event.bind(list, 'keydown', this.#onKeyDown);
		Event.bind(list, 'focusin', this.#onFocus);
		this.#observer = new ResizeObserver(this.#syncControls);
		this.#observer.observe(list);
		this.#frame = requestAnimationFrame(() => {
			this.#frame = null;
			list.scrollLeft = this.#options.offset;
			this.#syncControls();
		});

		return this.#node;
	}

	#createButton(direction: number): Button
	{
		return new Button({
			size: ButtonSize.EXTRA_SMALL,
			useAirDesign: true,
			style: AirButtonStyle.PLAIN,
			icon: direction < 0 ? Outline.CHEVRON_LEFT_M : Outline.CHEVRON_RIGHT_M,
			props: {
				type: 'button',
				'aria-label': Loc.getMessage(direction < 0
					? 'VIBECODECONNECTOR_CATALOG_SHELF_PREVIOUS' : 'VIBECODECONNECTOR_CATALOG_SHELF_NEXT'),
			},
			dataset: { testid: `vibecode-catalog-shelf-${direction < 0 ? 'previous' : 'next'}` },
			onclick: () => this.#move(direction),
		});
	}

	update(state: ShelfState): void
	{
		this.#state = state;
		this.#next?.setWaiting(state.loading);
		this.#syncControls();
	}

	getOffset(): number
	{
		return this.#options.list.scrollLeft;
	}

	#move(direction: number): void
	{
		const list = this.#options.list;
		list.scrollLeft += direction * list.clientWidth;
		this.#onScroll();
	}

	#onScroll = (): void => {
		this.#syncControls();
		const list = this.#options.list;
		const remaining = list.scrollWidth - list.clientWidth - list.scrollLeft;
		if (this.#state.hasMore && !this.#state.loading && !this.#state.failed
			&& remaining <= list.clientWidth)
		{
			this.#options.onLoadMore();
		}
	};

	#syncControls = (): void => {
		const list = this.#options.list;
		this.#previous?.setDisabled(list.scrollLeft <= 0);
		this.#next?.setDisabled(list.scrollLeft + list.clientWidth >= list.scrollWidth - 1 && !this.#state.hasMore);
	};

	#onKeyDown = (event: KeyboardEvent): void => {
		if (event.target !== this.#options.list)
		{
			return;
		}

		if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
		{
			event.preventDefault();
			event.stopPropagation();
			if (event.key === 'Home' || event.key === 'End')
			{
				this.#options.list.scrollLeft = event.key === 'Home' ? 0 : this.#options.list.scrollWidth;
				this.#onScroll();
			}
			else
			{
				this.#move(event.key === 'ArrowLeft' ? -1 : 1);
			}
		}
	};

	#onFocus = (event: FocusEvent): void => {
		const target = event.target;
		if (!(target instanceof HTMLElement) || target === this.#options.list)
		{
			return;
		}
		const card = target.closest('.vibecode-catalog__item') ?? target;
		const list = this.#options.list;
		const viewport = list.getBoundingClientRect();
		const bounds = card.getBoundingClientRect();
		const scale = viewport.width / list.offsetWidth || 1;
		if (bounds.left < viewport.left)
		{
			list.scrollLeft += (bounds.left - viewport.left) / scale;
		}
		else if (bounds.right > viewport.right)
		{
			list.scrollLeft += (bounds.right - viewport.right) / scale;
		}
		this.#onScroll();
	};

	destroy(): void
	{
		if (this.#frame !== null)
		{
			cancelAnimationFrame(this.#frame);
		}
		this.#observer?.disconnect();
		Event.unbind(this.#options.list, 'scroll', this.#onScroll);
		Event.unbind(this.#options.list, 'keydown', this.#onKeyDown);
		Event.unbind(this.#options.list, 'focusin', this.#onFocus);
		Dom.remove(this.#node);
		this.#node = null;
	}
}

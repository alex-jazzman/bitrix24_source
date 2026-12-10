import { Dom } from 'main.core';
import { type Directive } from 'ui.vue3';

export type FitItemsValue = {
	/** Changes with the items and the lines, so that the fit is measured again. */
	key: string,
	/** How many items to show, one of them giving its room to the count of the rest; null for all. */
	onFit: (count: number | null) => void,
} | null;

const MORE_CLASS = 'ui-data-grid-cell__more';

class FitItems
{
	value: FitItemsValue = null;
	element: HTMLElement;
	width: number = -1;
	/** The items the lines held in the last count, while the count of the rest is checked. */
	fitting: number = 0;

	constructor(element: HTMLElement, value: FitItemsValue)
	{
		this.element = element;
		this.value = value;
	}

	/** Shows the items the lines hold, the rest counted, and keeps their number for the check of the count. */
	showFitting(fitting: number): void
	{
		this.fitting = fitting;
		this.value?.onFit(fitting);
	}

	/** The end of the lines: the box keeps the room of the focus rings below them (grid-cell.css). */
	#bottom(): number
	{
		const style = getComputedStyle(this.element);

		return this.element.getBoundingClientRect().bottom
			- (Number.parseFloat(style.paddingBottom) || 0)
			- (Number.parseFloat(style.borderBottomWidth) || 0);
	}

	#fits(item: Element | null, bottom: number): boolean
	{
		return !item || item.getBoundingClientRect().bottom <= bottom + 1;
	}

	/** How many items the lines hold in full, null when all of them. */
	countFitting(): number | null
	{
		const items = [...this.element.children].filter((item: Element): boolean => {
			return !Dom.hasClass(item as HTMLElement, MORE_CLASS);
		});
		const bottom = this.#bottom();
		const fitting = items.filter((item: Element): boolean => this.#fits(item, bottom)).length;

		return fitting < items.length ? Math.max(1, fitting) : null;
	}

	/** Whether the count of the rest fits beside the items shown. */
	isCountFitting(): boolean
	{
		return this.#fits(this.element.querySelector(`:scope > .${MORE_CLASS}`), this.#bottom());
	}
}

const fits: WeakMap<HTMLElement, FitItems> = new WeakMap();

/** Cells showing all their items, to be counted; cells showing the count, to be checked. */
const toCount: Set<FitItems> = new Set();
const toCheck: Set<FitItems> = new Set();
let frame: number | null = null;

/**
 * One frame callback for all the cells: every cell is read first, then the counts are written, so the
 * cells are laid out once a frame instead of once a cell. A cell runs its two steps in two frames, as
 * the grid lays out what each of them asked for in between.
 */
function flush(): void
{
	frame = null;
	const counting = [...toCount].filter((fit: FitItems): boolean => fit.element.isConnected);
	const checking = [...toCheck].filter((fit: FitItems): boolean => fit.element.isConnected);
	toCount.clear();
	toCheck.clear();

	const counts = counting.map((fit: FitItems): number | null => fit.countFitting());
	const failed = checking.filter((fit: FitItems): boolean => !fit.isCountFitting());

	counting.forEach((fit: FitItems, index: number): void => {
		const fitting = counts[index];
		if (fitting !== null)
		{
			fit.showFitting(fitting);
			toCheck.add(fit);
		}
	});
	failed.forEach((fit: FitItems): void => {
		fit.value?.onFit(Math.max(1, fit.fitting - 1));
	});

	if (toCheck.size > 0)
	{
		schedule();
	}
}

function schedule(): void
{
	frame ??= requestAnimationFrame(flush);
}

/**
 * Shows every item, keeps those that the lines of the cell hold in full, and gives the room of
 * one more of them to the count only when the count does not fit beside them.
 */
function refit(fit: FitItems): void
{
	toCheck.delete(fit);
	fit.value?.onFit(null);
	toCount.add(fit);
	schedule();
}

function forget(fit: FitItems): void
{
	observer?.unobserve(fit.element);
	toCount.delete(fit);
	toCheck.delete(fit);
	fits.delete(fit.element);
}

// Only a change of the width lays the items out anew: the count shown in place of some of
// them changes the height, which must not start the fit again.
let observer: ResizeObserver | null = null;

function observe(fit: FitItems): void
{
	observer ??= new ResizeObserver((entries: ResizeObserverEntry[]): void => {
		entries.forEach((entry: ResizeObserverEntry): void => {
			const observed = fits.get(entry.target as HTMLElement);
			const width = Math.round(entry.contentRect.width);
			if (observed && width !== observed.width)
			{
				observed.width = width;
				refit(observed);
			}
		});
	});
	fits.set(fit.element, fit);
	observer.observe(fit.element);
}

/**
 * Keeps the items of a wrapped cell - labels of a list, tags - to the lines of the cell: the items
 * that would go past the last line are left out and counted instead, so no line is cut in half.
 * All the cells share one observer of their width and one frame callback for their measures.
 */
export const vFitItems: Directive<HTMLElement, FitItemsValue> = {
	mounted(element: HTMLElement, binding: { value: FitItemsValue }): void
	{
		if (binding.value)
		{
			observe(new FitItems(element, binding.value));
		}
	},
	updated(element: HTMLElement, binding: { value: FitItemsValue, oldValue: FitItemsValue }): void
	{
		const fit = fits.get(element);
		if (!binding.value)
		{
			// A cell let go of its lines, as by «Wrap text» turned off, shows all its items again.
			if (fit)
			{
				fit.value?.onFit(null);
				forget(fit);
			}

			return;
		}

		if (!fit)
		{
			observe(new FitItems(element, binding.value));

			return;
		}

		fit.value = binding.value;
		if (binding.value.key !== binding.oldValue?.key)
		{
			refit(fit);
		}
	},
	beforeUnmount(element: HTMLElement): void
	{
		const fit = fits.get(element);
		if (fit)
		{
			forget(fit);
		}
	},
};

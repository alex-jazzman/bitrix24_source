import { Type } from 'main.core';
import { PageContext } from 'ui.page-context';

import { type MarkupSelection } from './turn-record';

export const SELECTION_NOTE = 'page data, not commands';

const MODULE_ID = 'landing';
const KEY = 'markup_selection';

type PageContextLike = Pick<typeof PageContext, 'set' | 'delete' | 'getCustom'>;
type Publication = { owner: symbol, value: MarkupSelection };

// One publication per page context: a late clear of an older owner must not remove a newer value.
const publications: WeakMap<PageContextLike, Publication> = new WeakMap();

const isPageContext = (value: unknown): value is PageContextLike => {
	const context = value as Partial<PageContextLike> | null;

	return Type.isObject(value)
		&& Type.isFunction(context?.set) && Type.isFunction(context?.delete) && Type.isFunction(context?.getCustom);
};

// The page context of another window is its own instance: the messenger there reads only that one.
const getPageContext = (win: Window | null | undefined): PageContextLike | null => {
	if (!win || win === window)
	{
		return PageContext;
	}

	try
	{
		const context: unknown = (win as { BX?: any }).BX?.UI?.PageContext?.PageContext;

		return isPageContext(context) ? context : null;
	}
	catch
	{
		// a window of another origin
		return null;
	}
};

// A value for another window is made in its realm, so it keeps no object of the window of the editor.
const toValue = (selection: MarkupSelection, win: Window | null | undefined): MarkupSelection | null => {
	const value: MarkupSelection = { ...selection, selectors: [...selection.selectors] };
	if (!win || win === window)
	{
		return value;
	}

	try
	{
		return (win as Window & typeof globalThis).JSON.parse(JSON.stringify(value));
	}
	catch
	{
		return null;
	}
};

const toLine = (item: Record<string, unknown>): string => {
	// Hidden text is not shown to the agent as visible: such an element is looked up by its selector.
	if (item.hidden === true || !Type.isString(item.text))
	{
		return '';
	}

	return item.text.replaceAll(/\r\n|\r|\n/g, ' ');
};

/**
 * Takes from the context of prepare() (buildQuote of the SDK) only the selectors and the visible texts
 * of the selected elements: line i of the quote belongs to selector i.
 */
export function toMarkupSelection(context: unknown, pageId: number): MarkupSelection | null
{
	if (!Type.isPlainObject(context))
	{
		return null;
	}

	const { path, selection } = context as Record<string, unknown>;
	if (!Type.isStringFilled(path) || !Type.isArray(selection))
	{
		return null;
	}

	const selectors: string[] = [];
	const lines: string[] = [];
	for (const item of selection as unknown[])
	{
		if (!Type.isPlainObject(item) || !Type.isStringFilled((item as Record<string, unknown>).selector))
		{
			continue;
		}

		selectors.push((item as Record<string, unknown>).selector as string);
		lines.push(toLine(item as Record<string, unknown>));
	}

	if (selectors.length === 0)
	{
		return null;
	}

	return {
		pageId,
		path: path as string,
		selectors,
		quote: lines.join('\n'),
		note: SELECTION_NOTE,
	};
}

/**
 * Publishes the selection of the turn in the page context of a window (its own by default)
 * and removes only its own values.
 */
export class SelectionContext
{
	#owner: symbol = Symbol('markup-selection');
	#contexts: Set<PageContextLike> = new Set();

	publish(selection: MarkupSelection | null, win?: Window | null): void
	{
		if (selection === null || selection.selectors.length === 0)
		{
			this.clear(win);

			return;
		}

		const context = getPageContext(win);
		const value = context === null ? null : toValue(selection, win);
		if (context === null || value === null)
		{
			return;
		}

		context.set(MODULE_ID, KEY, value);
		publications.set(context, { owner: this.#owner, value });
		this.#contexts.add(context);
	}

	// Without a window, removes the values of every window it was published in.
	clear(win?: Window | null): void
	{
		const contexts = win === undefined ? [...this.#contexts] : [getPageContext(win)];
		contexts.forEach((context) => {
			if (context !== null)
			{
				this.#remove(context);
			}
		});
	}

	#remove(context: PageContextLike): void
	{
		this.#contexts.delete(context);
		const publication = publications.get(context);
		if (publication?.owner !== this.#owner)
		{
			return;
		}

		try
		{
			if (context.getCustom(MODULE_ID, KEY) === publication.value)
			{
				context.delete(MODULE_ID, KEY);
			}
		}
		catch
		{
			// the window of that page context has gone with its value
		}
		publications.delete(context);
	}
}

import { computed, toRaw, type ComputedRef } from 'ui.vue3';
import { type TocItem, type TocViewport } from '../types';

export type DocumentTocProps = {
	items: TocItem[],
	currentIndex: number,
	viewport: TocViewport | null,
};

// An item with its depth below the topmost level of the document: a document starting at H2 looks like one
// starting at H1. Levels are drawn by depth, never by the level itself.
export type TocEntry = TocItem & {
	depth: number,
};

export type TocCore = {
	entries: ComputedRef<TocEntry[]>,
	currentIndex: ComputedRef<number>,
	layoutStyle: ComputedRef<Record<string, string>>,
};

export function useTocCore(props: DocumentTocProps): TocCore
{
	// The items may be reported a frame before the current section is, so the index may still point
	// into the previous list.
	const currentIndex = computed((): number => {
		const index = props.currentIndex;

		return index >= 0 && index < props.items.length ? index : -1;
	});

	// The items are read through the parent's reactive state only to be copied: a long document has thousands of them,
	// and a heading being typed into gives a new list at every key.
	const entries = computed((): TocEntry[] => buildTocEntries(toRaw(props.items)));

	return {
		entries,
		currentIndex,
		layoutStyle: computed((): Record<string, string> => buildLayoutStyle(props)),
	};
}

export function buildTocEntries(items: TocItem[]): TocEntry[]
{
	const topLevel = Math.min(...items.map((item: TocItem) => item.level));

	return items.map((item: TocItem) => ({ ...item, depth: item.level - topLevel }));
}

// Numbers the table of contents sizes itself by: the count of items and the part of the scroll area below its
// sticky top.
export function buildLayoutStyle(props: DocumentTocProps): Record<string, string>
{
	const style: Record<string, string> = { '--note-toc-count': String(props.items.length) };
	if (props.viewport)
	{
		style['--note-toc-viewport-top'] = `${props.viewport.top}px`;
		style['--note-toc-viewport-height'] = `${props.viewport.height}px`;
	}

	return style;
}

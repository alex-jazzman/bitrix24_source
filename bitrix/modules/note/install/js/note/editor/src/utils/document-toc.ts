import { type HeadingEntry } from './heading-slug';

export type TocItem = {
	slug: string,
	level: number,
	text: string,
};

export type MeasuredTocItem = {
	index: number,
	top: number,
};

export const TOC_MIN_ITEMS = 2;
export const TOC_MAX_LEVEL = 4;
// A heading that stops a few pixels short of the sticky top after a jump still counts as reached.
export const TOC_THRESHOLD_TOLERANCE_PX = 8;

// Headings in a table, a quote or a callout have no link of their own, so they are not sections of the document; nor
// is a heading inside a list item: the document is cut into sections by its own blocks, and the list is one of them.
export function buildTocItems(entries: HeadingEntry[]): TocItem[]
{
	const items: TocItem[] = [];
	for (const entry of entries)
	{
		const text = String(entry.text ?? '').trim();
		if (entry.plain || (entry.containerKey ?? -1) !== -1 || entry.level < 1 || entry.level > TOC_MAX_LEVEL || text === '')
		{
			continue;
		}

		items.push({ slug: entry.slug, level: entry.level, text });
	}

	return items.length < TOC_MIN_ITEMS ? [] : items;
}

export function areTocItemsEqual(a: TocItem[], b: TocItem[]): boolean
{
	if (a === b)
	{
		return true;
	}

	if (a.length !== b.length)
	{
		return false;
	}

	return a.every((item, index) => {
		const other = b[index];

		return item.slug === other.slug && item.level === other.level && item.text === other.text;
	});
}

// `measured` is sorted by `top`; returns the index of the last heading at or above the threshold,
// the first measured heading before any reaches it, and -1 when nothing is measured.
export function findCurrentTocIndex(measured: MeasuredTocItem[], threshold: number): number
{
	if (measured.length === 0)
	{
		return -1;
	}

	let low = 0;
	let high = measured.length - 1;
	let found = -1;
	while (low <= high)
	{
		const middle = (low + high) >> 1;
		if (measured[middle].top <= threshold)
		{
			found = middle;
			low = middle + 1;
		}
		else
		{
			high = middle - 1;
		}
	}

	return measured[found === -1 ? 0 : found].index;
}

// A top-level block of the document, as much of a ProseMirror node as a section reads.
export type SectionNode = {
	type: { name: string },
	textContent: string,
	descendants: (callback: (node: SectionNode, pos: number) => boolean | void) => void,
};

export type SectionDocument = {
	forEach: (callback: (node: SectionNode, offset: number) => void) => void,
};

// The blocks of every section: from its heading to the heading of the next item, whatever its level - the
// subsections have ticks of their own. `offsets` are from the start of the heading of the section.
export type TocSection = {
	nodes: SectionNode[],
	offsets: number[],
};

// `positions` are the positions of the headings of the items, in the order of the document.
export function collectTocSections(doc: SectionDocument, positions: number[]): TocSection[]
{
	const sections: TocSection[] = positions.map(() => ({ nodes: [], offsets: [] }));
	let index = -1;
	doc.forEach((node: SectionNode, offset: number) => {
		while (index + 1 < positions.length && offset >= positions[index + 1])
		{
			index += 1;
		}

		if (index >= 0 && offset > positions[index])
		{
			sections[index].nodes.push(node);
			sections[index].offsets.push(offset - positions[index]);
		}
	});

	return sections;
}

// ProseMirror keeps the nodes a change did not touch, so the same nodes are the same section.
export function areSameNodes(a: SectionNode[], b: SectionNode[]): boolean
{
	return a.length === b.length && a.every((node, index) => node === b[index]);
}

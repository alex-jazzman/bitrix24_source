import { Loc } from 'main.core';
import { buildTocEntries } from 'note.ui.document-toc';

const MAX_SHEET_LEVEL = 6;

export function createTocSheetLabels(): Object
{
	return {
		title: Loc.getMessage('NOTE_EDITOR_TOC_SHEET_TITLE') ?? '',
		here: Loc.getMessage('NOTE_EDITOR_TOC_HERE') ?? '',
		count: (count: number): string => (
			Loc.getMessagePlural('NOTE_EDITOR_TOC_SHEET_COUNT', count, { '#COUNT#': String(count) }) ?? ''
		),
	};
}

function toEntries(items: Array<Object>): Array<Object>
{
	return Array.isArray(items) && items.length > 0 ? buildTocEntries(items) : [];
}

// The native sheet of the contents: the levels are the depths of the column, counted from the top level of the
// article, so an article starting at H2 opens at the first level.
export function buildTocSheet(items: Array<Object>, current: number, labels: Object): Object
{
	const entries = toEntries(items);

	return {
		kind: 'toc',
		title: labels.title,
		subtitle: labels.count(entries.length),
		toc: {
			items: entries.map((entry: Object, index: number) => ({
				id: entry.slug,
				level: Math.min(entry.depth + 1, MAX_SHEET_LEVEL),
				title: entry.text,
				current: index === current,
			})),
		},
	};
}

// The same sections for the web menu of the mobile browser.
export function buildTocMenuItems(
	items: Array<Object>,
	current: number,
	labels: Object,
	onChoose: (slug: string) => void,
): Array<Object>
{
	return toEntries(items).map((entry: Object, index: number) => ({
		text: entry.text,
		depth: entry.depth,
		current: index === current,
		currentLabel: labels.here,
		onClick: () => onChoose(entry.slug),
	}));
}

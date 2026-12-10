import { Dom } from 'main.core';

import { cssLength, type FitBlock } from './fit-preview-block';
import { fitPreviewCode } from './fit-preview-code';
import { fitPreviewTable } from './fit-preview-table';

const LEAD_SELECTOR = '.note-document-toc-preview__lead';
const TABLE_CLASS = 'note-document-toc-preview__table';
const CODE_CLASS = 'note-document-toc-preview__code';
const FILE_CLASS = 'note-document-toc-preview__file';
const BLOCK_SELECTOR = `.${TABLE_CLASS}, .${CODE_CLASS}, .${FILE_CLASS}`;
const CUT_CLASS = '--cut';
const PART_LINES = '--note-toc-preview-part-lines';
// The text above the first block keeps this many lines at most, fewer when the block needs them.
const LINES_ABOVE_BLOCK = 2;
// Sub-pixel positions of the parts still count as whole lines.
const LINE_SLACK = 0.01;

// A part of the lead: a text block of a line or more, or a table, code or file with what fits it into a room.
type Part = { element: HTMLElement, fit: FitBlock | null };
type Lead = { element: HTMLElement, parts: Part[], lineHeight: number };

// A file is a line of its own size: it fits whole or not at all.
function fitterOf(holder: HTMLElement): FitBlock | null
{
	if (Dom.hasClass(holder, FILE_CLASS))
	{
		return (room: number): boolean => holder.offsetHeight <= room;
	}

	return Dom.hasClass(holder, TABLE_CLASS) ? fitPreviewTable(holder) : fitPreviewCode(holder);
}

function findLead(box: HTMLElement, lineHeight: number): Lead | null
{
	const element = box.querySelector(LEAD_SELECTOR);
	if (!(element instanceof HTMLElement))
	{
		return null;
	}

	const parts = [...element.children]
		.filter((part: Element) => part instanceof HTMLElement)
		.map((part: HTMLElement): Part => {
			const holder = part.querySelector(BLOCK_SELECTOR);

			return { element: part, fit: holder instanceof HTMLElement ? fitterOf(holder) : null };
		});

	return { element, parts, lineHeight };
}

function isBlock(part: Part): boolean
{
	return part.fit !== null;
}

// The lead is the document's prose, positioned: the parts are measured on the page.
function topOf(lead: Lead, part: Part): number
{
	return part.element.getBoundingClientRect().top - lead.element.getBoundingClientRect().top;
}

function restore(lead: Lead, parts: Part[]): void
{
	parts.forEach((part: Part) => {
		Dom.removeClass(part.element, CUT_CLASS);
		Dom.style(part.element, PART_LINES, '');
		Dom.append(part.element, lead.element);
	});
}

// A text part keeps the whole lines left to it above `bottom`, with an ellipsis when its text goes on; the first
// part of the card keeps a line whatever the room. Whether the parts under it may still have room.
function fitText(lead: Lead, part: Part, bottom: number, first: boolean): boolean
{
	const top = topOf(lead, part);
	const left = Math.floor((bottom - top) / lead.lineHeight + LINE_SLACK);
	if (left < 1 && !first)
	{
		Dom.remove(part.element);

		return false;
	}

	if (part.element.offsetHeight > (left * lead.lineHeight) + LINE_SLACK)
	{
		Dom.addClass(part.element, CUT_CLASS);
		Dom.style(part.element, PART_LINES, String(Math.max(left, 1)));

		return false;
	}

	return true;
}

// The parts from the top down into the room under `bottom`; a block that does not fit ends the card above it.
function fitParts(lead: Lead, parts: Part[], bottom: number): void
{
	let room = true;
	parts.forEach((part: Part, index: number) => {
		if (!room)
		{
			Dom.remove(part.element);
		}
		else if (part.fit)
		{
			room = part.fit(bottom - topOf(lead, part));
			if (!room)
			{
				Dom.remove(part.element);
			}
		}
		else
		{
			room = fitText(lead, part, bottom, index === 0 && lead.element.firstElementChild === part.element);
		}
	});
}

// The text above the first block keeps `lines` lines or none, the block and what follows it take the rest;
// whether the block found its place.
function fitFromBlock(lead: Lead, first: number, lines: number, room: number): boolean
{
	restore(lead, lead.parts);
	const above = lead.parts.slice(0, first);
	if (lines === 0)
	{
		above.forEach((part: Part) => Dom.remove(part.element));
	}
	else
	{
		fitParts(lead, above, lines * lead.lineHeight);
	}

	const block = lead.parts[first];
	if (!block.fit?.(room - topOf(lead, block)))
	{
		return false;
	}

	fitParts(lead, lead.parts.slice(first + 1), room);

	return true;
}

/**
 * Fits what the editor drew into the lines of the card, which are the same for every section: its parts from the
 * top down as the document has them, the text in whole lines, a table or code with as many rows or lines as are
 * left to it, a file whole. The text above the first table, code or file gives it room, two lines of it at most
 * and none when the block needs that; a block that does not fit even then is left out with all under it. The card
 * ends at the first part that does not fit.
 */
export function fitPreview(box: HTMLElement): void
{
	const lineHeight = cssLength(box, '--note-toc-preview-text-line-height');
	const room = cssLength(box, '--note-toc-preview-text-lines') * lineHeight;
	const lead = findLead(box, lineHeight);
	if (!lead)
	{
		return;
	}

	const first = lead.parts.findIndex((part: Part) => isBlock(part));
	if (first === -1)
	{
		fitParts(lead, lead.parts, room);

		return;
	}

	const above = first === 0 ? 0 : Math.round(topOf(lead, lead.parts[first]) / lineHeight);
	for (let lines = Math.min(above, LINES_ABOVE_BLOCK); lines >= 0; lines--)
	{
		if (fitFromBlock(lead, first, lines, room))
		{
			return;
		}
	}

	restore(lead, lead.parts);
	lead.parts.slice(first).forEach((part: Part) => Dom.remove(part.element));
	fitParts(lead, lead.parts.slice(0, first), room);
}

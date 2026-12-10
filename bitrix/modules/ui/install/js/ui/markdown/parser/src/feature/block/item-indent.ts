import { Type } from 'main.core';
import { type ParagraphContinuation } from './continuation';
import { indentation, stripColumns, structureText, expandIndentTabs, type BlockLine } from './line';
import { listMarker, thematicBreak, interruptsParagraph, opensBlock, type ListMarker } from './syntax';

function itemLineKind(
	line: BlockLine,
	contentIndent: number,
	continuation: ParagraphContinuation,
): 'content' | 'lazy' | 'outside'
{
	if (!line.lazy && indentation(line.source.text, line.column) >= contentIndent)
	{
		return 'content';
	}

	return continuation.active && (line.lazy || !opensBlock(line.source.text)) ? 'lazy' : 'outside';
}

// the column the item content starts at; under a numbered item a nested list may move it closer to the marker
export class ItemIndent
{
	value: number;
	#nestable: ListMarker | null;

	constructor(marker: ListMarker, relaxed: boolean)
	{
		this.value = marker.contentOffset + marker.padding;
		this.#nestable = relaxed && marker.ordered ? marker : null;
	}

	kindOf(line: BlockLine, continuation: ParagraphContinuation): 'content' | 'lazy' | 'outside'
	{
		const kind = itemLineKind(expandIndentTabs(line), this.value, continuation);
		if (kind === 'content' || Type.isNull(this.#nestable) || line.lazy)
		{
			return kind;
		}
		const nested = this.#nestedIndent(line, this.#nestable, continuation);
		if (Type.isNull(nested))
		{
			return kind;
		}
		this.value = nested;
		this.#nestable = null;

		return 'content';
	}

	// a list indented by two columns or more, yet short of the item text, opens inside the item from that column
	#nestedIndent(line: BlockLine, marker: ListMarker, continuation: ParagraphContinuation): number | null
	{
		const indent = indentation(line.source.text, line.column);
		if (continuation.leafOpen || indent < marker.indent + 2 || indent >= this.value)
		{
			return null;
		}
		const text = structureText(stripColumns(line, indent));
		const nested = listMarker(text);
		// a renumbered marker continues the outer list as its next item
		const opens = !Type.isNull(nested) && !thematicBreak(text) && (!nested.ordered || nested.start === 1);

		return opens && (!continuation.active || interruptsParagraph(text)) ? indent : null;
	}
}

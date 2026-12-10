import { findRawContents } from 'ui.bbcode.parser';

// the same tag pattern the BBCode tokenizer uses, so the tags are left as they are
const TAG_REGEX = /\[(\/)?((?!\d)\w+|\*)(?=]|=|\s)(.*?)]/gs;
const TAG_OR_BLANKS_REGEX = new RegExp(`${TAG_REGEX.source}|[ \\t]+`, 'gs');
// the same line breaks the BBCode tokenizer reads
const LINE_BREAKS = new Set(['\n', '\r', '\u2028', '\u2029']);

/**
 * The BBCode scheme keeps a tab only inside [code], and the parser drops it anywhere else,
 * gluing the words around it together. A space keeps them apart. Tags stay as they are,
 * so a tab of a tag value is not touched. Indentation and trailing blanks of a line glue nothing,
 * so their tabs are left for the parser to drop, as it drops the source indentation of list items and table cells.
 */
export function replaceTabsOutsideCode(bbcode: string): string
{
	if (!bbcode.includes('\t'))
	{
		return bbcode;
	}

	const replaceTabs = (text: string): string => {
		return text.replaceAll(TAG_OR_BLANKS_REGEX, (match: string, ...args: Array<unknown>): string => {
			const offset = args.at(-2) as number;
			const isLineEdge = (
				offset === 0
				|| LINE_BREAKS.has(text[offset - 1])
				|| offset + match.length === text.length
				|| LINE_BREAKS.has(text[offset + match.length])
			);

			return match.startsWith('[') || isLineEdge ? match : match.replaceAll('\t', ' ');
		});
	};

	let result = '';
	let lastIndex = 0;
	// The tokenizer keeps these stretches raw, and they are found the way it finds them: the scheme keeps a tab
	// of a code block and makes one of inline code a space, and nothing inside is taken for a code block.
	for (const { start, end } of findRawContents(bbcode) as Array<{ start: number, end: number }>)
	{
		result += replaceTabs(bbcode.slice(lastIndex, start)) + bbcode.slice(start, end);
		lastIndex = end;
	}

	return result + replaceTabs(bbcode.slice(lastIndex));
}

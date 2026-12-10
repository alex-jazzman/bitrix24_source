// Brackets stay as they are: links and file tokens of a text file behave as in a .md file.
const INLINE_MARKUP = /[\\`*_~|]/g;
// The editor reads `++text++` as underline and `==text==` as highlight: every char of such a run is escaped.
const PAIRED_MARKUP = /\+{2,}|={2,}/g;
const LINE_START_MARKER = /^(#|-|\+|>|=|\d+[.)])/;

export function escapeMarkdownText(text: string): string
{
	return text
		.replaceAll(INLINE_MARKUP, '\\$&')
		.replaceAll(PAIRED_MARKUP, (run: string): string => run.replaceAll(/./g, '\\$&'))
	;
}

// Leading indentation is dropped, as four spaces would turn the line into a code block.
export function escapeMarkdownLine(line: string): string
{
	const escaped = escapeMarkdownText(line.trim());

	return escaped.replace(LINE_START_MARKER, (marker: string): string => {
		return /^\d/.test(marker) ? `${marker.slice(0, -1)}\\${marker.slice(-1)}` : `\\${marker}`;
	});
}

export function textToMarkdown(text: string): string
{
	const paragraphs: string[][] = [[]];
	for (const line of text.split('\n'))
	{
		if (line.trim() === '')
		{
			if (paragraphs.at(-1).length > 0)
			{
				paragraphs.push([]);
			}

			continue;
		}

		paragraphs.at(-1).push(escapeMarkdownLine(line));
	}

	return paragraphs
		.filter((lines: string[]): boolean => lines.length > 0)
		.map((lines: string[]): string => lines.join('  \n'))
		.join('\n\n')
	;
}

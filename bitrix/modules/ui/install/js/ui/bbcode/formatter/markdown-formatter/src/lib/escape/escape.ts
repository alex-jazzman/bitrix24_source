export function normalizeLines(value: string): string
{
	return value.replaceAll(/\r\n?/g, '\n');
}

/**
 * Which brackets text escapes: the text of a link needs both to stay balanced, while elsewhere only an opening
 * bracket starts markup, and only where a link, a definition or a task could follow it.
 */
export type Brackets = 'label' | 'opening' | 'none';

const escapedBrackets: Record<Brackets, string> = { label: '[]', opening: '[', none: '' };

export function* escapeText(
	value: string,
	previousText = '',
	escapePunctuation = true,
	brackets: Brackets = 'label',
): Generator<string>
{
	const lineStart = previousText === '' || previousText.endsWith('\n');
	const setext = lineStart && /^=+[\t ]*$/.test(value);
	const heading = lineStart && /^#{1,6}(?=[\t ]|$)/.test(value);
	const ordinalDelimiter = lineStart
		? value.match(/^\d+[).](?=[\t ]|$)/)?.[0].length : undefined
	;
	const unorderedMarker = lineStart && /^[*+-](?=[\t ]|$)/.test(value);
	// A line of nothing but dashes underlines a setext heading or breaks the text, whatever their count,
	// and with colons it becomes the delimiter row of a table.
	const dashLine = lineStart && value.includes('-') && /^[\t :-]*$/.test(value);
	const imageMarker = lineStart && value.startsWith('![');
	let offset = 0;
	for (const character of value)
	{
		offset += character.length;
		switch (character)
		{
			case '<': yield '&lt;'; break;
			case '>': yield '&gt;'; break;
			case '&': yield '&amp;'; break;
			// Only a tab that indents the line needs a reference.
			case '\t': yield lineStart && offset === 1 ? '&#9;' : '\t'; break;
			default:
				// Only Markdown punctuation or a line marker needs escaping in plain text.
				yield (escapePunctuation
					&& (/[*\\_`{|}~]/.test(character) || escapedBrackets[brackets].includes(character)))
					|| (character === '-' && (unorderedMarker || dashLine))
					|| (character === '+' && unorderedMarker)
					|| (character === '!' && offset === 1 && imageMarker)
					|| (character === '#' && offset === 1 && heading)
					|| (offset === ordinalDelimiter)
					|| (character === '=' && setext)
					? `\\${character}` : character
				;
		}
	}
}

/**
 * An ATX heading drops a closing run of hashes, which is a run at the end after a blank or the whole text,
 * so the run is escaped to stay text. A leading run of up to six hashes before a blank escapeText escapes.
 */
export function escapeHeadingText(value: string): string
{
	return value.replace(/(?:^|(?<=[\t ]))#+$/, '\\$&');
}

/** A fence of backticks one longer than any run of them in the value, and at least `length` long. */
export function backtickFence(value: string, length: number = 1): string
{
	let longestRun = length - 1;
	for (const [run] of value.matchAll(/`+/g))
	{
		longestRun = Math.max(longestRun, run.length);
	}

	return '`'.repeat(longestRun + 1);
}

/**
 * A code span shows its content as is, so the fence is one backtick longer than any run inside. A space
 * pads a backtick at an edge, and content with a space on both edges, which CommonMark would strip.
 */
export function codeSpan(value: string): string
{
	const fence = backtickFence(value);
	const padded = value.startsWith('`') || value.endsWith('`')
		|| (value.startsWith(' ') && value.endsWith(' ') && !/^ +$/.test(value));
	const padding = padded ? ' ' : '';

	return `${fence}${padding}${value}${padding}${fence}`;
}

export function endsWithMark(text: string): boolean
{
	if (!text.endsWith('!'))
	{
		return false;
	}

	// An even count of backslashes before the mark leaves it unescaped.
	let start = text.length - 1;
	while (start > 0 && text[start - 1] === '\\')
	{
		start--;
	}

	return (text.length - 1 - start) % 2 === 0;
}

export function* escapeHtmlText(value: string): Generator<string>
{
	for (const character of value)
	{
		switch (character)
		{
			case '&': yield '&amp;'; break;
			case '<': yield '&lt;'; break;
			case '>': yield '&gt;'; break;
			case '\n': yield '&#10;'; break;
			case '\r': yield '&#13;'; break;
			default: yield character;
		}
	}
}

export function* escapeHtmlAttribute(value: string): Generator<string>
{
	for (const part of escapeHtmlText(value))
	{
		yield part === '"' ? '&quot;' : part;
	}
}

export function* escapeDestination(value: string): Generator<string>
{
	for (const character of value)
	{
		switch (character)
		{
			case '&': yield '&amp;'; break;
			case ' ': yield '&#32;'; break;
			case '<': yield '&lt;'; break;
			case '>': yield '&gt;'; break;
			default: yield /[()|]/.test(character) ? `\\${character}` : character;
		}
	}
}

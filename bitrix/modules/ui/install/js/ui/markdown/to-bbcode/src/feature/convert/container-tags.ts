// HTML containers a blank line may split into several blocks, mapped to the plan each becomes;
// a table section becomes none and only carries its rows, a summary becomes the title of its spoiler,
// and a layout wrapper becomes none and leaves its body where it stands.
export const splitContainerPlans: Readonly<Record<string, string | null>> = {
	details: 'spoiler',
	summary: null,
	blockquote: 'quote',
	table: 'table',
	thead: null,
	tbody: null,
	tr: 'tr',
	td: 'td',
	th: 'th',
	div: null,
	center: null,
	p: null,
};
const splitContainers = Object.keys(splitContainerPlans).join('|');
export const splitContainerMarkers = new RegExp(`<(?:${splitContainers})[\\s>]|</(?:${splitContainers})\\s*>`, 'gi');
// Text the browser never reads as tags: a container tag written there is not markup.
export const opaqueMarkup = new RegExp([
	String.raw`<!--[\s\S]*?(?:-->|$)`,
	String.raw`<\?[\s\S]*?(?:>|$)`,
	String.raw`<!\[CDATA\[[\s\S]*?(?:]]>|$)`,
	String.raw`<(script|style|textarea)[\s>][\s\S]*?(?:<\/\1\s*>|$)`,
].join('|'), 'gi');

export type SplitContainerTag = {
	readonly tag: string;
	readonly close: boolean;
};

export function readSplitContainerTags(text: string): SplitContainerTag[]
{
	const markup = text.replaceAll(opaqueMarkup, (match) => ' '.repeat(match.length));
	const tags: SplitContainerTag[] = [];
	for (const match of markup.matchAll(splitContainerMarkers))
	{
		const close = match[0].startsWith('</');
		tags.push({ tag: match[0].replaceAll(/[^a-z]/gi, '').toLowerCase(), close });
	}

	return tags;
}

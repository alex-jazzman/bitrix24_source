export const EXCERPT_KINDS = Object.freeze([
	'h1', 'h2', 'h3', 'p', 'li', 'ol', 'todo', 'done', 'quote', 'callout', 'code', 'table', 'image', 'diagram', 'hr',
]);

const KINDS = new Set(EXCERPT_KINDS);
const BARE_KINDS = new Set(['image', 'diagram', 'hr']);

/**
 * The opening blocks of a text as the server sends them for a small page of it: a line per block, its
 * kind, a space and its text (for a picture, the id of its file). A line of an unknown kind is read as a
 * paragraph whole.
 *
 * @param {string} excerpt
 * @returns {Array<{kind: string, text: string, cells: string[]}>}
 */
export function parseExcerpt(excerpt)
{
	return String(excerpt ?? '').split('\n').map((line) => readLine(line)).filter(Boolean);
}

function readLine(line)
{
	const space = line.indexOf(' ');
	const head = space === -1 ? line : line.slice(0, space);
	if (!KINDS.has(head))
	{
		const text = line.trim();

		return text === '' ? null : { kind: 'p', text, cells: [] };
	}

	const text = space === -1 ? '' : line.slice(space + 1).trim();
	if (text === '' && !BARE_KINDS.has(head))
	{
		return null;
	}

	return head === 'table'
		? { kind: head, text: '', cells: text.split('\t') }
		: { kind: head, text, cells: [] }
	;
}

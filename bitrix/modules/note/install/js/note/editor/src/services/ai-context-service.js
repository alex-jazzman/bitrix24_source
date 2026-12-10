import { computeHeadingEntries } from '../utils/heading-slug';

/**
 * Request context for the AI shell: port `collectContext` of `note.ai-copilot`.
 *
 * The shape mirrors CopilotRequestContext of that extension instead of importing it: the adapter
 * is loaded lazily and must stay out of the editor's dependencies.
 */
type AiContext = {
	selectedText: string,
	context: string,
};

// Collected text plus the offset the caret maps to inside it: truncateAround has to know which part
// of a too-long text to keep.
type CollectedText = {
	text: string,
	cursorOffset: number,
};

type PositionRange = {
	from: number,
	to: number,
};

/**
 * Budget for both fields together, `selectedText` served first.
 *
 * Ours, not the provider's: neither the shell nor the engine reports a request length limit, so
 * there is no server number to stay under. It lives here alone, because the value moves together
 * with the models and a second copy would never be found.
 */
export const MAX_CONTEXT_CHARS = 8000;

// Version-diff tagging: the previous version's text is spliced into the model itself
// (extensions/version-diff.js), so this mark is the only thing telling it apart from current text.
// The other service layers need no filter of their own: attachments, uploads and mentions are atoms
// with no text content, and collaboration carets and remote outlines live in decorations rather than
// in the document, so a walk that collects text alone leaves all of them out by construction.
const SERVICE_MARKS: Set<string> = new Set(['diffChange']);

/**
 * Text of one document range, text blocks joined by a newline, with the offset `cursorPos` maps to.
 */
function collectText(doc: Object, from: number, to: number, cursorPos: number): CollectedText
{
	const parts = [];
	let length = 0;
	let cursorOffset = -1;

	const append = (chunk: string): void => {
		parts.push(chunk);
		length += chunk.length;
	};

	doc.nodesBetween(from, to, (node, pos) => {
		if (node.isText)
		{
			if (node.marks.some((mark) => SERVICE_MARKS.has(mark.type.name)))
			{
				return false;
			}

			const start = Math.max(from, pos);
			const end = Math.min(to, pos + node.nodeSize);
			if (cursorOffset < 0 && cursorPos <= end)
			{
				cursorOffset = length + Math.max(0, cursorPos - start);
			}
			append(node.text.slice(start - pos, end - pos));

			return false;
		}

		if (node.isTextblock && length > 0)
		{
			append('\n');
		}

		if (cursorOffset < 0 && pos >= cursorPos)
		{
			cursorOffset = length;
		}

		// A leaf with no text of its own, but dropping it silently would glue two lines into one word.
		if (node.type.name === 'hardBreak')
		{
			append('\n');
		}

		return true;
	});

	return { text: parts.join(''), cursorOffset: cursorOffset < 0 ? length : cursorOffset };
}

/**
 * Range of the section the cursor sits in: from the nearest heading at or above it down to the next
 * heading of the same or a shallower level. Returns null in a document with no heading above the
 * cursor: there is no section to take, and the caller falls back to a window.
 *
 * Section bounds follow the collapse mechanic of the module (extensions/heading-anchor-plugin.js):
 * only a same-container sibling cuts a section short, and a `plain` heading (inside a table,
 * blockquote or callout) neither opens a section nor closes one, since its container is a single
 * block of the section around it. A deeper heading stays inside, which is what makes the section a
 * section and not just the run of blocks up to the next heading of any level.
 */
function resolveSectionRange(doc: Object, cursorPos: number): PositionRange | null
{
	const entries = computeHeadingEntries(doc).filter((entry) => !entry.plain);

	let index = -1;
	while (index + 1 < entries.length && entries[index + 1].pos <= cursorPos)
	{
		index += 1;
	}

	if (index < 0)
	{
		return null;
	}

	const heading = entries[index];
	const next = entries
		.slice(index + 1)
		.find((entry) => entry.containerKey === heading.containerKey && entry.level <= heading.level);

	return { from: heading.pos, to: next ? next.pos : heading.containerEnd };
}

/**
 * The section around the cursor, or a window around the cursor when the document has no heading
 * above it.
 *
 * Position bounds also cap the walk over a huge section: the text of a range is never longer than
 * the range itself in positions, so nothing that could survive MAX_CONTEXT_CHARS lies outside them.
 */
function collectSection(doc: Object, cursorPos: number): CollectedText
{
	const section = resolveSectionRange(doc, cursorPos);
	const from = Math.max(section === null ? 0 : section.from, cursorPos - MAX_CONTEXT_CHARS);
	const to = Math.min(section === null ? doc.content.size : section.to, cursorPos + MAX_CONTEXT_CHARS);

	return collectText(doc, from, to, cursorPos);
}

// Keeps the beginning, drops the tail beyond the limit.
function truncate(text: string): string
{
	return text.length <= MAX_CONTEXT_CHARS ? text : text.slice(0, MAX_CONTEXT_CHARS);
}

// Keeps a window centred on `offset`, drops both tails: what stands near the cursor matters more
// than what stands far from it, so a long text loses its edges and not its middle.
function truncateAround(text: string, offset: number, limit: number): string
{
	if (limit <= 0)
	{
		return '';
	}

	if (text.length <= limit)
	{
		return text;
	}

	const start = Math.min(Math.max(0, offset - Math.floor(limit / 2)), text.length - limit);

	return text.slice(start, start + limit);
}

/**
 * What to rework and what to take into account, collected once, at the moment the dialog opens.
 *
 * The section is collected whether or not there is a selection: a fragment handed over without its
 * heading and neighbouring blocks is not enough to rework it. The selected fragment is not cut out
 * of the section either: it stays in place, because a context torn in the middle reads worse than
 * a fragment repeated in a field of its own.
 */
export function collectAiContext(editor: Object | null): AiContext
{
	const state = editor?.state;
	if (!state)
	{
		return { selectedText: '', context: '' };
	}

	const { doc, selection } = state;
	const cursorPos = selection.from;

	// Bounded the same way the section walk is (see collectSection): the text of a range is never
	// longer than the range itself in positions, so nothing that could survive the limit lies past
	// it. Without the bound, selecting the whole document builds the whole document as one string
	// and then throws all but the first MAX_CONTEXT_CHARS of it away.
	const selectedTo = Math.min(selection.to, selection.from + MAX_CONTEXT_CHARS);
	const selectedText = selection.empty
		? ''
		: truncate(collectText(doc, selection.from, selectedTo, cursorPos).text.trim());

	const section = collectSection(doc, cursorPos);
	const context = truncateAround(
		section.text,
		section.cursorOffset,
		MAX_CONTEXT_CHARS - selectedText.length,
	).trim();

	return { selectedText, context };
}

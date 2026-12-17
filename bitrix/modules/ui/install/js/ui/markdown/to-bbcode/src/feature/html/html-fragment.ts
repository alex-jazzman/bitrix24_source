import { Type } from 'main.core';
import { CELL_SPAN_REGEX, CODE_LANGUAGE_REGEX, IMAGE_SIZE_REGEX } from 'ui.bbcode.parser';

import { type NodePlan } from '../../model/result/result';
import { isBlockPlan, tableLines } from '../build/build';
import { imagePlans, type ImageContext } from '../image/image';

export type HtmlFragmentContext = ImageContext & {
	readonly literal: (value: string) => NodePlan[];
	// a details the editor cannot hold is unwrapped, and a paste of its content no longer shows its tags
	readonly unwrapped: () => void;
};

// A summary that stands in a fragment of its own reaches the details it titles as this plan.
export const SUMMARY_PLAN = '#summary';

// The source is where a node the DOM keeps only as a comment takes its spelling back from.
type FragmentContext = HtmlFragmentContext & {
	readonly source: string;
	// The texts of the comment nodes that the source spells as a comment; read once, on the first of them.
	readonly spelledComments: () => ReadonlySet<string>;
	// The processing instructions of the source by what the parser reads out of them; read once as well.
	readonly instructions: () => InstructionSpellings;
};

type InstructionSpellings = {
	readonly values: readonly string[];
	// The index of the first instruction whose name runs straight into its data, by the two joined.
	readonly joined: ReadonlyMap<string, number>;
	// The same for a name and data with whitespace between them, by the two with a line feed between.
	readonly spaced: ReadonlyMap<string, number>;
};

const supportedElements = new Set([
	'table', 'thead', 'tbody', 'tr', 'th', 'td', 'p', 'br', 'strong', 'b', 'em', 'i', 'del', 's', 'ins', 'u',
	'code', 'pre', 'blockquote', 'img', 'details', 'summary',
]);
const allowedAttributes: Readonly<Record<string, readonly string[]>> = {
	img: ['src', 'alt', 'title', 'width', 'height'],
	td: ['colspan', 'rowspan'],
	th: ['colspan', 'rowspan'],
};
const transparentElements = new Set(['thead', 'tbody', 'summary']);
const hiddenTextElements = new Set(['script', 'style', 'textarea']);
// Only these collapse in HTML text: a no-break space is content.
const htmlWhitespace = /[\t\n\f\r ]+/g;
// A line of HTML text ends at these, and the spaces at its edges are not shown.
const lineBoundaries = new Set([
	'table', 'thead', 'tbody', 'tr', 'th', 'td', 'p', 'blockquote', 'details', 'summary', 'pre', 'br',
]);
// Whitespace between these is layout, not text, and a cell keeps its content inline.
const tableLayoutParents = new Set(['table', 'thead', 'tbody', 'tr']);
const tableCells = new Set(['td', 'th']);
const inlineElements: Readonly<Record<string, string>> = {
	strong: 'b',
	b: 'b',
	em: 'i',
	i: 'i',
	del: 's',
	s: 's',
	ins: 'u',
	u: 'u',
};
// Outside these parents the browser treats a table tag as a parse error, so the fragment has to stay literal.
const tableParents: Readonly<Record<string, readonly string[]>> = {
	thead: ['table'],
	tbody: ['table'],
	tr: ['table', 'thead', 'tbody'],
	th: ['tr'],
	td: ['tr'],
};
const blockElements: Readonly<Record<string, string>> = {
	table: 'table',
	tr: 'tr',
	th: 'th',
	td: 'td',
	p: 'p',
	blockquote: 'quote',
};

// The parent is the element the fragment was cut from: without it a cell tag is a parse error.
export function convertHtmlFragment(
	source: string,
	parent: string | null,
	context: HtmlFragmentContext,
): NodePlan[]
{
	// Without a DOM, in a worker or a server render, the fragment stays text.
	if (Type.isUndefined(globalThis.document))
	{
		context.loss('literal-fallback');

		return context.text(source);
	}

	// A fragment parsed as a document body loses table tags placed outside a table: the template keeps them.
	const template = document.createElement('template');
	template.innerHTML = source;
	new WhitespaceCollapser().collapse(template.content);
	const nodes = [...template.content.childNodes];
	let spelled: ReadonlySet<string> | null = null;
	let instructions: InstructionSpellings | null = null;
	const fragment = {
		...context,
		source,
		spelledComments: (): ReadonlySet<string> => {
			spelled ??= spelledComments(template.content, source);

			return spelled;
		},
		instructions: (): InstructionSpellings => {
			instructions ??= instructionSpellings(source);

			return instructions;
		},
	};
	const kept = nodes.filter((node) => !isLayoutBesideBlock(node));
	const plans = parent === 'details' && !context.supportedTags.has('spoiler')
		? unwrappedDetailsBody(kept, fragment)
		: kept.flatMap((node) => (parent === 'details' && isSummary(node)
			? [summaryPlan(node, fragment)]
			: convertNode(node, fragment, parent)))
	;
	// An element that converted to nothing has reported its loss already, and its markup is not text either.
	if (plans.length === 0 && source.length > 0 && !nodes.some((node) => Type.isElementNode(node)))
	{
		context.loss('literal-fallback');

		// the line breaks after the block are layout of the source
		return [context.plan('p', context.text(source.replace(/\n+$/, '')))];
	}

	return plans;
}

function isBlank(value: string): boolean
{
	return /^[\t\n\f\r ]*$/.test(value);
}

// Whitespace collapses as the browser shows it: line breaks and indentation of the source are layout.
class WhitespaceCollapser
{
	#lastText: Text | null = null;
	#atLineStart = true;

	collapse(root: Node): void
	{
		this.#collapseChildren(root);
		this.#endLine();
	}

	#collapseChildren(parent: Node): void
	{
		// Walked by the sibling links: a change of a text node makes WebKit count a live childNodes list
		// from its start again, so a cell of thousands of paragraphs took a square of their number
		for (let node = parent.firstChild; !Type.isNull(node); node = node.nextSibling)
		{
			if (Type.isTextNode(node))
			{
				const value = node.data.replaceAll(htmlWhitespace, ' ');
				const edge = this.#atLineStart || this.#lastText?.data.endsWith(' ');
				node.data = edge ? value.replace(/^ /, '') : value;
				if (node.data.length > 0)
				{
					this.#lastText = node;
					this.#atLineStart = false;
				}
				continue;
			}

			if (Type.isElementNode(node))
			{
				this.#collapseElement(node);
			}
		}
	}

	#collapseElement(element: Element): void
	{
		const name = element.localName.toLowerCase();
		// a picture is content of the line, as a word is
		if (name === 'img')
		{
			this.#lastText = null;
			this.#atLineStart = false;

			return;
		}
		const boundary = lineBoundaries.has(name);
		if (boundary)
		{
			this.#endLine();
		}

		if (name !== 'pre' && !hiddenTextElements.has(name))
		{
			this.#collapseChildren(element);
		}

		if (boundary)
		{
			this.#endLine();
		}
	}

	#endLine(): void
	{
		if (this.#lastText?.data.endsWith(' '))
		{
			this.#lastText.data = this.#lastText.data.slice(0, -1);
		}
		this.#lastText = null;
		this.#atLineStart = true;
	}
}

function isBlockElement(node: Node | null): boolean
{
	return !Type.isNull(node) && Type.isElementNode(node) && Object.hasOwn(blockElements, node.localName.toLowerCase());
}

// Whitespace next to a block is layout of the source tags.
function isLayoutBesideBlock(node: Node): boolean
{
	return Type.isTextNode(node) && isBlank(node.textContent ?? '')
		&& (isBlockElement(node.previousSibling) || isBlockElement(node.nextSibling))
	;
}

function convertNode(node: Node, context: FragmentContext, parentTag: string | null): NodePlan[]
{
	if (Type.isTextNode(node))
	{
		if (isBlank(node.textContent ?? '') && tableLayoutParents.has(parentTag ?? ''))
		{
			return [];
		}

		return context.text(node.textContent ?? '');
	}

	if (node.nodeType === Node.PROCESSING_INSTRUCTION_NODE)
	{
		context.loss('literal-fallback');

		return context.text(processingInstructionSpelling(node, context.instructions()));
	}

	// CDATA sections and processing instructions can also arrive as comments.
	if (node.nodeType === Node.COMMENT_NODE)
	{
		context.loss('literal-fallback');

		return context.text(commentSpelling(node.textContent ?? '', context.spelledComments()));
	}

	if (node.nodeType === Node.PROCESSING_INSTRUCTION_NODE)
	{
		context.loss('literal-fallback');

		return context.text(new XMLSerializer().serializeToString(node));
	}

	if (!Type.isElementNode(node))
	{
		context.loss('literal-fallback');

		return context.text(node.textContent ?? '');
	}

	return convertElement(node, context, parentTag);
}

// The first instruction of the source that reads as the node does: its name, whitespace or none, its data.
function processingInstructionSpelling(node: Node, spellings: InstructionSpellings): string
{
	const name = node.nodeName;
	const data = node.textContent ?? '';
	// data never opens with whitespace: the parser leaves it between the name and the data
	const found = /^[\t\n\f\r ]/.test(data)
		? []
		: [spellings.joined.get(`${name}${data}`), spellings.spaced.get(`${name}\n${data}`)]
			.filter((index) => !Type.isUndefined(index))
	;

	return found.length > 0 ? spellings.values[Math.min(...found)] : `<?${name} ${data}?>`;
}

// The source is read once for all its instructions: matched against the source node by node,
// the same costs a square of their number.
function instructionSpellings(source: string): InstructionSpellings
{
	const values: string[] = [];
	const joined = new Map<string, number>();
	const spaced = new Map<string, number>();
	for (let start = source.indexOf('<?'); start !== -1;)
	{
		const end = source.indexOf('?>', start + 2);
		if (end === -1)
		{
			break;
		}

		const body = source.slice(start + 2, end);
		const index = values.push(source.slice(start, end + 2)) - 1;
		if (!joined.has(body))
		{
			joined.set(body, index);
		}

		// a name holds no whitespace, so the first run of it is where the name ends
		const space = /[\t\n\f\r ]+/.exec(body);
		const key = space ? `${body.slice(0, space.index)}\n${body.slice(space.index + space[0].length)}` : null;
		if (!Type.isNull(key) && !spaced.has(key))
		{
			spaced.set(key, index);
		}

		start = source.indexOf('<?', end + 2);
	}

	return { values, joined, spaced };
}

// A processing instruction or a CDATA section arrives as a comment and takes back its own spelling.
function commentSpelling(data: string, spelled: ReadonlySet<string>): string
{
	if (spelled.has(data))
	{
		return `<!--${data}-->`;
	}

	return data.startsWith('?') ? `<${data}>` : `<!${data}>`;
}

// The texts of the comment nodes of a fragment whose spelling as a comment stands anywhere in its source.
// The source is read once for all of them: asked of the source node by node, the same costs a square
// of their number. A comment text holds no "-->", so the spelling can only run from a "<!--"
// to the first "-->" after it.
function spelledComments(root: Node, source: string): ReadonlySet<string>
{
	const texts = new Set<string>();
	const lengths = new Set<number>();
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
	for (let node = walker.nextNode(); !Type.isNull(node); node = walker.nextNode())
	{
		const text = node.textContent ?? '';
		texts.add(text);
		lengths.add(text.length);
	}

	const spelled = new Set<string>();
	let end = -1;
	for (let opening = source.indexOf('<!--'); opening !== -1; opening = source.indexOf('<!--', opening + 1))
	{
		const start = opening + 4;
		if (end < start)
		{
			end = source.indexOf('-->', start);
			if (end === -1)
			{
				break;
			}
		}

		// The length is compared first: the texts of nested openings overlap, and cutting each of them out
		// to look it up would cost a square again
		if (lengths.has(end - start))
		{
			const text = source.slice(start, end);
			if (texts.has(text))
			{
				spelled.add(text);
			}
		}
	}

	return spelled;
}

function convertElement(element: Element, context: FragmentContext, parentTag: string | null): NodePlan[]
{
	const name = element.localName.toLowerCase();
	const isTableCell = tableCells.has(parentTag ?? '');
	if (!supportedElements.has(name))
	{
		context.loss('literal-fallback');

		return convertUnsupportedElement(name, element, context, parentTag);
	}

	const attributes = allowedAttributes[name] ?? [];
	for (const attribute of element.attributes)
	{
		if (!attributes.includes(attribute.name.toLowerCase()))
		{
			context.loss('metadata-dropped');
		}
	}

	const special = convertSpecialElement(name, element, context, parentTag);
	if (!Type.isNull(special))
	{
		return special;
	}

	if (transparentElements.has(name))
	{
		return [...element.childNodes].flatMap((child) => convertNode(child, context, name));
	}

	const tag = inlineElements[name] ?? blockElements[name];
	if (!context.supportedTags.has(tag))
	{
		return convertWithoutTag(name, element, context, parentTag);
	}

	const spans = cellSpans(name, element, context);
	const content = tableCells.has(name)
		? cellContent(element, context)
		: [...element.childNodes].flatMap((child) => convertNode(child, context, name))
	;
	const children = name === 'p' ? withoutClosingBreak(content) : content;
	if (name === 'p' && isTableCell && isOnlyContent(element))
	{
		return children;
	}

	return [context.plan(tag, children, '', spans)];
}

// An element the editor has no tag for gives way to its content, as the same Markdown construct does.
function convertWithoutTag(
	name: string,
	element: Element,
	context: FragmentContext,
	parentTag: string | null,
): NodePlan[]
{
	const inline = tableCells.has(parentTag ?? '') || Object.hasOwn(inlineElements, parentTag ?? '');
	if (name === 'table' || name === 'tr')
	{
		context.loss('structure-simplified');
		const rows = (name === 'table' ? tableRows(element) : [element]).map(
			(row) => childElements(row, tableCells).map((cell) => cellContent(cell, context)),
		);
		const lines = tableLines(rows, () => [context.plan('#linebreak')], context.text);

		return inline ? lines : asBlocks(lines, context);
	}

	if (tableCells.has(name))
	{
		context.loss('structure-simplified');

		return cellContent(element, context);
	}

	if (Object.hasOwn(inlineElements, name) || name === 'blockquote')
	{
		context.loss('formatting-dropped');
		const children = [...element.childNodes].flatMap((child) => convertNode(child, context, name));

		return name === 'blockquote' && !inline ? asBlocks(children, context) : children;
	}
	context.loss('literal-fallback');

	return context.text(element.outerHTML);
}

function childElements(parent: Element, names: ReadonlySet<string>): Element[]
{
	return [...parent.children].filter((child) => names.has(child.localName.toLowerCase()));
}

function tableRows(table: Element): Element[]
{
	return childElements(table, new Set(['tr', 'thead', 'tbody'])).flatMap(
		(child) => (child.localName.toLowerCase() === 'tr' ? [child] : childElements(child, new Set(['tr']))),
	);
}

function cellContent(cell: Element, context: FragmentContext): NodePlan[]
{
	const name = cell.localName.toLowerCase();

	return withoutClosingBreak([...cell.childNodes]
		.filter((child) => !isLayoutBesideBlock(child))
		.flatMap((child) => convertNode(child, context, name)));
}

// A br that ends a block shows nothing, and the editor drops it from HTML it imports.
export function withoutClosingBreak(plans: NodePlan[]): NodePlan[]
{
	return plans.at(-1)?.name === '#linebreak' ? plans.slice(0, -1) : plans;
}

// A cell of one paragraph is inline content; several paragraphs are blocks, and unwrapped they would run together.
function isOnlyContent(element: Element): boolean
{
	return areBlank(element.previousSibling, (node) => node.previousSibling)
		&& areBlank(element.nextSibling, (node) => node.nextSibling)
	;
}

// The walk stops at the first sibling with content, which in a cell of paragraphs is the next paragraph.
function areBlank(first: Node | null, next: (node: Node) => Node | null): boolean
{
	for (let sibling = first; !Type.isNull(sibling); sibling = next(sibling))
	{
		if (!Type.isTextNode(sibling) || !isBlank(sibling.textContent ?? ''))
		{
			return false;
		}
	}

	return true;
}

function cellSpans(name: string, element: Element, context: FragmentContext): Record<string, string>
{
	if (!tableCells.has(name))
	{
		return {};
	}
	const spans: Record<string, string> = {};
	for (const attribute of allowedAttributes[name] ?? [])
	{
		const value = element.getAttribute(attribute);
		if (Type.isNull(value))
		{
			continue;
		}

		if (!CELL_SPAN_REGEX.test(value))
		{
			context.loss('metadata-dropped');
		}
		else if (Number(value) > 1)
		{
			spans[attribute] = value;
			context.loss('structure-simplified');
		}
	}

	return spans;
}

type CellPlanFactory = (name: string) => NodePlan;
type CoveredSlot = { rows: number; name: string };

// The server renders only a bare [td] and [th]: a merged cell keeps its first slot, and empty cells fill the rest.
export function expandCellSpans(plans: readonly NodePlan[], plan: CellPlanFactory): NodePlan[]
{
	return plans.map((node) => expandPlan(node, plan));
}

function expandPlan(node: NodePlan, plan: CellPlanFactory): NodePlan
{
	if (node.name === 'table')
	{
		return { ...node, children: expandRows(node.children, plan) };
	}

	return {
		...node,
		attributes: tableCells.has(node.name) ? {} : node.attributes,
		children: expandCellSpans(node.children, plan),
	};
}

function expandRows(rows: readonly NodePlan[], plan: CellPlanFactory): NodePlan[]
{
	const covered: Array<CoveredSlot | undefined> = [];

	return rows.map((row) => {
		if (row.name !== 'tr')
		{
			return expandPlan(row, plan);
		}
		const cells: NodePlan[] = [];
		let column = 0;
		const fillCovered = (last: number): void => {
			for (; column <= last; column++)
			{
				const slot = covered[column];
				if (slot === undefined || slot.rows === 0)
				{
					cells.push(plan('td'));
					continue;
				}
				slot.rows -= 1;
				cells.push(plan(slot.name));
			}
		};

		for (const cell of row.children)
		{
			if (!tableCells.has(cell.name))
			{
				cells.push(expandPlan(cell, plan));
				continue;
			}
			fillCovered(firstFreeColumn(covered, column) - 1);
			const colSpan = Number(cell.attributes.colspan ?? 1);
			const rowSpan = Number(cell.attributes.rowspan ?? 1);
			cells.push(expandPlan(cell, plan));
			for (let offset = 0; offset < colSpan; offset++)
			{
				if (offset > 0)
				{
					cells.push(plan(cell.name));
				}
				covered[column] = { rows: rowSpan - 1, name: cell.name };
				column += 1;
			}
		}
		fillCovered(lastCoveredColumn(covered, column));

		return { ...row, children: cells };
	});
}

function firstFreeColumn(covered: ReadonlyArray<CoveredSlot | undefined>, from: number): number
{
	let column = from;
	while ((covered[column]?.rows ?? 0) > 0)
	{
		column += 1;
	}

	return column;
}

function lastCoveredColumn(covered: ReadonlyArray<CoveredSlot | undefined>, from: number): number
{
	let column = covered.length - 1;
	while (column >= from && (covered[column]?.rows ?? 0) === 0)
	{
		column -= 1;
	}

	return column;
}

// A hidden element keeps only its text, as a paragraph unless it stands inside a formatting tag.
function convertUnsupportedElement(
	name: string,
	element: Element,
	context: FragmentContext,
	parentTag: string | null,
): NodePlan[]
{
	if (!hiddenTextElements.has(name))
	{
		return context.text(element.outerHTML);
	}
	const text = context.text(`<${name}>${element.textContent ?? ''}</${name}>`);

	return inlineElements[parentTag ?? ''] === undefined ? [context.plan('p', text)] : text;
}

function convertSpecialElement(
	name: string,
	element: Element,
	context: FragmentContext,
	parentTag: string | null,
): NodePlan[] | null
{
	const parents = tableParents[name];
	if (parents !== undefined && !parents.includes(parentTag ?? ''))
	{
		context.loss('literal-fallback');

		return context.text(element.outerHTML);
	}

	if (name === 'br')
	{
		return [context.plan('#linebreak')];
	}

	if (name === 'img')
	{
		return convertImage(element, context);
	}

	if (name === 'pre')
	{
		return convertPre(element, context, parentTag);
	}

	if (name === 'code')
	{
		context.loss('literal-fallback');

		return context.literal(element.textContent ?? '');
	}

	if (name === 'details')
	{
		return convertDetails(element, context);
	}

	return null;
}

// The language travels on a lone code element, the way renderers write a fenced block.
function convertPre(element: Element, context: FragmentContext, parentTag: string | null): NodePlan[]
{
	const code = loneCode(element);
	const language = Type.isNull(code) ? '' : languageOf(code, context);
	// the browser shows no line after the last line ending, as a fenced block has none
	const value = preformattedText(code ?? element, context).replace(/\n$/, '');
	if (!context.supportedTags.has('code') || tableCells.has(parentTag ?? ''))
	{
		context.loss('literal-fallback');

		return context.literal(value);
	}

	return [context.plan('code', context.text(value), language)];
}

function loneCode(element: Element): Element | null
{
	const [only, ...rest] = element.childNodes;
	const isCode = only !== undefined && Type.isElementNode(only) && only.localName.toLowerCase() === 'code';

	return rest.length === 0 && isCode ? only : null;
}

function languageOf(code: Element, context: FragmentContext): string
{
	const classes = code.getAttribute('class');
	const language = classes?.startsWith('language-') ? classes.slice('language-'.length) : '';
	const known = CODE_LANGUAGE_REGEX.test(language);
	if (code.attributes.length > (known ? 1 : 0))
	{
		context.loss('metadata-dropped');
	}

	return known ? language : '';
}

function preformattedText(element: Element, context: FragmentContext): string
{
	let text = '';
	for (const node of element.childNodes)
	{
		if (Type.isTextNode(node))
		{
			text += node.textContent ?? '';
			continue;
		}
		const name = Type.isElementNode(node) ? node.localName.toLowerCase() : '';
		if (name === 'br')
		{
			text += '\n';
			continue;
		}
		context.loss('formatting-dropped');
		if (Type.isElementNode(node) && !hiddenTextElements.has(name))
		{
			text += preformattedText(node, context);
		}
	}

	return text;
}

function convertImage(element: Element, context: FragmentContext): NodePlan[]
{
	const attribute = (name: string): string => element.getAttribute(name) ?? '';
	const size: Record<string, string> = {};
	for (const name of ['width', 'height'])
	{
		if (!element.hasAttribute(name))
		{
			continue;
		}

		if (IMAGE_SIZE_REGEX.test(attribute(name)))
		{
			size[name] = attribute(name);
		}
		else
		{
			context.loss('metadata-dropped');
		}
	}

	return imagePlans(attribute('src'), attribute('alt'), attribute('title'), context, size);
}

// Inline content left of a block reads as a paragraph of its own, or it would run into its neighbours.
function asBlocks(children: NodePlan[], context: FragmentContext): NodePlan[]
{
	const inline = children.length > 0 && children.every((plan) => !isBlockPlan(plan.name));

	return inline && context.supportedTags.has('p') ? [context.plan('p', children)] : children;
}

function isBlankPlan(plan: NodePlan): boolean
{
	return plan.name === '#linebreak' || plan.name === '#tab'
		|| (plan.name === '#text' && isBlank(plan.value))
	;
}

// The blank edges of a spoiler are layout of the details tags; whitespace between children is kept.
function trimBlankEdges(plans: readonly NodePlan[]): NodePlan[]
{
	let start = 0;
	let end = plans.length;
	while (start < end && isBlankPlan(plans[start]))
	{
		start++;
	}

	while (end > start && isBlankPlan(plans[end - 1]))
	{
		end--;
	}

	return plans.slice(start, end);
}

const titleLayout = new Set(['#text', '#tab', 'p']);
const titleInline = new Set(['#inline', ...Object.values(inlineElements), 'url', 'img']);

/**
 * A spoiler title is one line of text as the browser shows the summary: its paragraphs are layout and part the words,
 * while a line break and any other markup are formatting the title drops.
 */
export function spoilerTitle(plans: readonly NodePlan[]): { title: string; plain: boolean }
{
	const plain = (children: readonly NodePlan[]): boolean => children.every(
		(plan) => titleLayout.has(plan.name) && plain(plan.children),
	);
	const text = (children: readonly NodePlan[]): string => children.map((plan) => {
		if (plan.name === '#text')
		{
			return plan.value;
		}

		if (plan.name === '#linebreak' || plan.name === '#tab')
		{
			return ' ';
		}

		// the address of a picture is not text of the title
		const inner = plan.name === 'img' ? '' : text(plan.children);

		return titleInline.has(plan.name) ? inner : ` ${inner} `;
	}).join('');

	return {
		title: text(plans).replaceAll(htmlWhitespace, ' ').replace(/^ /, '').replace(/ $/, ''),
		plain: plain(plans),
	};
}

function summaryTitle(summary: Element, context: FragmentContext): string
{
	if (summary.attributes.length > 0)
	{
		context.loss('metadata-dropped');
	}
	const { title, plain } = spoilerTitle(titlePlans(summary));
	if (!plain)
	{
		context.loss('formatting-dropped');
	}

	return title;
}

// The summary as plans of its shape only: its text, its line breaks, and which of its elements break a line.
function titlePlans(element: Element): NodePlan[]
{
	return [...element.childNodes].map((node) => {
		if (Type.isTextNode(node))
		{
			return { name: '#text', value: node.data, attributes: {}, children: [] };
		}
		const name = Type.isElementNode(node) ? node.localName.toLowerCase() : '';
		if (name === 'br')
		{
			return { name: '#linebreak', value: '', attributes: {}, children: [] };
		}
		const children = Type.isElementNode(node) && !hiddenTextElements.has(name) ? titlePlans(node) : [];
		const block = name === 'p' ? 'p' : '#block';

		return { name: lineBoundaries.has(name) ? block : '#inline', value: '', attributes: {}, children };
	});
}

function isSummary(node: Node): node is Element
{
	return Type.isElementNode(node) && node.localName.toLowerCase() === 'summary';
}

// The title goes with the content, which is what is left once the details already has a title.
function summaryPlan(summary: Element, context: FragmentContext): NodePlan
{
	const children = [...summary.childNodes].flatMap((child) => convertNode(child, context, 'summary'));

	return context.plan(SUMMARY_PLAN, children, summaryTitle(summary, context));
}

function convertDetails(element: Element, context: FragmentContext): NodePlan[]
{
	const summary = [...element.children].find((child) => child.localName.toLowerCase() === 'summary');
	const children = [...element.childNodes]
		.filter((child) => child !== summary)
		.flatMap((child) => convertNode(child, context, 'details'))
	;
	const title = summary === undefined ? '' : summaryTitle(summary, context);
	if (context.supportedTags.has('spoiler'))
	{
		return [context.plan('spoiler', trimBlankEdges(children), title)];
	}
	context.loss('structure-simplified');
	context.unwrapped();

	return titled(title, children, context);
}

// A details cut by blank lines has reported its loss already, and a summary in a piece of it titles what follows.
function unwrappedDetailsBody(nodes: readonly Node[], context: FragmentContext): NodePlan[]
{
	const summary = nodes.find((node) => isSummary(node));
	const children = nodes
		.filter((node) => node !== summary)
		.flatMap((node) => convertNode(node, context, 'details'))
	;

	return summary === undefined ? children : titled(summaryTitle(summary, context), children, context);
}

// The disclosure is gone, but its summary is content and reads as the heading of what follows.
function titled(title: string, children: NodePlan[], context: FragmentContext): NodePlan[]
{
	if (title.length === 0)
	{
		return children;
	}

	if (context.supportedTags.has('p'))
	{
		return [context.plan('p', context.text(title)), ...asBlocks(children, context)];
	}

	return children.length > 0
		? [...context.text(title), context.plan('#linebreak'), ...children]
		: context.text(title)
	;
}

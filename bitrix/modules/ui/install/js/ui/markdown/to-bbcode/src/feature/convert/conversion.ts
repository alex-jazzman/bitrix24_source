import { Type } from 'main.core';
import { CODE_LANGUAGE_REGEX, encodeTagValue, isAllowedUrl } from 'ui.bbcode.parser';
import {
	type MarkdownBlockNode,
	type MarkdownHeadingNode,
	type MarkdownInlineNode,
	type MarkdownSourceRange,
	type MarkdownListNode,
	type MarkdownTableNode,
} from 'ui.markdown.parser';

import { type ConversionLimits } from '../../const/limits';
import {
	type MarkdownToBBCodeInput,
	type MarkdownToBBCodeResult,
	type MarkdownToBBCodeDiagnostic,
	type DiagnosticCode,
	type NodePlan,
	type UnsupportedReason,
} from '../../model/result/result';
import { build, decodeText, fit, tableLines } from '../build/build';
import {
	convertHtmlFragment,
	expandCellSpans,
	spoilerTitle,
	SUMMARY_PLAN,
	withoutClosingBreak,
	type HtmlFragmentContext,
} from '../html/html-fragment';
import { imagePlans } from '../image/image';
import { linkify, linklessTexts } from '../linkify/linkify';
import { ConversionRefusal, validate } from '../validate/validate';
import { underlinePairs } from './underline';

// HTML containers a blank line may split into several blocks, mapped to the plan each becomes;
// a table section becomes none and only carries its rows, a summary becomes the title of its spoiler,
// and a layout wrapper becomes none and leaves its body where it stands.
const splitContainerPlans: Readonly<Record<string, string | null>> = {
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
const layoutWrappers = new Set(['div', 'center', 'p']);
const openTag = /<[a-z]+(?:\s(?:[^"'>]|"[^"]*"|'[^']*')*)?\/?>/iy;
const splitContainers = Object.keys(splitContainerPlans).join('|');
const splitContainerMarkers = new RegExp(`<(?:${splitContainers})[\\s>]|</(?:${splitContainers})\\s*>`, 'gi');
// Text the browser never reads as tags: a container tag written there is not markup.
const opaqueMarkup = new RegExp([
	String.raw`<!--[\s\S]*?(?:-->|$)`,
	String.raw`<\?[\s\S]*?(?:>|$)`,
	String.raw`<!\[CDATA\[[\s\S]*?(?:]]>|$)`,
	String.raw`<(script|style|textarea)[\s>][\s\S]*?(?:<\/\1\s*>|$)`,
].join('|'), 'gi');
// The parser has read an inline HTML node as one whole open tag already, so only its name is checked.
const voidElement = /^<(?:br|img)[\s/>]/i;
const lineBreakElement = /^<br[\s/>]/i;
const formattingTags = new Set([
	'b', 'i', 's', 'u', 'url', 'img', 'list', 'quote', 'code', 'icode', 'table', 'spoiler',
	'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
]);
// Places a heading may stand in; a list item takes none.
const headingHosts = new Set(['#root', 'quote', 'spoiler']);
const visibleValueTags = new Set(['spoiler', 'url']);
const bracketEntity = /&#9[13];/;

type ContainerMarker = {
	readonly node: number;
	readonly offset: number;
	readonly length: number;
	readonly tag: string;
	readonly close: boolean;
};

function lastOpenOf(open: readonly ContainerMarker[], tag: string): number
{
	for (let position = open.length - 1; position >= 0; position--)
	{
		if (open[position].tag === tag)
		{
			return position;
		}
	}

	return -1;
}

// An unwrapped container has no plan: its body goes where its content went.
function lastContainerOf(plans: readonly NodePlan[], from: number, tag: string): number
{
	for (let index = plans.length - 1; index >= from; index--)
	{
		if (plans[index].name === splitContainerPlans[tag])
		{
			return index;
		}
	}

	return -1;
}

// The spoiler a frame fills, so that a summary met later in its body can still title it.
type SpoilerTitle = {
	readonly plans: NodePlan[];
	readonly index: number;
	titled: boolean;
};

// Where the body of a split container goes, and the tag its next fragment is parsed inside.
type ContainerFrame = {
	plans: NodePlan[];
	readonly tag: string | null;
	// only a container that was not unwrapped nests what follows one level deeper
	readonly depth: number;
	readonly spoiler: SpoilerTitle | null;
	// the frame of a summary collects what becomes a title when it closes
	readonly summary: boolean;
};

type MarkerPairing = {
	readonly paired: Map<number, ContainerMarker[]>;
	readonly open: ContainerMarker[];
	readonly opened: Map<string, number>;
};

function markerOf(node: number, match: RegExpMatchArray): ContainerMarker
{
	const text = match[0];

	return {
		node,
		offset: match.index ?? 0,
		length: text.length,
		tag: text.replaceAll(/[^a-z]/gi, '').toLowerCase(),
		close: text[1] === '/',
	};
}

function keepMarker(paired: Map<number, ContainerMarker[]>, marker: ContainerMarker): void
{
	const list = paired.get(marker.node);
	if (list === undefined)
	{
		paired.set(marker.node, [marker]);

		return;
	}
	list.push(marker);
}

function pairClose(pairing: MarkerPairing, marker: ContainerMarker): void
{
	if ((pairing.opened.get(marker.tag) ?? 0) === 0)
	{
		return;
	}
	// an open tag the closer skipped belongs to a container this document never closes
	const dropped = pairing.open.splice(lastOpenOf(pairing.open, marker.tag));
	for (const entry of dropped)
	{
		pairing.opened.set(entry.tag, (pairing.opened.get(entry.tag) ?? 0) - 1);
	}

	// a pair closed inside a single block needs no pairing: the HTML fragment of that block converts it whole
	if (dropped[0].node !== marker.node)
	{
		keepMarker(pairing.paired, dropped[0]);
		keepMarker(pairing.paired, marker);
	}
}

// A blank line splits one HTML container into several blocks, so open and close markers are paired across them.
function containerMarkers(nodes: readonly MarkdownBlockNode[]): Map<number, ContainerMarker[]>
{
	const pairing: MarkerPairing = { paired: new Map(), open: [], opened: new Map() };
	for (const [node, block] of nodes.entries())
	{
		if (block.type !== 'htmlBlock')
		{
			continue;
		}

		const markup = block.value.replaceAll(opaqueMarkup, (text) => ' '.repeat(text.length));
		for (const match of markup.matchAll(splitContainerMarkers))
		{
			const marker = markerOf(node, match);
			if (marker.close)
			{
				pairClose(pairing, marker);
				continue;
			}
			pairing.open.push(marker);
			pairing.opened.set(marker.tag, (pairing.opened.get(marker.tag) ?? 0) + 1);
		}
	}

	// the browser closes what the document leaves open at its end, so everything after the open tag is its body
	for (const marker of pairing.open)
	{
		keepMarker(pairing.paired, marker);
	}

	for (const list of pairing.paired.values())
	{
		list.sort((first, second) => first.offset - second.offset);
	}

	return pairing.paired;
}

const blankPlans = new Set(['#linebreak', '#tab']);

// What an edge plan becomes once trimmed, or null when nothing is left of it.
function trimmedEdge(plan: NodePlan, trim: (value: string) => string): NodePlan | null
{
	if (blankPlans.has(plan.name))
	{
		return null;
	}

	if (plan.name !== '#text')
	{
		return plan;
	}
	const value = trim(plan.value);

	return value.length > 0 ? { ...plan, value } : null;
}

function trimLeading(plans: readonly NodePlan[], trim: (value: string) => string): NodePlan[]
{
	for (const [index, plan] of plans.entries())
	{
		const edge = trimmedEdge(plan, trim);
		if (!Type.isNull(edge))
		{
			return [edge, ...plans.slice(index + 1)];
		}
	}

	return [];
}

// The '*' writer trims the content of an item, so its edges are trimmed the same way before the proof reads it back.
function trimEdges(plans: readonly NodePlan[]): NodePlan[]
{
	const leading = trimLeading(plans, (value) => value.trimStart());

	return trimLeading(leading.reverse(), (value) => value.trimEnd()).reverse();
}

function isLineBreakTag(node: MarkdownInlineNode): boolean
{
	return node.type === 'htmlInline' && lineBreakElement.test(node.value);
}

// A br may end a span, so the last plan is looked for down the last children;
// a run with no plans yet goes on from what stands before it.
function endsWithLineBreak(plans: readonly NodePlan[], before: boolean): boolean
{
	if (plans.length === 0)
	{
		return before;
	}
	let last = plans.at(-1);
	while (last !== undefined && last.children.length > 0)
	{
		last = last.children.at(-1);
	}

	return last?.name === '#linebreak';
}

// A degraded plan reports the code its construct reports when the editor has no tag for it.
const simplifiedPlans = new Set(['table', 'list', 'img', 'url', 'spoiler']);

function degradationCode(plan: NodePlan): DiagnosticCode
{
	if (simplifiedPlans.has(plan.name))
	{
		return 'structure-simplified';
	}

	return plan.name === 'code' ? 'literal-fallback' : 'formatting-dropped';
}

export class Conversion
{
	#input: MarkdownToBBCodeInput;
	#limits: ConversionLimits;
	#tags = new Set<string>();
	#rejectLoss: boolean;
	#diagnostics: MarkdownToBBCodeDiagnostic[] = [];
	#lossy = false;
	#created = 1;
	#references = new Set<string>();
	#unwrapped = false;
	#headingHost = true;

	constructor(input: MarkdownToBBCodeInput, limits: ConversionLimits, rejectLoss: boolean)
	{
		this.#input = input;
		this.#limits = limits;
		this.#rejectLoss = rejectLoss;
	}

	run(): MarkdownToBBCodeResult
	{
		try
		{
			validate(this.#input, this.#limits);
			this.#tags = new Set(this.#input.supportedTags.map((tag) => tag.toLowerCase()));
			const { parsed } = this.#input;
			const nodes = parsed.root.children;
			const { kind, target } = this.#context();
			this.#headingHost = headingHosts.has(target);

			const planned = expandCellSpans(
				kind === 'inline' && nodes[0]?.type === 'paragraph'
					? this.#inlines(nodes[0].children) : this.#blocks(nodes),
				(name) => this.#plan(name),
			);
			this.#unusedDefinitions();
			// nothing of a source that holds no block reaches the output
			if (nodes.length === 0 && parsed.source.length > 0)
			{
				this.#lossy = true;
				throw new ConversionRefusal('metadata-dropped', 'unsupported', 'lossy-content');
			}
			const plans = fit(planned, target, {
				text: (value) => this.#text(value),
				linebreak: () => [this.#plan('#linebreak')],
				loss: (plan) => this.#loss(degradationCode(plan), null, null),
			});
			const linkless = new Set<string>();
			const linked = this.#tags.has('url')
				? linkify(
					plans,
					target,
					(name, children, value) => this.#plan(name, children, value),
					(count) => {
						this.#created -= count;
					},
					linkless,
				)
				: plans
			;
			const root = build(linked, target, this.#limits);
			linklessTexts.set(root, linkless);

			return {
				status: 'converted',
				root,
				kind,
				// a link the editor would make out of the text on its own is not formatting the paste brings
				hasFormatting: this.#hasFormatting(plans),
				lossy: this.#lossy,
				reason: null,
				diagnostics: this.#diagnostics,
			};
		}
		catch (error)
		{
			if (!(error instanceof ConversionRefusal))
			{
				throw error;
			}
			this.#refused(error.code);
			const base = {
				root: null,
				kind: null,
				hasFormatting: false as const,
				lossy: this.#lossy,
				diagnostics: this.#diagnostics,
			};
			if (error.status === 'unsupported')
			{
				return { ...base, status: 'unsupported', reason: error.reason ?? 'capabilities' };
			}

			return { ...base, status: error.status, reason: null };
		}
	}

	#context(): { kind: 'inline' | 'block'; target: string }
	{
		const { parsed, allowBlocks, targetTag } = this.#input;
		const target = targetTag.toLowerCase();
		if (!['#root', '*', 'quote', 'spoiler', 'td', 'th'].includes(target)
		|| (['td', 'th'].includes(target) && allowBlocks))
		{
			throw new ConversionRefusal('invalid-context', 'unsupported', 'context');
		}
		const nodes = parsed.root.children;
		const kind = nodes.length === 0 || (nodes.length === 1 && nodes[0].type === 'paragraph')
			? 'inline' : 'block'
		;
		if (!allowBlocks && kind === 'block')
		{
			throw new ConversionRefusal('invalid-context', 'unsupported', 'context');
		}

		return { kind, target };
	}

	// Content of an unwrapped details differs from a plain paste, which would show the details tags.
	#hasFormatting(plans: readonly NodePlan[]): boolean
	{
		const pending = plans.map((node) => ({ node, formatted: this.#unwrapped }));
		while (pending.length > 0)
		{
			const frame = pending.pop()!;
			const { node } = frame;
			const formatted = frame.formatted || formattingTags.has(node.name);
			// only a spoiler title and the address of an unlabeled link are visible values; other values are metadata
			const visible = node.name.startsWith('#') || visibleValueTags.has(node.name);
			const content = node.value.length > 0 || ['#linebreak', '#tab'].includes(node.name);
			if (node.name === 'hr' || (formatted && visible && content))
			{
				return true;
			}

			for (const child of node.children)
			{
				pending.push({ node: child, formatted });
			}
		}

		return false;
	}

	// A refusal is one event of its code, and the loss that raised it has often reported that code already.
	#refused(code: DiagnosticCode): void
	{
		if (!this.#diagnostics.some((diagnostic) => diagnostic.code === code))
		{
			this.#diagnostics.push({ code, range: null, nodeName: null, count: 1 });
		}
	}

	#diagnostic(code: DiagnosticCode, range: MarkdownSourceRange | null, nodeName: string | null): void
	{
		const index = this.#diagnostics.findIndex((diagnostic) => diagnostic.code === code);
		// The range and node name come from the first event that knew them.
		if (index === -1)
		{
			this.#diagnostics.push({ code, range, nodeName, count: 1 });
		}
		else
		{
			const reported = this.#diagnostics[index];
			this.#diagnostics[index] = {
				...reported,
				range: reported.range ?? range,
				nodeName: reported.nodeName ?? nodeName,
				count: reported.count + 1,
			};
		}
	}

	#loss(
		code: DiagnosticCode,
		range: MarkdownSourceRange | null,
		nodeName: string | null,
		reason: UnsupportedReason = 'lossy-content',
	): void
	{
		this.#lossy = true;
		this.#diagnostic(code, range, nodeName);
		if (this.#rejectLoss)
		{
			throw new ConversionRefusal(code, 'unsupported', reason);
		}
	}

	#plan(
		name: string,
		children: readonly NodePlan[] = [],
		value = '',
		attributes: Readonly<Record<string, string>> = {},
	): NodePlan
	{
		if (++this.#created > this.#limits.maxBBCodeNodes)
		{
			throw new ConversionRefusal('output-nodes', 'limit-exceeded');
		}

		if (!name.startsWith('#') && !this.#tags.has(name))
		{
			throw new ConversionRefusal('missing-tags', 'unsupported', 'capabilities');
		}

		return { name, value, children, attributes };
	}

	// The editor refuses a tab inside a text node, and the BBCode reader drops a lone CR, U+2028 and U+2029,
	// so each becomes a node of its own.
	#text(value: string): NodePlan[]
	{
		const parts = value.split(/(\t|\r\n?|[\n\u2028\u2029])/);

		return parts.filter((part) => part.length > 0).map((part) => {
			if (/^[\n\r\u2028\u2029]/.test(part))
			{
				return this.#plan('#linebreak');
			}

			if (part === '\t')
			{
				return this.#plan('#tab');
			}

			return this.#plan('#text', [], this.#bracketed(part));
		});
	}

	// BBCode has no spelling for the entity text of a bracket, so it becomes the bracket itself.
	#bracketed(value: string): string
	{
		if (!bracketEntity.test(value))
		{
			return value;
		}
		this.#loss('literal-fallback', null, null);

		return decodeText(value);
	}

	#literal(value: string): NodePlan[]
	{
		return this.#text(value).map((plan) => this.#toLiteral(plan));
	}

	#toLiteral(plan: NodePlan): NodePlan
	{
		return plan.name === '#text' ? { ...plan, literal: true } : plan;
	}

	// A span or a link label may open the line after a br, so it is told whether a line break stands before it.
	#inlines(nodes: readonly MarkdownInlineNode[], afterBreak = false): NodePlan[]
	{
		return this.#inlineRun(nodes, underlinePairs(nodes), 0, nodes.length, 0, afterBreak);
	}

	// The inline content of a block, without the line break of a br that ends it.
	#blockInlines(nodes: readonly MarkdownInlineNode[]): NodePlan[]
	{
		const plans = this.#inlines(nodes);
		const last = nodes.at(-1);

		return last !== undefined && isLineBreakTag(last) ? withoutClosingBreak(plans) : plans;
	}

	// An underline pair is found among siblings, not in the tree, so the depth check of the source never sees it.
	#inlineRun(
		nodes: readonly MarkdownInlineNode[],
		pairs: ReadonlyMap<number, number>,
		from: number,
		to: number,
		depth: number,
		afterBreak: boolean,
	): NodePlan[]
	{
		const plans: NodePlan[] = [];
		for (let index = from; index < to; index++)
		{
			// HTML hides the line ending after a br, whichever span the br ends or the line ending opens
			const lineStart = endsWithLineBreak(plans, afterBreak);
			if (nodes[index].type === 'softBreak' && lineStart)
			{
				continue;
			}
			const close = pairs.get(index) ?? to;
			if (close >= to)
			{
				plans.push(...this.#inline(nodes[index], lineStart));
				continue;
			}

			if (depth >= this.#limits.maxDepth)
			{
				throw new ConversionRefusal('depth', 'limit-exceeded');
			}
			const children = this.#inlineRun(nodes, pairs, index + 1, close, depth + 1, lineStart);
			if (this.#tags.has('u'))
			{
				plans.push(this.#plan('u', children));
			}
			else
			{
				this.#loss('formatting-dropped', nodes[index].range, nodes[index].type);
				plans.push(...children);
			}
			index = close;
		}

		return plans;
	}

	#inline(node: MarkdownInlineNode, lineStart: boolean): NodePlan[]
	{
		switch (node.type)
		{
			case 'text': return this.#text(node.value);
			// a single newline only wraps the source, so the lines join with a space as CommonMark renders them
			case 'softBreak': return this.#text(' ');
			case 'hardBreak': return [this.#plan('#linebreak')];
			// A tag pair arrives as two nodes and stays literal; a void br or img converts like its block form.
			case 'htmlInline':
				if (voidElement.test(node.value))
				{
					return this.#html(node.value, node.range, node.type);
				}
				this.#loss('literal-fallback', node.range, node.type);

				return this.#text(node.value);
			case 'strong':
			case 'emphasis':
			case 'strikethrough': return this.#emphasis(node, lineStart);

			case 'inlineCode': return this.#inlineCode(node);

			case 'link': return this.#link(node, lineStart);

			case 'image': return this.#image(node);
			default: throw new ConversionRefusal('invalid-source', 'invalid-source');
		}
	}

	#emphasis(
		node: Extract<MarkdownInlineNode, { type: 'strong' | 'emphasis' | 'strikethrough' }>,
		lineStart: boolean,
	): NodePlan[]
	{
		// strikethrough takes two tildes, as the formatter writes it, and a single one is text as in cmark-gfm
		if (node.type === 'strikethrough' && !this.#input.parsed.source.startsWith('~~', node.range.start))
		{
			return [...this.#text('~'), ...this.#inlines(node.children), ...this.#text('~')];
		}
		const tag = { strong: 'b', emphasis: 'i', strikethrough: 's' }[node.type];
		if (!this.#tags.has(tag))
		{
			this.#loss('formatting-dropped', node.range, node.type);

			return this.#inlines(node.children, lineStart);
		}

		return [this.#plan(tag, this.#inlines(node.children, lineStart))];
	}

	#inlineCode(node: Extract<MarkdownInlineNode, { type: 'inlineCode' }>): NodePlan[]
	{
		if (this.#tags.has('icode'))
		{
			return [this.#plan('icode', this.#text(node.value))];
		}

		this.#loss('literal-fallback', node.range, node.type);
		let length = 1;
		for (const run of node.value.match(/`+/g) ?? [])
		{
			length = Math.max(length, run.length + 1);
		}
		const fence = '`'.repeat(length);
		const padding = node.value.startsWith('`') || node.value.endsWith('`')
			|| (node.value.startsWith(' ') && node.value.endsWith(' ') && /[^ ]/.test(node.value)) ? ' ' : ''
		;

		return this.#literal(`${fence}${padding}${node.value}${padding}${fence}`);
	}

	// Only a definition no link uses is lost; a repeated label never resolves.
	#unusedDefinitions(): void
	{
		const resolved = new Set<string>();
		for (const definition of this.#input.parsed.root.definitions)
		{
			if (resolved.has(definition.identifier) || !this.#references.has(definition.identifier))
			{
				this.#loss('metadata-dropped', definition.range, 'definition');
			}
			resolved.add(definition.identifier);
		}
	}

	#link(node: Extract<MarkdownInlineNode, { type: 'link' }>, lineStart: boolean): NodePlan[]
	{
		// a bare address stays text for linkify, which links it as the import of the editor does
		if (!/[<[]/.test(this.#input.parsed.source[node.range.start]))
		{
			return this.#inlines(node.children);
		}
		this.#reference(node);
		const allowed = this.#url(node.destination, false, node.range, node.type);
		const label = this.#inlines(node.children, lineStart);
		const plain = this.#plain(node.children);
		let result: NodePlan[] = [];
		if (allowed && this.#tags.has('url'))
		{
			result = [this.#plan('url', label, encodeTagValue(node.destination))];
		}
		else
		{
			this.#loss('structure-simplified', node.range, node.type);
			// the label of an autolink is the rejected address itself, and no part of it may become a link
			const kept = !allowed && plain === node.destination ? label.map((plan) => this.#toLiteral(plan)) : label;
			result = [...kept, ...this.#text(this.#address(allowed, plain, node.destination))];
		}

		if (node.title && node.title !== plain)
		{
			this.#loss('structure-simplified', node.range, node.type);
			result.push(...this.#text(` (${node.title})`));
		}

		return result;
	}

	#reference(node: { readonly referenceId: string | null }): void
	{
		if (!Type.isNull(node.referenceId))
		{
			this.#references.add(node.referenceId);
		}
	}

	#image(node: Extract<MarkdownInlineNode, { type: 'image' }>): NodePlan[]
	{
		this.#reference(node);

		return imagePlans(node.destination, node.alt, node.title ?? '', this.#fragmentContext(node.range, node.type));
	}

	// The editor linkifies imported text, so a rejected address is dropped instead of written out.
	#address(allowed: boolean, label: string, destination: string): string
	{
		return allowed && label !== destination ? ` (${destination})` : '';
	}

	// The address is checked in the spelling it is written in, as the export checks it.
	#url(destination: string, image: boolean, range: MarkdownSourceRange, nodeName: string): boolean
	{
		if (isAllowedUrl(encodeTagValue(destination), image))
		{
			return true;
		}
		this.#loss('unsafe-url', range, nodeName, 'unsafe-url');

		return false;
	}

	#plain(nodes: readonly MarkdownInlineNode[]): string
	{
		return nodes.map((node) => {
			if ('value' in node)
			{
				return node.value;
			}

			if (node.type === 'image')
			{
				return node.alt;
			}

			if ('children' in node)
			{
				return this.#plain(node.children);
			}

			return ' ';
		}).join('');
	}

	#blocks(nodes: readonly MarkdownBlockNode[]): NodePlan[]
	{
		const root: NodePlan[] = [];
		const markers = containerMarkers(nodes);
		const stack: ContainerFrame[] = [{ plans: root, tag: null, depth: 0, spoiler: null, summary: false }];
		for (const [index, node] of nodes.entries())
		{
			const frame = stack[stack.length - 1];
			const nodeMarkers = markers.get(index);
			if (node.type !== 'htmlBlock' || nodeMarkers === undefined)
			{
				this.#place(frame, this.#block(node, frame.tag));
				continue;
			}

			this.#splitBlock(node, nodeMarkers, stack);
		}

		// a summary the document never closes ends with it, as the browser closes it
		while (stack.length > 1)
		{
			this.#closeFrame(stack, null);
		}

		return root;
	}

	// A block may close a container and go on with markup of the one around it, so every piece goes where it stands.
	#splitBlock(
		node: Extract<MarkdownBlockNode, { type: 'htmlBlock' }>,
		markers: readonly ContainerMarker[],
		stack: ContainerFrame[],
	): void
	{
		let cursor = 0;
		let opens: ContainerMarker[] = [];
		for (const marker of markers)
		{
			if (!marker.close && marker.tag !== 'summary')
			{
				opens.push(marker);
				continue;
			}
			const shell = this.#containerShell(node, this.#piece(node, cursor, marker.offset, opens), stack);
			this.#openContainers(stack, shell, opens);
			opens = [];
			if (!marker.close)
			{
				// the summary tag stays in the next piece, where it is read inside its own frame
				const { depth } = stack[stack.length - 1];
				stack.push({ plans: [], tag: 'summary', depth, spoiler: null, summary: true });
				cursor = marker.offset;
				continue;
			}

			if (stack.length > 1)
			{
				this.#closeFrame(stack, node.range);
			}
			cursor = marker.offset + marker.length;
		}
		const rest = this.#piece(node, cursor, node.value.length, opens);
		this.#openContainers(stack, this.#containerShell(node, rest, stack), opens);
	}

	// The open tag of a layout wrapper leaves the piece, and only the alignment it carries is lost.
	#piece(
		node: Extract<MarkdownBlockNode, { type: 'htmlBlock' }>,
		from: number,
		to: number,
		opens: readonly ContainerMarker[],
	): string
	{
		let piece = '';
		let cursor = from;
		for (const marker of opens)
		{
			if (!layoutWrappers.has(marker.tag))
			{
				continue;
			}
			openTag.lastIndex = marker.offset;
			const tag = openTag.exec(node.value)?.[0] ?? '';
			if (marker.tag === 'center' || /^<[a-z]+\s+[^\s/>]/i.test(tag))
			{
				this.#loss('metadata-dropped', node.range, node.type);
			}
			piece += node.value.slice(cursor, marker.offset);
			cursor = marker.offset + tag.length;
		}

		return piece + node.value.slice(cursor, to);
	}

	// A frame keeps the array the body is appended to, so an ancestor is never rebuilt.
	#openContainers(stack: ContainerFrame[], shell: readonly NodePlan[], markers: readonly ContainerMarker[]): void
	{
		const top = stack[stack.length - 1];
		let { plans, tag, depth } = top;
		let from = plans.length;
		this.#place(top, shell);
		for (const marker of markers)
		{
			const index = lastContainerOf(plans, from, marker.tag);
			let spoiler: SpoilerTitle | null = null;
			if (index !== -1)
			{
				const children = [...plans[index].children];
				plans[index] = { ...plans[index], children };
				if (marker.tag === 'details')
				{
					spoiler = { plans, index, titled: plans[index].value.length > 0 };
				}
				plans = children;
				from = 0;
				tag = marker.tag;
				depth++;
			}
			else if (this.#unwrapsContainer(marker.tag))
			{
				// the body of an unwrapped container is read inside it all the same, and gives way the same way
				tag = marker.tag;
			}
			stack.push({ plans, tag, depth, spoiler, summary: false });
			if (depth > this.#limits.maxDepth)
			{
				throw new ConversionRefusal('depth', 'limit-exceeded');
			}
		}
	}

	#unwrapsContainer(tag: string): boolean
	{
		const plan = splitContainerPlans[tag];

		return Type.isNull(plan) || !this.#tags.has(plan);
	}

	// The first summary titles the spoiler, and one after it is text of the body, as the browser shows them.
	#place(frame: ContainerFrame, plans: readonly NodePlan[]): void
	{
		for (const plan of plans)
		{
			if (plan.name !== SUMMARY_PLAN)
			{
				frame.plans.push(plan);
				continue;
			}
			const { spoiler } = frame;
			if (Type.isNull(spoiler) || spoiler.titled)
			{
				frame.plans.push(...plan.children);
				continue;
			}
			spoiler.plans[spoiler.index] = { ...spoiler.plans[spoiler.index], value: plan.value };
			spoiler.titled = true;
		}
	}

	// A summary written across blocks titles the spoiler around it the way a summary of one block does.
	#closeFrame(stack: ContainerFrame[], range: MarkdownSourceRange | null): void
	{
		const frame = stack.pop()!;
		if (!frame.summary)
		{
			return;
		}
		const parent = stack[stack.length - 1];
		const { spoiler } = parent;
		if (Type.isNull(spoiler) || spoiler.titled)
		{
			this.#place(parent, frame.plans);

			return;
		}

		const { title, plain } = spoilerTitle(frame.plans);
		if (!plain)
		{
			this.#loss('formatting-dropped', range, 'htmlBlock');
		}
		spoiler.plans[spoiler.index] = { ...spoiler.plans[spoiler.index], value: title };
		spoiler.titled = true;
	}

	// The close tag ends markup opened in another block, so it is left out of this piece.
	#containerShell(
		node: Extract<MarkdownBlockNode, { type: 'htmlBlock' }>,
		piece: string,
		stack: readonly ContainerFrame[],
	): NodePlan[]
	{
		// Layout after the opening tag would start the body with a blank line.
		const source = piece.trimEnd();

		return source.length === 0 ? [] : this.#html(source, node.range, node.type, stack[stack.length - 1].tag);
	}

	#html(
		source: string,
		range: MarkdownSourceRange,
		nodeName: string,
		parent: string | null = null,
	): NodePlan[]
	{
		return convertHtmlFragment(source, parent, this.#fragmentContext(range, nodeName));
	}

	#fragmentContext(range: MarkdownSourceRange, nodeName: string): HtmlFragmentContext
	{
		return {
			supportedTags: this.#tags,
			plan: (name, children, value, attributes) => this.#plan(name, children, value, attributes),
			text: (value) => this.#text(value),
			literal: (value) => this.#literal(value),
			loss: (code) => this.#loss(code, range, nodeName),
			url: (value, image) => this.#url(value, image, range, nodeName),
			unwrapped: () => {
				this.#unwrapped = true;
			},
		};
	}

	#block(node: MarkdownBlockNode, htmlParent: string | null = null): NodePlan[]
	{
		switch (node.type)
		{
			case 'paragraph': return [this.#plan('p', this.#blockInlines(node.children))];
			case 'heading': return this.#heading(node);
			case 'blockquote':
				if (!this.#tags.has('quote'))
				{
					this.#loss('formatting-dropped', node.range, node.type);

					return this.#blocks(node.children);
				}

				return [this.#plan('quote', this.#hosting(true, () => this.#blocks(node.children)))];
			case 'codeBlock':
			{
				const supported = this.#tags.has('code');
				const language = supported && CODE_LANGUAGE_REGEX.test(node.language ?? '') ? node.language! : '';
				// CommonMark lets the info string carry anything after the language, and only the language travels.
				if (node.info.trim() !== language)
				{
					this.#loss('metadata-dropped', node.range, node.type);
				}
				const value = this.#literal(node.value.replace(/\n$/, ''));
				if (!supported)
				{
					this.#loss('literal-fallback', node.range, node.type);

					return [this.#plan('p', value)];
				}

				return [this.#plan('code', value, language)];
			}
			case 'htmlBlock':
				return this.#html(node.value, node.range, node.type, htmlParent);
			case 'thematicBreak':
				if (this.#tags.has('hr'))
				{
					return [this.#plan('hr')];
				}
				this.#loss('literal-fallback', node.range, node.type);

				return [this.#plan('p', this.#text('---'))];
			case 'list': return this.#list(node);
			case 'table': return this.#table(node);
			default: throw new ConversionRefusal('invalid-source', 'invalid-source');
		}
	}

	#heading(node: MarkdownHeadingNode): NodePlan[]
	{
		const tag = `h${node.level}`;
		if (this.#headingHost && this.#tags.has(tag))
		{
			return [this.#plan(tag, this.#blockInlines(node.children))];
		}

		this.#loss('structure-simplified', node.range, node.type);
		const content = this.#blockInlines(node.children);
		// a list item holds no heading, and the editor gives the item the content of one: so does the paste
		if (this.#tags.has(tag))
		{
			return [this.#plan('p', content)];
		}

		if (this.#tags.has('b'))
		{
			return [this.#plan('p', [this.#plan('b', content)])];
		}
		this.#loss('formatting-dropped', node.range, node.type);

		return [this.#plan('p', content)];
	}

	// Converts the body of a container that does or does not take a heading.
	#hosting(host: boolean, convert: () => NodePlan[]): NodePlan[]
	{
		const outer = this.#headingHost;
		this.#headingHost = host;
		try
		{
			return convert();
		}
		finally
		{
			this.#headingHost = outer;
		}
	}

	#table(node: MarkdownTableNode): NodePlan[]
	{
		if (node.align.some((align) => !Type.isNull(align)))
		{
			this.#loss('metadata-dropped', node.range, node.type);
		}

		if (!['table', 'tr', 'th', 'td'].every((tag) => this.#tags.has(tag)))
		{
			this.#loss('structure-simplified', node.range, node.type);

			const rows = node.children.map((row) => row.children.map((cell) => this.#blockInlines(cell.children)));

			return [this.#plan('p', tableLines(rows, () => [this.#plan('#linebreak')], (value) => this.#text(value)))];
		}

		return [this.#plan('table', node.children.map((row) => this.#plan(
			'tr',
			row.children.map((cell) => this.#plan(row.header ? 'th' : 'td', this.#blockInlines(cell.children))),
		)))];
	}

	#list(node: MarkdownListNode): NodePlan[]
	{
		const native = this.#tags.has('list') && this.#tags.has('*') && (!node.ordered || node.start === 1);
		if (!native)
		{
			this.#loss('structure-simplified', node.range, node.type);
		}
		const items = node.children.flatMap((item, index) => {
			const task = Type.isNull(item.checked) ? '' : `[${item.checked ? 'x' : ' '}] `;
			if (task)
			{
				this.#loss('literal-fallback', item.range, 'listItem');
			}
			const blocks = this.#hosting(false, () => this.#blocks(item.children));
			if (!native)
			{
				const prefix = node.ordered ? `${(node.start ?? 1) + index}. ` : '- ';

				return this.#marked(blocks, this.#text(prefix + task));
			}
			const children = blocks[0]?.name === 'p'
				? [...blocks[0].children, ...blocks.slice(1)]
				: [...blocks]
			;
			if (task)
			{
				children.unshift(...this.#text(task));
			}

			return [this.#plan('*', trimEdges(children))];
		});

		return native ? [this.#plan('list', items, node.ordered ? '1' : '')] : items;
	}

	#marked(blocks: readonly NodePlan[], marker: readonly NodePlan[]): NodePlan[]
	{
		if (blocks[0]?.name === 'p')
		{
			return [this.#plan('p', [...marker, ...blocks[0].children]), ...blocks.slice(1)];
		}

		return [this.#plan('p', marker), ...blocks];
	}
}

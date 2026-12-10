import {
	DOMSerializer,
	type DOMOutputSpec,
	type Fragment,
	type Mark,
	type Node as PMNode,
	type Schema,
} from '@tiptap/pm/model';
import { Dom, Loc, Type } from 'main.core';
import { AvatarRound } from 'ui.avatar';

import { getPresentationByType } from 'note.ui.mention-chip';

import { MERMAID_LANGUAGE } from '../extensions/lowlight-languages';

// The editor's own classes: marks, mentions and dates of the lead take the document's styles.
const PROSE_CLASSES = ['ProseMirror', 'note-editor-prose'];
// The classes the table of contents frames the lead with: a few lines of the card's text, not the document's blocks.
const LEAD_CLASS = 'note-document-toc-preview';
const MAX_COLOR_LENGTH = 32;
// The picture of a person as the editor's mention already shows it: a path of the portal or an http(s) address.
const SAFE_AVATAR_SRC = /^(?:https?:\/\/|\/(?!\/))/i;
const SAFE_TOKEN = /^[\w-]+$/;
// An atom whose caption is not known yet takes this much of the budget.
const ATOM_LENGTH = 10;
// A table, code or file takes this much of the budget: the card has room for a few of them at most.
const BLOCK_LENGTH = 40;
// The table of the preview: its first row and a few more, as many columns as could ever fit, a line of each cell.
const TABLE_ROWS = 3;
const TABLE_COLUMNS = 8;
const CELL_LENGTH = 60;
// The code of the preview: more lines than the card ever has room for, each cut where the card cuts it anyway.
const CODE_LINES = 4;
const CODE_LINE_LENGTH = 80;
// The classes the editor's highlighting gives the tokens of code, e.g. `hljs-title function_`.
const CODE_TOKEN_CLASS = /^(?:hljs-[\w-]+|[a-z]+_)$/;
const CALLOUT_ICONS: Record<string, string> = {
	info: '--o-info-circle',
	success: '--o-circle-check',
	warning: '--o-circle-cross',
	tip: '--o-favorite',
};
const PLAIN_MARKS = ['bold', 'italic', 'strike', 'underline', 'subscript', 'superscript', 'code'];

const FILE_ICON = '--o-file';

const LIST_NODES = new Set(['bulletList', 'orderedList', 'taskList']);
const WRAPPER_NODES = new Set(['blockquote', 'callout']);

type MentionLook = { label: string, type: string, color: string, unavailable: boolean, avatar: string };
// The file as the editor shows it to this reader: its name, or what stands for it, and its size, when shown.
type FileLook = { name: string, size: string };
type NodeSpec = (node: PMNode) => DOMOutputSpec | Node;
type MarkSpec = (mark: Mark, inline: boolean) => DOMOutputSpec;

type BlockKind = 'table' | 'code' | 'file';
// Where a part stands in the section: the quote or callout it is in and how deep in the lists around it.
type PartPlace = { wrapper: 'quote' | 'callout' | null, depth: number };

// A line of the card, or a block of it, for a block of the section, in the order and nesting of the document.
type LeadPart = PartPlace & {
	node: PMNode,
	pos: number,
	// A table, code or file the card shows as the document draws it, small; a text block when none.
	block?: BlockKind,
	marker?: string,
	checked?: boolean,
	calloutType?: string,
};

// `words` holds the text of the part: the frame itself, or its own column beside the mark.
type DrawnPart = { frame: HTMLElement, words: HTMLElement, text: string, length: number, cut: boolean };
type PartFrame = { frame: HTMLElement, words: HTMLElement };
type DrawnInline = { content: DocumentFragment, length: number, cut: boolean };
type Placed = { node: PMNode, pos: number };
// Writes the text of code line by line, keeping to the lines and their length the card could show.
type CodeWriter = { write: (text: string, target: HTMLElement) => void, full: () => boolean };
type LeadContext = {
	serializer: DOMSerializer,
	mentions: Map<PMNode, MentionLook>,
	resolveDom: (pos: number) => HTMLElement | null,
};

// 'table', 'code' or 'file' when the section begins with a table, a code block or a file.
export type SectionLead = { kind: 'text' | 'table' | 'code' | 'file', content: DocumentFragment, text: string };

function element(tag: string, className: string | string[] = ''): HTMLElement
{
	const el = document.createElement(tag);
	if (className.length > 0)
	{
		Dom.addClass(el, className);
	}

	return el;
}

// The serializer takes an element for a node, not a text node.
function nothing(): DOMOutputSpec
{
	return ['span'];
}

function safeColor(value: unknown): string | null
{
	const color = Type.isString(value) ? value.trim() : '';

	return color !== '' && color.length <= MAX_COLOR_LENGTH && CSS.supports('color', color) ? color : null;
}

function firstTextblock(node: PMNode, pos: number): { node: PMNode, pos: number } | null
{
	let found = null;
	node.descendants((child: PMNode, offset: number) => {
		if (found)
		{
			return false;
		}

		if (child.isTextblock)
		{
			found = { node: child, pos: pos + 1 + offset };

			return false;
		}

		return true;
	});

	return found;
}

function codeLine(node: PMNode): string
{
	return node.textContent.split('\n').find((line: string) => line.trim() !== '')?.trim() ?? '';
}

function blockKindOf(node: PMNode): BlockKind | null
{
	const name = node.type.name;
	if (name === 'table')
	{
		return 'table';
	}

	if (name === 'codeBlock')
	{
		return node.attrs.language === MERMAID_LANGUAGE || codeLine(node) === '' ? null : 'code';
	}

	return name === 'fileAttachment' ? 'file' : null;
}

// Each item from a line of its own with its marker; what else it holds under it, one step deeper.
function collectListParts(list: PMNode, pos: number, place: PartPlace, parts: LeadPart[]): void
{
	const start = Number(list.attrs.start) || 1;
	list.forEach((item: PMNode, offset: number, index: number) => {
		const itemPos = pos + 1 + offset;
		const inner = { ...place, depth: place.depth + 1 };
		item.forEach((child: PMNode, childOffset: number, childIndex: number) => {
			const childPos = itemPos + 1 + childOffset;
			if (childIndex > 0 || !child.isTextblock)
			{
				collectParts(child, childPos, inner, parts);
			}
			else if (list.type.name === 'taskList')
			{
				parts.push({ node: child, pos: childPos, ...place, checked: Boolean(item.attrs.checked) });
			}
			else
			{
				const marker = list.type.name === 'orderedList' ? `${start + index}.` : '•';
				parts.push({ node: child, pos: childPos, ...place, marker });
			}
		});
	});
}

// The blocks of the section as the document has them: text blocks, tables, code and files, in quotes, callouts and
// lists as deep as they are. Pictures, diagrams and other blocks that draw no text are passed by.
function collectParts(node: PMNode, pos: number, place: PartPlace, parts: LeadPart[]): void
{
	const block = blockKindOf(node);
	const name = node.type.name;
	if (block)
	{
		parts.push({ node, pos, ...place, block });
	}
	else if (LIST_NODES.has(name))
	{
		collectListParts(node, pos, place, parts);
	}
	else if (WRAPPER_NODES.has(name))
	{
		const inner: PartPlace = { ...place, wrapper: name === 'callout' ? 'callout' : 'quote' };
		const within: LeadPart[] = [];
		node.forEach((child: PMNode, offset: number) => collectParts(child, pos + 1 + offset, inner, within));
		if (name === 'callout' && within[0] && !within[0].block)
		{
			within[0] = { ...within[0], calloutType: String(node.attrs.type) };
		}

		parts.push(...within);
	}
	// A diagram or empty code: a text block in the schema, but its source is no text of the section.
	else if (name === 'codeBlock')
	{
		return;
	}
	else if (node.isTextblock)
	{
		if (node.content.size > 0)
		{
			parts.push({ node, pos, ...place });
		}
	}
	else if (!node.isAtom)
	{
		node.forEach((child: PMNode, offset: number) => collectParts(child, pos + 1 + offset, place, parts));
	}
}

function sectionParts(blocks: PMNode[], blockPos: number[]): LeadPart[]
{
	const parts: LeadPart[] = [];
	blocks.forEach((block: PMNode, index: number) => {
		collectParts(block, blockPos[index], { wrapper: null, depth: 0 }, parts);
	});

	return parts;
}

// The mention is drawn as the editor shows it to this reader, so its caption and picture are taken from there.
function lookOfMention(node: PMNode, dom: HTMLElement | null): MentionLook
{
	const chip = dom?.querySelector('.note-mention-chip');
	const type = String(node.attrs.entityType);
	const token = getPresentationByType(type)?.colorToken;
	const image = dom?.querySelector('.note-mention-chip__avatar--userpic image');
	const avatar = image?.getAttribute('href') || image?.getAttribute('xlink:href') || '';

	return {
		label: dom?.querySelector('.note-mention-chip__label')?.textContent?.trim() || String(node.attrs.label ?? ''),
		type: /^[a-z]+$/.test(type) ? type : '',
		color: Type.isStringFilled(token) && /^--[\w-]+$/.test(token) ? `var(${token})` : '',
		unavailable: chip ? Dom.hasClass(chip, 'note-mention-chip--unavailable') : false,
		avatar: SAFE_AVATAR_SRC.test(avatar) ? avatar : '',
	};
}

function renderAvatar(look: MentionLook): HTMLElement
{
	const avatar = element('span', 'note-mention-chip__avatar');
	if (look.avatar !== '')
	{
		Dom.addClass(avatar, 'note-mention-chip__avatar--userpic');
	}

	const picture = new AvatarRound({
		userName: look.label,
		userpicPath: look.avatar === '' ? '' : encodeURI(look.avatar),
	});
	picture.renderTo(avatar);

	return avatar;
}

// The picture the editor's chip begins with: a person's avatar, the icon of what is mentioned, none for what
// the reader cannot open.
function renderMentionIcon(look: MentionLook): HTMLElement | null
{
	if (look.unavailable || look.type === '')
	{
		return null;
	}

	if (look.type === 'user')
	{
		return renderAvatar(look);
	}

	const presentation = getPresentationByType(look.type);
	if (presentation?.iconUrl && SAFE_AVATAR_SRC.test(presentation.iconUrl))
	{
		const icon = element('span', 'note-mention-chip__svg-icon');
		const mask = `url("${encodeURI(presentation.iconUrl)}")`;
		Dom.style(icon, { '-webkit-mask-image': mask, 'mask-image': mask });

		return icon;
	}

	return presentation?.icon && SAFE_TOKEN.test(presentation.icon)
		? element('span', ['note-mention-chip__icon', 'ui-icon-set', `--${presentation.icon}`])
		: null;
}

function renderMention(look: MentionLook | undefined): HTMLElement
{
	const host = element('span');
	host.dataset.type = 'note-mention';
	const chip = element('span', 'note-mention-chip');
	if (look?.unavailable)
	{
		Dom.addClass(chip, 'note-mention-chip--unavailable');
	}
	else if (look?.type)
	{
		Dom.addClass(chip, `note-mention-chip--type-${look.type}`);
		Dom.style(chip, '--mention-chip-color', look.color || null);
	}

	const icon = look ? renderMentionIcon(look) : null;
	if (icon)
	{
		chip.append(icon);
	}

	const label = element('span', 'note-mention-chip__label');
	label.textContent = look?.label || '@';
	chip.append(label);
	host.append(chip);

	return host;
}

function colored(value: unknown): DOMOutputSpec
{
	const color = safeColor(value);

	return color ? ['span', { style: `color: ${color}` }, 0] : ['span', 0];
}

function highlighted(value: unknown): DOMOutputSpec
{
	const color = safeColor(value);

	return color ? ['mark', { style: `background-color: ${color}; color: inherit` }, 0] : ['mark', 0];
}

// The schema's own rendering of the inline content, but only of what draws nothing of the document beyond its
// text: links are only styled, colours are checked, mentions are drawn the way the editor's view draws them,
// line breaks become spaces, pictures and anything else inline are left out.
function createSerializer(schema: Schema, mentions: Map<PMNode, MentionLook>): DOMSerializer
{
	const base = DOMSerializer.fromSchema(schema);
	const nodes: Record<string, NodeSpec> = {
		text: (node: PMNode) => document.createTextNode(node.text ?? ''),
		noteMention: (node: PMNode) => renderMention(mentions.get(node)),
		hardBreak: () => ['span', ' '],
	};
	if (base.nodes.noteDate)
	{
		nodes.noteDate = base.nodes.noteDate;
	}

	const marks: Record<string, MarkSpec> = {
		link: () => ['a', 0],
		textStyle: (mark: Mark) => colored(mark.attrs.color),
		highlight: (mark: Mark) => highlighted(mark.attrs.color),
	};
	PLAIN_MARKS.filter((name: string) => base.marks[name]).forEach((name: string) => {
		marks[name] = base.marks[name];
	});
	Object.keys(schema.nodes).forEach((name: string) => {
		nodes[name] ??= nothing;
	});
	Object.keys(schema.marks).forEach((name: string) => {
		marks[name] ??= () => ['span', 0];
	});

	return new DOMSerializer(nodes, marks);
}

function inlineLength(node: PMNode, mentions: Map<PMNode, MentionLook>): number
{
	if (node.isText)
	{
		return node.text?.length ?? 0;
	}

	if (node.type.name === 'noteMention')
	{
		return mentions.get(node)?.label.length || ATOM_LENGTH;
	}

	return node.type.name === 'noteDate' ? ATOM_LENGTH : 0;
}

function cutInline(content: Fragment, budget: number, mentions: Map<PMNode, MentionLook>): Fragment | null
{
	let used = 0;
	let cut = -1;
	content.forEach((child: PMNode, offset: number) => {
		if (cut !== -1)
		{
			return;
		}

		const length = inlineLength(child, mentions);
		if (used + length > budget)
		{
			cut = child.isText ? offset + (budget - used) : offset;
		}

		used += length;
	});

	return cut === -1 ? null : content.cut(0, cut);
}

function renderMark(part: LeadPart): HTMLElement | null
{
	if (part.calloutType !== undefined)
	{
		const type = CALLOUT_ICONS[part.calloutType] ? part.calloutType : 'info';
		const icon = element('span', [`${LEAD_CLASS}__callout`, 'ui-icon-set', CALLOUT_ICONS[type]]);
		icon.dataset.calloutType = type;

		return icon;
	}

	if (part.checked !== undefined)
	{
		const check = element('span', `${LEAD_CLASS}__check`);
		if (part.checked)
		{
			Dom.addClass(check, '--checked');
		}

		return check;
	}

	if (part.marker)
	{
		const marker = element('span', `${LEAD_CLASS}__marker`);
		marker.textContent = part.marker;

		return marker;
	}

	return null;
}

function partClasses(part: LeadPart): string[]
{
	const kind = part.block ? 'block' : (part.marker || part.checked !== undefined ? 'item' : 'paragraph');

	return [`${LEAD_CLASS}__part`, `--${kind}`, ...(part.wrapper ? [`--${part.wrapper}`] : [])];
}

// A line of its own, as the block is in the document; a marked one wraps its text beside the mark, not under it.
function renderPart(part: LeadPart): PartFrame
{
	const frame = element('div', partClasses(part));
	if (part.depth)
	{
		Dom.style(frame, '--note-toc-preview-depth', String(part.depth));
	}

	const mark = renderMark(part);
	if (!mark)
	{
		return { frame, words: frame };
	}

	const cell = element('span', `${LEAD_CLASS}__mark`);
	const words = element('span', `${LEAD_CLASS}__words`);
	cell.append(mark);
	Dom.addClass(frame, '--marked');
	frame.append(cell, words);

	return { frame, words };
}

// The inline content of a text block as the document draws it, cut to `left` characters of text.
function drawInline(text: Placed, left: number, context: LeadContext): DrawnInline
{
	let length = 0;
	text.node.forEach((child: PMNode, offset: number) => {
		if (child.type.name === 'noteMention')
		{
			context.mentions.set(child, lookOfMention(child, context.resolveDom(text.pos + 1 + offset)));
		}

		length += inlineLength(child, context.mentions);
	});
	const fragment = cutInline(text.node.content, left, context.mentions);
	const content = context.serializer.serializeFragment(fragment ?? text.node.content, { document });
	if (fragment)
	{
		content.append('\u2026');
	}

	return { content, length, cut: fragment !== null };
}

function drawTextPart(part: LeadPart, left: number, context: LeadContext): DrawnPart
{
	const { frame, words } = renderPart(part);
	const drawn = drawInline(part, left, context);
	words.append(drawn.content);

	return { frame, words, text: part.node.textContent, length: drawn.length, cut: drawn.cut };
}

function renderCell(cell: PMNode, pos: number, context: LeadContext): HTMLElement
{
	const dom = element(cell.type.name === 'tableHeader' ? 'th' : 'td');
	const text = firstTextblock(cell, pos);
	if (text)
	{
		dom.append(drawInline(text, CELL_LENGTH, context).content);
	}

	return dom;
}

// The table as the document draws it, its first rows and columns, each cell a line of its first paragraph.
// How many of them the card has room for is for the card to tell.
function renderTable(table: Placed, context: LeadContext): HTMLElement
{
	const box = element('div', [...PROSE_CLASSES, `${LEAD_CLASS}__table`]);
	const dom = element('table');
	dom.dataset.rows = String(table.node.childCount);
	const body = element('tbody');
	table.node.forEach((row: PMNode, rowOffset: number, rowIndex: number) => {
		if (rowIndex > TABLE_ROWS)
		{
			return;
		}

		const tr = element('tr');
		row.forEach((cell: PMNode, cellOffset: number, column: number) => {
			if (column < TABLE_COLUMNS)
			{
				tr.append(renderCell(cell, table.pos + 1 + rowOffset + 1 + cellOffset, context));
			}
		});
		body.append(tr);
	});
	dom.append(body);
	box.append(dom);

	return box;
}

// A file being resolved shows no name yet, a deleted or unavailable one shows what stands for it and no size.
function lookOfFile(node: PMNode, dom: HTMLElement | null): FileLook
{
	const name = dom?.querySelector('.note-editor-file-attachment-name')?.textContent?.trim() ?? '';
	const size = dom?.querySelector('.note-editor-file-attachment-link .note-editor-file-attachment-extra');

	return {
		name: name
			|| String(node.attrs.name ?? '').trim()
			|| (Loc.getMessage('NOTE_EDITOR_FILE_ATTACHMENT_UNTITLED') ?? ''),
		size: size?.textContent?.trim() ?? '',
	};
}

// A file as the document draws it, a line across the card: its icon, its name and its size.
function renderFile(look: FileLook): HTMLElement
{
	const box = element('div', `${LEAD_CLASS}__file`);
	const icon = element('span', `${LEAD_CLASS}__file-icon`);
	icon.append(element('span', ['ui-icon-set', FILE_ICON]));
	const text = element('span', `${LEAD_CLASS}__file-text`);
	const name = element('span', `${LEAD_CLASS}__file-name`);
	name.textContent = look.name;
	text.append(name);
	if (look.size !== '')
	{
		const size = element('span', `${LEAD_CLASS}__file-size`);
		size.textContent = look.size;
		text.append(size);
	}

	box.append(icon, text);

	return box;
}

function createCodeWriter(): CodeWriter
{
	let line = 0;
	let column = 0;

	return {
		write: (text: string, target: HTMLElement): void => {
			text.split('\n').forEach((piece: string, index: number) => {
				if (index > 0)
				{
					line += 1;
					column = 0;
					if (line < CODE_LINES)
					{
						target.append('\n');
					}
				}

				const kept = line < CODE_LINES ? piece.slice(0, Math.max(0, CODE_LINE_LENGTH - column)) : '';
				if (kept !== '')
				{
					target.append(kept);
					column += kept.length;
				}
			});
		},
		full: (): boolean => line >= CODE_LINES,
	};
}

// The highlighting the document already shows: its text and the classes of its tokens, nothing else of its DOM.
// What the editor puts into the code that is not the code, a collaborator's cursor, is passed by.
function copyHighlighted(source: Node, target: HTMLElement, writer: CodeWriter): void
{
	source.childNodes.forEach((child: Node) => {
		if (writer.full())
		{
			return;
		}

		if (child.nodeType === Node.TEXT_NODE)
		{
			writer.write(child.textContent ?? '', target);
		}
		else if (child instanceof HTMLElement && child.getAttribute('contenteditable') !== 'false')
		{
			const token = element('span', [...child.classList].filter((name: string) => CODE_TOKEN_CLASS.test(name)));
			target.append(token);
			copyHighlighted(child, token, writer);
		}
	});
}

// A code block as the document draws it, without its line numbers: its first lines, highlighted as they are in
// the document. How many of them the card has room for is for the card to tell.
function renderCode(block: Placed, context: LeadContext): HTMLElement
{
	const box = element('div', [...PROSE_CLASSES, `${LEAD_CLASS}__code`]);
	const pre = element('pre');
	const code = element('code');
	const writer = createCodeWriter();
	const source = context.resolveDom(block.pos)?.querySelector('pre code');
	if (source)
	{
		copyHighlighted(source, code, writer);
	}
	else
	{
		writer.write(block.node.textContent, code);
	}

	pre.append(code);
	box.append(pre);

	return box;
}

function tableHeaders(table: PMNode): string
{
	const headers: string[] = [];
	table.firstChild?.forEach((cell: PMNode) => {
		headers.push(cell.textContent.trim());
	});

	return headers.filter(Boolean).join(', ');
}

// A table, code or file in the frame of its place in the section: the bar of its quote, the depth of its list.
function drawBlockPart(part: LeadPart, context: LeadContext): { frame: HTMLElement, text: string }
{
	const { frame } = renderPart(part);
	if (part.block === 'table')
	{
		frame.append(renderTable(part, context));

		return { frame, text: tableHeaders(part.node) };
	}

	if (part.block === 'code')
	{
		frame.append(renderCode(part, context));

		return { frame, text: codeLine(part.node) };
	}

	const look = lookOfFile(part.node, context.resolveDom(part.pos));
	frame.append(renderFile(look));

	return { frame, text: look.name };
}

// The parts one under another, until `budget` characters of text; the text of what was drawn.
function drawParts(parts: LeadPart[], budget: number, context: LeadContext, prose: HTMLElement): string[]
{
	const words: string[] = [];
	let used = 0;
	let last: HTMLElement | null = null;
	for (const part of parts)
	{
		if (used >= budget)
		{
			last?.append('\u2026');

			break;
		}

		if (part.block)
		{
			const drawn = drawBlockPart(part, context);
			prose.append(drawn.frame);
			words.push(drawn.text);
			last = null;
			used += BLOCK_LENGTH;

			continue;
		}

		const drawn = drawTextPart(part, budget - used, context);
		prose.append(drawn.frame);
		last = drawn.words;
		words.push(drawn.text);
		used += drawn.length;
		if (drawn.cut)
		{
			break;
		}
	}

	return words;
}

// The parts the lead draws out of `budget` characters: the text of a part counts in full, a block as a short line.
function partsWithin(parts: LeadPart[], budget: number): LeadPart[]
{
	let used = 0;

	return parts.filter((part: LeadPart) => {
		const within = used < budget;
		used += part.block ? BLOCK_LENGTH : part.node.textContent.length;

		return within;
	});
}

/**
 * The mentions and the files the lead of a section may draw, as the editor shows them now, in one string: it
 * changes when one of them is resolved or renamed. Takes the parts the lead takes out of `budget` characters.
 */
export function sectionLooksKey(
	blocks: PMNode[],
	blockPos: number[],
	resolveDom: (pos: number) => HTMLElement | null,
	budget: number,
): string
{
	const looks: string[] = [];
	partsWithin(sectionParts(blocks, blockPos), budget).forEach((part: LeadPart) => {
		part.node.descendants((child: PMNode, offset: number) => {
			if (child.type.name === 'noteMention')
			{
				looks.push(Object.values(lookOfMention(child, resolveDom(part.pos + 1 + offset))).join('\u0001'));
			}
		});
		if (part.block === 'file')
		{
			looks.push(Object.values(lookOfFile(part.node, resolveDom(part.pos))).join('\u0001'));
		}

		// The grammars come after the code is drawn: the card copies the highlighting once the editor shows it.
		if (part.block === 'code')
		{
			looks.push(resolveDom(part.pos)?.querySelector('pre code [class*="hljs-"]') ? 'highlighted' : 'plain');
		}
	});

	return looks.join('\u0002');
}

/**
 * The beginning of a section as a few lines of the card, in the order and nesting the document has: its
 * paragraphs, list items, quotes and callouts, each from a line of its own with the mark the document gives it,
 * keeping the document's formatting, mentions and dates; its tables, code and files as the document draws them,
 * small, in the quote, callout or list they are in. Cut to `budget` characters of text. Pictures and diagrams are
 * passed by. How much of it the card has room for is for the card to tell. `blockPos` is the position of each block.
 */
export function renderSectionLead(
	blocks: PMNode[],
	blockPos: number[],
	schema: Schema,
	resolveDom: (pos: number) => HTMLElement | null,
	budget: number,
): SectionLead | null
{
	const parts = sectionParts(blocks, blockPos);
	if (parts.length === 0)
	{
		return null;
	}

	const mentions: Map<PMNode, MentionLook> = new Map();
	const context = { serializer: createSerializer(schema, mentions), mentions, resolveDom };
	const content = document.createDocumentFragment();
	const prose = element('div', [...PROSE_CLASSES, `${LEAD_CLASS}__lead`]);
	const words = drawParts(parts, budget, context, prose);
	content.append(prose);

	return {
		kind: parts[0].block ?? 'text',
		content,
		text: words.join(' ').replaceAll(/\s+/g, ' ').trim(),
	};
}

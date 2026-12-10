import { Type } from 'main.core';
import { Fragment, type Mark, type Node, type Slice } from '@tiptap/pm/model';

import { sanitizeUrl } from '../../utils/url';

export type CopySourceContext = Readonly<{
	orderedListStarts: Readonly<Record<string, number>>;
}>;

export type MentionProjection = Readonly<{
	label: string | null;
	available: boolean | null;
}> | null;

export type AttachmentProjection = Readonly<{
	name: string | null;
	unavailable: boolean;
	deleted: boolean;
}> | null;

export type ClipboardMessages = Readonly<{
	NOTE_EDITOR_CLIPBOARD_MENTION_UNAVAILABLE: string;
	NOTE_EDITOR_CLIPBOARD_ATTACHMENT_IMAGE: string;
	NOTE_EDITOR_CLIPBOARD_ATTACHMENT_IMAGE_NAMED: string;
	NOTE_EDITOR_CLIPBOARD_ATTACHMENT_VIDEO: string;
	NOTE_EDITOR_CLIPBOARD_ATTACHMENT_VIDEO_NAMED: string;
	NOTE_EDITOR_CLIPBOARD_ATTACHMENT_FILE: string;
	NOTE_EDITOR_CLIPBOARD_ATTACHMENT_FILE_NAMED: string;
	NOTE_EDITOR_CLIPBOARD_ATTACHMENT_DELETED: string;
	NOTE_EDITOR_CLIPBOARD_ATTACHMENT_UNAVAILABLE: string;
	NOTE_EDITOR_CLIPBOARD_VIDEO_EMBED: string;
	NOTE_EDITOR_CLIPBOARD_CALLOUT: string;
	NOTE_EDITOR_CLIPBOARD_CALLOUT_INFO: string;
	NOTE_EDITOR_CLIPBOARD_CALLOUT_SUCCESS: string;
	NOTE_EDITOR_CLIPBOARD_CALLOUT_WARNING: string;
	NOTE_EDITOR_CLIPBOARD_CALLOUT_TIP: string;
}>;

export type PlainTextContext = Readonly<{
	portalOrigin: string;
	documentUrl: string | null;
	getMention: (entityType: string, entityId: number) => MentionProjection;
	getDiskAttachment: (objectId: number) => AttachmentProjection;
	messages: ClipboardMessages;
}>;

const TEXT_MARKERS = {
	BULLET_PREFIX: '• ',
	ORDERED_SUFFIX: '. ',
	TASK_UNCHECKED_PREFIX: '[ ] ',
	TASK_CHECKED_PREFIX: '[x] ',
	HORIZONTAL_RULE: '---',
	INDENT_UNIT: '  ',
	QUOTE_PREFIX: '> ',
	CELL_INLINE_SEPARATOR: ' ',
	ROW_SEPARATOR: '\n',
	CELL_SEPARATOR: '\t',
} as const;

type WalkContext = Readonly<{
	plainText: PlainTextContext;
	source: CopySourceContext | null;
	openStart: number;
}>;

function isHttpUrlWithoutCredentials(url: URL): boolean
{
	return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
}

function normalizeUrl(value: unknown, context: PlainTextContext): string | null
{
	if (!Type.isStringFilled(value))
	{
		return null;
	}

	const input = (value as string).trim();
	if (!input)
	{
		return null;
	}

	try
	{
		const isRelative = /^(?:\/|\.\.?\/|[#?])/.test(input);
		const base = context.documentUrl || (input.startsWith('/') ? context.portalOrigin : null);
		if (isRelative && !base)
		{
			return null;
		}

		const hasScheme = /^[a-z][\d+.a-z-]*:/i.test(input);
		const candidate = isRelative
			? new URL(input, base ?? undefined)
			: new URL(hasScheme ? input : `https://${input}`)
		;
		if (!isHttpUrlWithoutCredentials(candidate))
		{
			return null;
		}

		const sanitized = sanitizeUrl(candidate.href);
		if (!sanitized)
		{
			return null;
		}

		const url = new URL(sanitized, candidate.origin);
		if (!isHttpUrlWithoutCredentials(url))
		{
			return null;
		}

		return url.href;
	}
	catch
	{
		return null;
	}
}

function appendLink(label: string, mark: Mark | null, context: PlainTextContext): string
{
	if (!mark || !label)
	{
		return label;
	}

	const href = normalizeUrl(mark.attrs.href, context);
	if (!href || label === mark.attrs.href || normalizeUrl(label, context) === href)
	{
		return label;
	}

	return `${label} (${href})`;
}

function nonemptyString(value: unknown): string | null
{
	return Type.isStringFilled(value) && (value as string).trim() ? value as string : null;
}

function serializeAttachment(node: Node, context: PlainTextContext): string
{
	const { messages } = context;
	const isDisk = !Type.isNil(node.attrs.diskObjectId);
	const objectId = Number(node.attrs.diskObjectId);
	const projection = isDisk && Number.isInteger(objectId) && objectId > 0
		? context.getDiskAttachment(objectId)
		: null
	;
	const deleted = isDisk ? projection?.deleted === true : node.attrs.deleted === true;
	const unavailable = isDisk ? projection?.unavailable === true : node.attrs.unavailable === true;
	if (deleted)
	{
		return messages.NOTE_EDITOR_CLIPBOARD_ATTACHMENT_DELETED;
	}

	if (unavailable)
	{
		return messages.NOTE_EDITOR_CLIPBOARD_ATTACHMENT_UNAVAILABLE;
	}

	const name = nonemptyString(isDisk ? projection?.name : node.attrs.name);
	const templates: Record<string, readonly [string, string]> = {
		imageAttachment: [
			messages.NOTE_EDITOR_CLIPBOARD_ATTACHMENT_IMAGE,
			messages.NOTE_EDITOR_CLIPBOARD_ATTACHMENT_IMAGE_NAMED,
		],
		video: [messages.NOTE_EDITOR_CLIPBOARD_ATTACHMENT_VIDEO, messages.NOTE_EDITOR_CLIPBOARD_ATTACHMENT_VIDEO_NAMED],
		fileAttachment: [
			messages.NOTE_EDITOR_CLIPBOARD_ATTACHMENT_FILE,
			messages.NOTE_EDITOR_CLIPBOARD_ATTACHMENT_FILE_NAMED,
		],
	};
	const [unnamed, named] = templates[node.type.name];

	return name ? named.split('#NAME#').join(name) : unnamed;
}

function serializeLeaf(node: Node, context: PlainTextContext): string
{
	if (node.isText)
	{
		return node.text ?? '';
	}

	switch (node.type.name)
	{
		case 'hardBreak':
			return TEXT_MARKERS.ROW_SEPARATOR;
		case 'noteMention':
		{
			const entityType = nonemptyString(node.attrs.entityType);
			const entityId = Number(node.attrs.entityId);
			const projection = entityType && Number.isInteger(entityId) && entityId > 0
				? context.getMention(entityType, entityId)
				: null
			;
			const label = projection?.available === true ? nonemptyString(projection.label) : null;

			return label ? `@${label}` : context.messages.NOTE_EDITOR_CLIPBOARD_MENTION_UNAVAILABLE;
		}
		case 'imageAttachment':
		case 'video':
		case 'fileAttachment':
			return serializeAttachment(node, context);
		case 'videoEmbed':
			return normalizeUrl(node.attrs.source, context) || context.messages.NOTE_EDITOR_CLIPBOARD_VIDEO_EMBED;
		default:
			return serializeInline(node.content, context);
	}
}

function serializeInline(content: Fragment, context: PlainTextContext): string
{
	let result = '';
	let label = '';
	let link: Mark | null = null;
	content.forEach((node) => {
		const nextLink = node.marks.find((mark) => mark.type.name === 'link') ?? null;
		if (!(link === nextLink || (link && nextLink && link.eq(nextLink))))
		{
			result += appendLink(label, link, context);
			label = '';
			link = nextLink;
		}

		label += serializeLeaf(node, context);
	});

	return result + appendLink(label, link, context);
}

function isList(node: Node): boolean
{
	return ['bulletList', 'orderedList', 'taskList'].includes(node.type.name);
}

function openTextBlock(slice: Slice): Node | null
{
	let content = slice.content;
	let depth = 1;
	while (content.childCount === 1 && depth <= Math.min(slice.openStart, slice.openEnd))
	{
		const node = content.child(0);
		if (node.isTextblock)
		{
			return node;
		}

		if (['table', 'tableRow', 'tableCell', 'tableHeader'].includes(node.type.name))
		{
			return null;
		}

		content = node.content;
		depth++;
	}

	return null;
}

function serializeTable(
	rows: Node[],
	context: WalkContext,
	path: number[],
	depth: number,
	rowOffset = 0,
): string[]
{
	const grid: string[][] = rows.map(() => []);
	rows.forEach((row, rowIndex) => {
		let column = 0;
		row.forEach((cell, _offset, cellIndex) => {
			while (column in grid[rowIndex])
			{
				column++;
			}

			const colspan = Number.isInteger(cell.attrs.colspan) && cell.attrs.colspan > 0 ? cell.attrs.colspan : 1;
			const rowspan = Number.isInteger(cell.attrs.rowspan) && cell.attrs.rowspan > 0 ? cell.attrs.rowspan : 1;
			const text = serializeBlocks(cell.content, context, [...path, rowIndex + rowOffset, cellIndex], depth)
				.join(TEXT_MARKERS.ROW_SEPARATOR)
				.replace(/\r\n|[\t\n\r]/g, TEXT_MARKERS.CELL_INLINE_SEPARATOR)
			;
			for (let y = rowIndex; y < Math.min(rows.length, rowIndex + rowspan); y++)
			{
				for (let x = column; x < column + colspan; x++)
				{
					grid[y][x] = y === rowIndex && x === column ? text : '';
				}
			}

			column += colspan;
		});
	});
	const width = Math.max(0, ...grid.map((row) => row.length));

	return grid.map((row) => Array.from({ length: width }, (_, index) => row[index] ?? '')
		.join(TEXT_MARKERS.CELL_SEPARATOR));
}

function serializeItem(
	item: Node,
	prefix: string,
	context: WalkContext,
	path: number[],
	depth: number,
): string[]
{
	const indent = TEXT_MARKERS.INDENT_UNIT.repeat(depth);
	const lines: string[] = [];
	let hasMarker = false;
	const isOpen = path.every((index) => index === 0) && context.openStart > path.length;
	item.forEach((child, _offset, index) => {
		const childPath = [...path, index];
		if (isList(child))
		{
			if (!hasMarker && !isOpen)
			{
				lines.push(indent + prefix);
				hasMarker = true;
			}

			lines.push(...serializeNode(child, context, childPath, depth + 1));

			return;
		}

		for (const line of serializeNode(child, context, childPath, depth))
		{
			lines.push(indent + (hasMarker ? ' '.repeat(prefix.length) : prefix) + line);
			hasMarker = true;
		}
	});

	return lines;
}

function serializeList(node: Node, context: WalkContext, path: number[], depth: number): string[]
{
	const ownStart = Number.isInteger(node.attrs.start) ? node.attrs.start : 1;
	const confirmedStart = context.source?.orderedListStarts[path.join('/')];
	const start = Number.isInteger(confirmedStart) ? (confirmedStart ?? ownStart) : ownStart;
	const lines: string[] = [];
	node.forEach((item, _offset, index) => {
		let prefix: string = TEXT_MARKERS.BULLET_PREFIX;
		if (node.type.name === 'orderedList')
		{
			prefix = `${start + index}${TEXT_MARKERS.ORDERED_SUFFIX}`;
		}
		else if (node.type.name === 'taskList')
		{
			prefix = item.attrs.checked === true ? TEXT_MARKERS.TASK_CHECKED_PREFIX : TEXT_MARKERS.TASK_UNCHECKED_PREFIX;
		}

		lines.push(...serializeItem(item, prefix, context, [...path, index], depth));
	});

	return lines;
}

function serializeNode(node: Node, context: WalkContext, path: number[], depth: number): string[]
{
	if (isList(node))
	{
		return serializeList(node, context, path, depth);
	}

	if (node.type.name === 'table')
	{
		const rows: Node[] = [];
		node.forEach((row) => rows.push(row));

		return serializeTable(rows, context, path, depth);
	}

	if (node.type.name === 'listItem' || node.type.name === 'taskItem')
	{
		const prefix = node.type.name === 'taskItem'
			? (node.attrs.checked === true ? TEXT_MARKERS.TASK_CHECKED_PREFIX : TEXT_MARKERS.TASK_UNCHECKED_PREFIX)
			: TEXT_MARKERS.BULLET_PREFIX
		;

		return serializeItem(node, prefix, context, path, depth);
	}

	if (node.type.name === 'horizontalRule')
	{
		return [TEXT_MARKERS.HORIZONTAL_RULE];
	}

	if (node.isTextblock)
	{
		return serializeInline(node.content, context.plainText).split(TEXT_MARKERS.ROW_SEPARATOR);
	}

	if (node.isLeaf)
	{
		const text = serializeLeaf(node, context.plainText);

		return text ? text.split(TEXT_MARKERS.ROW_SEPARATOR) : [];
	}

	return serializeContainer(node, context, path, depth);
}

function serializeContainer(node: Node, context: WalkContext, path: number[], depth: number): string[]
{
	const lines = serializeBlocks(node.content, context, path, depth);
	if (node.type.name === 'blockquote')
	{
		return lines.map((line) => (line ? TEXT_MARKERS.QUOTE_PREFIX + line : TEXT_MARKERS.QUOTE_PREFIX.trimEnd()));
	}

	if (node.type.name === 'callout')
	{
		const { messages } = context.plainText;
		const labels: Record<string, string> = {
			info: messages.NOTE_EDITOR_CLIPBOARD_CALLOUT_INFO,
			success: messages.NOTE_EDITOR_CLIPBOARD_CALLOUT_SUCCESS,
			warning: messages.NOTE_EDITOR_CLIPBOARD_CALLOUT_WARNING,
			tip: messages.NOTE_EDITOR_CLIPBOARD_CALLOUT_TIP,
		};

		const label = Object.prototype.hasOwnProperty.call(labels, node.attrs.type)
			? labels[node.attrs.type]
			: messages.NOTE_EDITOR_CLIPBOARD_CALLOUT
		;

		return [label, ...lines];
	}

	return lines;
}

function serializeBlocks(content: Fragment, context: WalkContext, path: number[], depth: number): string[]
{
	const lines: string[] = [];
	for (let index = 0; index < content.childCount; index++)
	{
		const node = content.child(index);
		if (node.type.name === 'tableRow')
		{
			const rowOffset = index;
			const rows = [node];
			while (index + 1 < content.childCount && content.child(index + 1).type.name === 'tableRow')
			{
				rows.push(content.child(++index));
			}

			lines.push(...serializeTable(rows, context, path, depth, rowOffset));
		}
		else if (node.isInline)
		{
			const nodes = [node];
			while (index + 1 < content.childCount && content.child(index + 1).isInline)
			{
				nodes.push(content.child(++index));
			}

			lines.push(...serializeInline(Fragment.fromArray(nodes), context.plainText)
				.split(TEXT_MARKERS.ROW_SEPARATOR));
		}
		else
		{
			lines.push(...serializeNode(node, context, [...path, index], depth));
		}
	}

	return lines;
}

export function serializePlainText(
	slice: Slice,
	sourceContext: CopySourceContext | null,
	context: PlainTextContext,
): string
{
	if (slice.content.size === 0)
	{
		return '';
	}

	const textBlock = openTextBlock(slice);
	let onlyInline = true;
	slice.content.forEach((node) => {
		onlyInline = onlyInline && node.isInline;
	});
	if (onlyInline || textBlock)
	{
		return serializeInline(textBlock ? textBlock.content : slice.content, context);
	}

	const walkContext = {
		plainText: context,
		source: sourceContext,
		openStart: slice.openStart,
	};

	return serializeBlocks(slice.content, walkContext, [], 0)
		.join(TEXT_MARKERS.ROW_SEPARATOR)
	;
}

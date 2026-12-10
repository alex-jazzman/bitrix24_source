import { CODE_LANGUAGE_REGEX } from 'ui.bbcode.parser';

import { styleNames } from '../../const/tag';
import { type DocumentNode } from '../../model/document/document';
import { type MarkdownHtmlMode } from '../../model/result/result';
import { backtickFence, escapeHeadingText, escapeHtmlText } from '../../lib/escape/escape';
import { isBlockName } from '../format/block';
import { FormatState } from '../format/state';
import { inline, plainText, isLiteral, type InlinePlacement } from './inline';
import { Writer } from './writer';
import { fallback } from '../fallback/fallback';
import { holdsCodeWithEscapedPipe, isTableRepresentable, tableCellContent } from '../table/table';
import { htmlTable } from './html';

type Sequence = {
	kind: 'sequence';
	nodes: DocumentNode[];
	first: string;
	prefix: string;
	escapePunctuation: boolean;
	compactNestedList?: boolean;
	trimEdges?: boolean;
};
type Group = {
	kind: 'group';
	nodes: DocumentNode[];
	first: string;
	prefix: string;
	alternate: boolean;
	escapePunctuation: boolean;
	placement: InlinePlacement | null;
};
type Job = Sequence | Group | { kind: 'text'; value: string };

const headingNames = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

function blankable(prefix: string, line: string): string
{
	return line === '' ? prefix.trimEnd() : prefix;
}

function prefixed(writer: Writer, value: string, first: string, prefix: string): void
{
	const lines = value.split('\n');
	for (const [index, line] of lines.entries())
	{
		writer.append(index === 0 ? first : `\n${blankable(prefix, line)}`);
		writer.append(line);
	}
}

function fenced(writer: Writer, content: string, first: string, prefix: string, info = ''): void
{
	const fence = backtickFence(content, 3);
	writer.append(first);
	writer.append(fence);
	writer.append(info);
	writer.append('\n');
	if (content !== '')
	{
		for (const line of content.split('\n'))
		{
			writer.append(blankable(prefix, line));
			writer.append(line);
			writer.append('\n');
		}
	}
	writer.append(prefix);
	writer.append(fence);
}

function metadata(
	node: DocumentNode,
	state: FormatState,
	allowValue = false,
	allowedAttributes: readonly string[] = [],
): void
{
	if (node.attributes.some(([key]) => !allowedAttributes.includes(key)) || (!allowValue && node.value !== ''))
	{
		state.add('metadata-dropped', node);
	}
}

function renders(node: DocumentNode): boolean
{
	if (node.name === '#text')
	{
		return node.text !== '';
	}

	return node.name === '#linebreak' || node.name === '#tab' || node.void || isLiteral(node)
		|| node.value !== '' || node.attributes.length > 0 || node.children.some((child) => renders(child))
	;
}

// Text past the blanks or an object is shown whatever tags hold it, unlike a tag without content.
function showsContent(node: DocumentNode): boolean
{
	if (node.name === '#text')
	{
		return /[^\p{Zs}\t\f\n\r]/u.test(node.text);
	}

	return node.void || isLiteral(node) || node.children.some((child) => showsContent(child));
}

// A summary is read as HTML text: runs of whitespace collapse and the edges are not shown.
function summaryText(value: string): string
{
	return value.replaceAll(/[\t\n\f\r ]+/g, ' ').replaceAll(/^ | $/g, '');
}

// An ATX heading takes one line, so a line break inside it becomes a space.
function singleLine(nodes: DocumentNode[], state: FormatState): DocumentNode[]
{
	return nodes.map((node) => {
		if (node.name === '#linebreak' || (node.name === '#text' && /[\n\r]/.test(node.text)))
		{
			state.add('structure-simplified', node);

			return {
				...node,
				name: '#text',
				text: node.name === '#text' ? node.text.replaceAll(/[\n\r]+/g, ' ') : ' ',
				multiline: false,
				children: [],
			};
		}

		return node.children.length > 0 ? { ...node, children: singleLine(node.children, state) } : node;
	});
}

function titleNode(node: DocumentNode): DocumentNode
{
	return {
		...node,
		name: 'b',
		value: '',
		attributes: [],
		children: [
			{ ...node, name: '#text', text: node.value, value: '', attributes: [], children: [] },
		],
	};
}

class Serializer
{
	#writer: Writer;
	#state: FormatState;
	#htmlMode: MarkdownHtmlMode;
	#jobs: Job[] = [];

	constructor(state: FormatState, htmlMode: MarkdownHtmlMode)
	{
		this.#state = state;
		this.#htmlMode = htmlMode;
		this.#writer = new Writer(state);
	}

	run(root: DocumentNode): string
	{
		this.#jobs.push({
			kind: 'sequence',
			nodes: root.name === '#root' || root.name === '#fragment' ? root.children : [root],
			first: '',
			prefix: '',
			escapePunctuation: true,
		});
		while (this.#jobs.length > 0)
		{
			const job = this.#jobs.pop()!;
			switch (job.kind)
			{
				case 'text': this.#writer.append(job.value); break;
				case 'sequence': this.#sequence(job); break;
				case 'group': this.#group(job); break;
				default: throw new Error('Invalid serialization job');
			}
		}

		return this.#writer.toString();
	}

	#groups(inputNodes: DocumentNode[]): DocumentNode[][]
	{
		const groups: DocumentNode[][] = [];
		let run: DocumentNode[] = [];
		const nodes = inputNodes.filter((node, index) => {
			if (node.name !== '#linebreak')
			{
				return true;
			}

			const previous = inputNodes[index - 1];
			const next = inputNodes[index + 1];

			return !(index === 0 || index === inputNodes.length - 1
				|| isBlockName(previous?.name) || isBlockName(next?.name))
			;
		});
		const pending = [...nodes].reverse();
		while (pending.length > 0)
		{
			const node = pending.pop()!;
			if ((styleNames.has(node.name) && node.containsBlock)
				|| node.name === '#fragment' || node.name === '#root')
			{
				metadata(node, this.#state);
				if (node.name === 'u')
				{
					this.#state.add('formatting-dropped', node);
				}

				for (let index = node.children.length - 1; index >= 0; index--)
				{
					pending.push(node.children[index]);
				}
				continue;
			}

			// An empty list has nothing to show, nor has a table whose cells the parser dropped for lack of a row.
			if (((node.name === 'p' || headingNames.has(node.name)) && !node.children.some((child) => renders(child)))
				|| (['table', 'list'].includes(node.name) && node.children.length === 0))
			{
				this.#state.add('structure-simplified', node);
				// The block still ends the text before it, as the editor shows it.
				if (run.length > 0)
				{
					groups.push(run);
					run = [];
				}
				continue;
			}

			if (isBlockName(node.name) || (isLiteral(node) && node.multiline))
			{
				if (run.length > 0)
				{
					groups.push(run);
					run = [];
				}
				groups.push([node]);
			}
			else if (renders(node))
			{
				run.push(node);
			}
		}

		if (run.length > 0)
		{
			groups.push(run);
		}

		return groups;
	}

	/**
	 * The editor trims the start of an item, so blanks before its first block are not shown. Written out,
	 * they would leave the marker line empty, and CommonMark ends such an item at the next blank line,
	 * taking the block out of the list.
	 */
	#dropLeadingBlanks(groups: DocumentNode[][], escapePunctuation: boolean): void
	{
		const blockIndex = groups.findIndex(([node]) => isBlockName(node.name) || (isLiteral(node) && node.multiline));
		if (blockIndex <= 0)
		{
			return;
		}

		const leading = groups.slice(0, blockIndex);
		if (leading.some((nodes) => nodes.some((node) => showsContent(node))))
		{
			return;
		}

		// the trial pass may still turn out empty: dropped tags and blanks; what it records is kept only then
		const state = new FormatState(this.#state.limits);
		try
		{
			for (const nodes of leading)
			{
				if (inline(nodes, state, 0, escapePunctuation, this.#htmlMode, { trimStart: true }) !== '')
				{
					return;
				}
			}
		}
		catch (error)
		{
			// a limit hit by the trial pass is the result of the whole formatting
			this.#state.absorb(state, groups[0][0]);
			throw error;
		}

		this.#state.absorb(state, groups[0][0]);
		groups.splice(0, blockIndex);
	}

	#sequence(job: Sequence): void
	{
		const groups = this.#groups(job.nodes);
		if (job.trimEdges)
		{
			this.#dropLeadingBlanks(groups, job.escapePunctuation);
		}

		if (groups.length === 0)
		{
			this.#writer.append(job.first);
		}
		this.#queueGroups(groups, job);
	}

	#queueGroups(groups: DocumentNode[][], job: Sequence): void
	{
		const next: Job[] = [];
		let alternate = false;
		for (let index = 0; index < groups.length; index++)
		{
			const previousName = groups[index - 1]?.[0].name;
			const name = groups[index][0].name;
			alternate = name === 'list' && previousName === 'list' ? !alternate : false;
			if (name === 'quote' && previousName === 'quote')
			{
				this.#state.add('structure-simplified', groups[index][0]);
			}

			if (index > 0)
			{
				const previous = groups[index - 1][0].name;
				const current = groups[index][0].name;
				// CommonMark does not let an empty item interrupt the text of the item above.
				const separator = job.compactNestedList && current === 'list' && previous !== 'list'
					&& groups[index][0].children[0]?.children.some((child) => renders(child))
					? '\n'
					: `\n${job.prefix.trimEnd()}\n`
				;
				next.push({ kind: 'text', value: separator });
			}
			next.push({
				kind: 'group',
				nodes: groups[index],
				first: index === 0 ? job.first : job.prefix,
				prefix: job.prefix,
				alternate,
				escapePunctuation: job.escapePunctuation,
				placement: job.trimEdges ? { trimStart: index === 0 } : null,
			});
		}

		for (let index = next.length - 1; index >= 0; index--)
		{
			this.#jobs.push(next[index]);
		}
	}

	#literal(node: DocumentNode, job: Group): void
	{
		this.#state.add('literal-fallback', node);
		fenced(this.#writer, fallback(node, this.#state), job.first, job.prefix);
	}

	#group(job: Group): void
	{
		const node = job.nodes[0];
		if (!isBlockName(node.name))
		{
			if (isLiteral(node) && node.multiline)
			{
				this.#literal(node, job);
			}
			else
			{
				const value = inline(job.nodes, this.#state, 0, job.escapePunctuation, this.#htmlMode, job.placement);
				prefixed(this.#writer, value, job.first, job.prefix);
			}

			return;
		}

		if (node.name === 'list' && node.children.some((child) => child.name !== '*'))
		{
			this.#literal(node, job);

			return;
		}

		const html = this.#htmlMode === 'html';
		if (node.name === 'table' && (!isTableRepresentable(node) || (html && holdsCodeWithEscapedPipe(node))))
		{
			if (html)
			{
				prefixed(
					this.#writer,
					htmlTable(node, this.#state, (fragment) => serialize(fragment, this.#state, this.#htmlMode)),
					job.first,
					job.prefix,
				);
			}
			else
			{
				this.#literal(node, job);
			}

			return;
		}
		metadata(node, this.#state, ['list', 'spoiler', 'code'].includes(node.name), node.name === 'code' ? ['lang'] : []);
		switch (node.name)
		{
			case 'hr':
				// After a '- ' bullet '---' would make the whole line one thematic break, '***' cannot
				this.#writer.append(`${job.first}${job.first.endsWith('- ') ? '***' : '---'}`);
				break;
			case 'p':
				this.#jobs.push({
					kind: 'sequence',
					nodes: node.children,
					first: job.first,
					prefix: job.prefix,
					escapePunctuation: job.escapePunctuation,
				});
				break;
			case 'quote': this.#quote(node, job); break;
			case 'spoiler':
				if (this.#htmlMode === 'html')
				{
					this.#details(node, job);
				}
				else
				{
					this.#quote(node, job);
				}
				break;
			case 'code': this.#code(node, job); break;
			case 'list': this.#list(node, job); break;
			case 'table': this.#table(node, job); break;
			case 'h1':
			case 'h2':
			case 'h3':
			case 'h4':
			case 'h5':
			case 'h6':
				this.#heading(node, job);
				break;
			default: throw new Error('Unknown block');
		}
	}

	#heading(node: DocumentNode, job: Group): void
	{
		const marker = '#'.repeat(Number(node.name.slice(1)));
		const children = singleLine(node.children, this.#state);
		const value = inline(children, this.#state, 0, job.escapePunctuation, this.#htmlMode, { trimStart: true });
		prefixed(this.#writer, value === '' ? marker : `${marker} ${escapeHeadingText(value)}`, job.first, job.prefix);
	}

	#code(node: DocumentNode, job: Group): void
	{
		if (node.style !== 0)
		{
			this.#state.add('formatting-dropped', node);
		}
		const content = new Writer(this.#state);
		for (const child of node.children)
		{
			const text = ['#text', '#linebreak', '#tab'].includes(child.name)
				? plainText(child) : fallback(child, this.#state)
			;
			content.append(text);
		}
		// The editor writes the language as the lang attribute, older content as the value.
		const attribute = node.attributes.find(([key]) => key === 'lang');
		const declared = attribute ? attribute[1] : node.value;
		const language = CODE_LANGUAGE_REGEX.test(declared) ? declared : '';
		if (declared !== language || (attribute && node.value !== ''))
		{
			this.#state.add('metadata-dropped', node);
		}
		fenced(this.#writer, content.toString(), job.first, job.prefix, language);
	}

	#details(node: DocumentNode, job: Group): void
	{
		this.#writer.append(`${job.first}<details>`);
		const title = summaryText(node.value);
		if (title !== node.value)
		{
			this.#state.add('formatting-dropped', node);
		}

		if (title !== '')
		{
			this.#writer.append(`\n${job.prefix}<summary>`);
			this.#writer.appendAll(escapeHtmlText(title));
			this.#writer.append('</summary>');
		}
		this.#jobs.push({ kind: 'text', value: `\n${job.prefix.trimEnd()}\n${job.prefix}</details>` });
		if (node.children.length > 0)
		{
			this.#writer.append(`\n${job.prefix.trimEnd()}\n`);
			this.#jobs.push({
				kind: 'sequence',
				nodes: node.children,
				first: job.prefix,
				prefix: job.prefix,
				escapePunctuation: job.escapePunctuation,
			});
		}
	}

	#quote(node: DocumentNode, job: Group): void
	{
		const quote = node.name === 'quote';
		const title = node.value;
		const first = job.first + (quote ? '> ' : '');
		const prefix = job.prefix + (quote ? '> ' : '');
		if (!quote)
		{
			this.#state.add('structure-simplified', node);
		}

		if (title === '' || node.children.length > 0)
		{
			this.#jobs.push({
				kind: 'sequence',
				nodes: node.children,
				first: title === '' ? first : prefix,
				prefix,
				escapePunctuation: job.escapePunctuation,
				// A flattened spoiler starts on the line of the item marker, so the item trims its start
				trimEdges: !quote && title === '' && job.placement?.trimStart === true,
			});
		}

		if (title !== '')
		{
			prefixed(
				this.#writer,
				inline([titleNode({ ...node, value: title })], this.#state, 0, job.escapePunctuation, this.#htmlMode),
				first,
				prefix,
			);
			if (node.children.length > 0)
			{
				this.#writer.append(`\n${(job.prefix + (quote ? '>' : '')).trimEnd()}\n`);
			}
		}
	}

	#list(node: DocumentNode, job: Group): void
	{
		if (node.value !== '' && node.value !== '1')
		{
			this.#state.add('metadata-dropped', node);
		}

		const items: DocumentNode[] = [];
		for (const item of node.children)
		{
			const isStructuralNestedList = item.children.length > 0
				&& item.children.every((child) => child.name === 'list' || child.name === '#linebreak')
			;
			if (isStructuralNestedList && items.length > 0)
			{
				const previous = items.pop()!;
				items.push({ ...previous, children: [...previous.children, ...item.children] });
			}
			else
			{
				items.push(item);
			}
		}

		for (let index = items.length - 1; index >= 0; index--)
		{
			const item = items[index];
			metadata(item, this.#state);
			const marker = node.value === '1'
				? `${index + 1}${job.alternate ? ') ' : '. '}`
				: (job.alternate ? '+ ' : '- ')
			;
			const first = (index === 0 ? job.first : job.prefix) + marker;
			this.#jobs.push(item.children.length === 0 ? { kind: 'text', value: first } : {
				kind: 'sequence',
				nodes: item.children,
				first,
				prefix: job.prefix + ' '.repeat(marker.length),
				escapePunctuation: job.escapePunctuation,
				compactNestedList: true,
				// The editor trims the content of an item, and so does the paste.
				trimEdges: true,
			});
			if (index > 0)
			{
				this.#jobs.push({ kind: 'text', value: '\n' });
			}
		}
	}

	#table(node: DocumentNode, job: Group): void
	{
		const emptyHeader = node.children[0].children[0].name === 'td';
		if (emptyHeader)
		{
			this.#state.add('structure-simplified', node);
			this.#writer.append(`${job.first}|`);
			for (let column = 0; column < node.children[0].children.length; column++)
			{
				this.#writer.append('  |');
			}
			this.#tableSeparator(node.children[0].children.length, job.prefix);
		}

		for (let rowIndex = 0; rowIndex < node.children.length; rowIndex++)
		{
			const row = node.children[rowIndex];
			metadata(row, this.#state);
			this.#writer.append(rowIndex === 0 && !emptyHeader ? job.first : `\n${job.prefix}`);
			this.#writer.append('|');
			for (const cell of row.children)
			{
				metadata(cell, this.#state);
				const content = tableCellContent(cell);
				if (content !== cell)
				{
					metadata(content, this.#state);
				}
				this.#writer.append(' ');
				this.#writer.append(inline(content.children, this.#state, 0, true, this.#htmlMode, { tableCell: true }));
				this.#writer.append(' |');
			}

			if (rowIndex === 0 && !emptyHeader)
			{
				this.#tableSeparator(row.children.length, job.prefix);
			}
		}
	}

	#tableSeparator(columns: number, prefix: string): void
	{
		this.#writer.append(`\n${prefix}|`);
		for (let column = 0; column < columns; column++)
		{
			this.#writer.append(' --- |');
		}
	}
}

export function serialize(root: DocumentNode, state: FormatState, htmlMode: MarkdownHtmlMode = 'html'): string
{
	return new Serializer(state, htmlMode).run(root);
}

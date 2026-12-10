import { Type } from 'main.core';
import { CELL_SPAN_REGEX } from 'ui.bbcode.parser';

import { type DocumentNode } from '../../model/document/document';
import { escapeHtmlText, normalizeLines } from '../../lib/escape/escape';
import { FormatState } from '../format/state';
import { fallback } from '../fallback/fallback';
import { Writer } from './writer';

type Job = string | DocumentNode;
type MarkdownRenderer = (node: DocumentNode) => string;

// Inline HTML would read an autolink as a tag and collapse the spaces the Markdown keeps.
function needsMarkdownBoundary(value: string): boolean
{
	return value.includes('\n') || /\\|[*<_`~]|!\[|\[[^\]]*]\(|(?:^|\n)\s*(?:>|[*+-] |\d+[).] )/.test(value)
		|| /(?:^|\n)\s*#{1,6}(?:[\t ]|$)/.test(value)
		|| /(?:^|\n) {0,3}([*_-])(?:[\t ]*\1){2,}[\t ]*(?:\n|$)/.test(value)
		|| / {2}|\t|&#(?:9|32);/.test(value)
	;
}

class HtmlSerializer
{
	#writer: Writer;
	#state: FormatState;
	#renderMarkdown: MarkdownRenderer;
	#jobs: Job[] = [];

	constructor(state: FormatState, renderMarkdown: MarkdownRenderer)
	{
		this.#state = state;
		this.#renderMarkdown = renderMarkdown;
		this.#writer = new Writer(state);
	}

	run(root: DocumentNode): string
	{
		this.#jobs.push(root);
		while (this.#jobs.length > 0)
		{
			const job = this.#jobs.pop()!;
			if (Type.isString(job))
			{
				this.#writer.append(job);
			}
			else
			{
				this.#node(job);
			}
		}

		return this.#writer.toString();
	}

	#wrap(node: DocumentNode, open: string, close: string): void
	{
		this.#writer.append(open);
		this.#jobs.push(close);
		for (let index = node.children.length - 1; index >= 0; index--)
		{
			this.#jobs.push(node.children[index]);
		}
	}

	#metadata(node: DocumentNode, allowValue = false, allowedAttributes: string[] = []): void
	{
		if ((!allowValue && node.value !== '') || node.attributes.some(([key]) => !allowedAttributes.includes(key)))
		{
			this.#state.add('metadata-dropped', node);
		}
	}

	#literal(node: DocumentNode): void
	{
		this.#state.add('literal-fallback', node);
		for (const part of escapeHtmlText(normalizeLines(fallback(node, this.#state))))
		{
			this.#writer.append(part === '&#10;' ? '<br>' : part);
		}
	}

	#node(node: DocumentNode): void
	{
		const invalidTable = node.name === 'table' && node.children.some((row) => row.name !== 'tr'
			|| row.children.some((cell) => cell.name !== 'td' && cell.name !== 'th'))
		;
		if (invalidTable)
		{
			this.#writer.append('<pre>');
			this.#literal(node);
			this.#writer.append('</pre>');

			return;
		}

		if (node.name === 'table')
		{
			this.#metadata(node);
			this.#wrap(node, '<table>\n', '</table>');
		}
		else if (node.name === 'tr')
		{
			this.#metadata(node);
			this.#wrap(node, '<tr>', '</tr>\n');
		}
		else
		{
			this.#cell(node);
		}
	}

	// The table check above leaves only th and td here.
	#cell(node: DocumentNode): void
	{
		const spans = node.attributes.filter(
			([key, value]) => ['colspan', 'rowspan'].includes(key) && CELL_SPAN_REGEX.test(value),
		);
		this.#metadata(node, false, spans.map(([key]) => key));
		this.#writer.append(`<${node.name}`);
		for (const [key, value] of spans)
		{
			this.#writer.append(` ${key}="${value}"`);
		}
		this.#writer.append('>');
		const content = this.#renderMarkdown({ ...node, name: '#fragment', value: '', attributes: [] });
		this.#writer.append(content !== '' && needsMarkdownBoundary(content) ? `\n\n${content}\n\n` : content);
		this.#writer.append(`</${node.name}>`);
	}
}

export function htmlTable(root: DocumentNode, state: FormatState, renderMarkdown: MarkdownRenderer): string
{
	return new HtmlSerializer(state, renderMarkdown).run(root);
}

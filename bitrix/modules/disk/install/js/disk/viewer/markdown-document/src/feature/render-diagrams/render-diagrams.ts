import { Runtime, Text } from 'main.core';

import { getMessage } from '../../lib/message/message';
import { substitute } from '../../lib/substitute/substitute';

type Mermaid = {
	initialize: (config: Record<string, unknown>) => void,
	render: (id: string, source: string) => Promise<{ svg: string }>,
};

type MermaidExtension = {
	mermaid: Mermaid,
};

// Inline rather than a class: the frame runs no scripts and the server owns its stylesheet, so
// neither a class of the parent page nor the visually hidden element of `ui.a11y` reaches inside.
const VISUALLY_HIDDEN_STYLE = 'position:absolute;width:1px;height:1px;padding:0;margin:-1px;'
	+ 'overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0';

/**
 * Diagram source -> html of its block (the drawn diagram or the source fallback).
 * Lets a repeated render (edit preview) draw each source once.
 */
export type DiagramCache = Map<string, string>;

/**
 * Mermaid can't run in the no-scripts frame, so the server returns diagram sources apart from the
 * html; they are rendered to SVG here (parent frame) and swapped into placeholders.
 * ui.mermaid (~4MB) is loaded lazily, only when the document actually contains diagrams.
 */
export async function renderDiagrams(html: string, diagrams: string[], cache?: DiagramCache): Promise<string>
{
	if (diagrams.length === 0)
	{
		return html;
	}

	return applyDiagramBlocks(html, await renderDiagramBlocks(diagrams, cache));
}

export function applyDiagramBlocks(html: string, blocks: string[]): string
{
	return blocks.reduce((acc, block, index) => substitute(acc, index, block), html);
}

/**
 * Html of the diagram blocks in the order of `diagrams`. With a cache, ui.mermaid is loaded only
 * when some source is missing from it, and every missing source is drawn once.
 */
export async function renderDiagramBlocks(diagrams: string[], cache?: DiagramCache): Promise<string[]>
{
	if (diagrams.length === 0)
	{
		return [];
	}

	const cached = (source: string): string | null => cache?.get(source) ?? null;
	const known = diagrams.map((source) => cached(source));
	if (!known.includes(null))
	{
		return known as string[];
	}

	const mermaid = await loadMermaid();
	if (mermaid === null)
	{
		// Extension unavailable: degrade to showing each diagram's source instead of a raw token.
		// Not cached, so a later render retries loading the extension.
		return diagrams.map((source) => cached(source) ?? errorBlock(source));
	}

	const blocks: string[] = [];
	for (const [index, source] of diagrams.entries())
	{
		// Re-read: a source repeated in `diagrams` is cached by its first occurrence.
		let block = cached(source);
		if (block === null)
		{
			block = errorBlock(source);
			try
			{
				// Sequential: mermaid keeps global render state, so diagrams render one at a time.
				// eslint-disable-next-line no-await-in-loop
				const { svg } = await mermaid.render(`disk-md-diagram-${index}`, source);
				block = diagramBlock(svg, source, index + 1);
			}
			catch
			{
				// keep the source fallback assigned above
			}

			cache?.set(source, block);
		}

		blocks.push(block);
	}

	return blocks;
}

async function loadMermaid(): Promise<Mermaid | null>
{
	try
	{
		const { mermaid } = await Runtime.loadExtension('ui.mermaid') as unknown as MermaidExtension;
		mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default' });

		return mermaid;
	}
	catch
	{
		return null;
	}
}

function diagramBlock(svg: string, source: string, number: number): string
{
	const name = Text.encode(diagramName(svg, number));
	const label = Text.encode(getMessage('DISK_VIEWER_MARKDOWN_DIAGRAM_SOURCE'));

	return `<div class="disk-markdown-diagram" role="img" aria-label="${name}">${svg}</div>`
		+ `<div style="${VISUALLY_HIDDEN_STYLE}">`
		+ `<p>${label}</p>`
		+ `<pre>${Text.encode(source)}</pre>`
		+ '</div>';
}

function diagramName(svg: string, number: number): string
{
	const title = new DOMParser()
		.parseFromString(svg, 'image/svg+xml')
		.documentElement
		?.querySelector(':scope > title')
	;
	const name = (title?.textContent ?? '').trim();

	return name === ''
		? getMessage('DISK_VIEWER_MARKDOWN_DIAGRAM_NAME', { '#NUMBER#': String(number) })
		: name;
}

function errorBlock(source: string): string
{
	return `<pre class="disk-markdown-diagram--error">${Text.encode(source)}</pre>`;
}

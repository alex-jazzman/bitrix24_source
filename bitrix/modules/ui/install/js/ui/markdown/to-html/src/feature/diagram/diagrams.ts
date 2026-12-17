import { Event } from 'main.core';
import { type DiagramSlot } from './collect';
import { loadMermaid, drawDiagram, enqueue, isDrawable, BUSY, type MermaidApi } from './engine';
import { createDiagramBlock, watchTabStop } from './block';
import { nextTask } from '../schedule/next-task';

// Each layout blocks the main thread, so one document cannot queue an unbounded number of them.
export const MAX_DIAGRAMS = 50;

/**
 * Swaps the code blocks of diagrams for their images once ui.mermaid is loaded.
 * A block whose diagram can't be drawn keeps its source, and so do the blocks beyond MAX_DIAGRAMS
 * and the blocks left once ui.mermaid has not answered for DRAW_WAIT: those of this document and of the ones
 * rendered until it ends the diagram it did not answer for.
 * An aborted signal leaves the blocks not yet drawn as they are. Never rejects.
 * Resolves with true once every block is dealt with for good, drawn or left as its source as above;
 * false when the blocks were left because the signal was aborted, ui.mermaid did not load or did not answer,
 * so a later render may draw them.
 */
export function renderDiagrams(slots: DiagramSlot[], signal: AbortSignal | null = null): Promise<boolean>
{
	if (slots.length === 0)
	{
		return Promise.resolve(true);
	}

	// Read now, while the rendered nodes are still where the formatter put them.
	const rendered = renderedNodes(slots);
	const isDropped = (element: HTMLElement): boolean => {
		return signal?.aborted === true || isOutOfRender(element, rendered);
	};

	return enqueue(async (): Promise<boolean> => {
		// ui.mermaid is ~4MB: not loaded for blocks it would not draw anyway. A diagram keeps its number
		// in the document.
		const drawable = slots.slice(0, MAX_DIAGRAMS)
			.map((slot, index) => ({ slot, number: index + 1 }))
			.filter(({ slot }) => isDrawable(slot.source));
		if (drawable.every(({ slot }) => isDropped(slot.element)))
		{
			return signal?.aborted !== true;
		}

		const mermaid = await loadMermaid();
		if (mermaid === null)
		{
			return false;
		}

		for (const { slot, number } of drawable)
		{
			if (signal?.aborted)
			{
				// The whole render is dropped: the blocks left have nothing to wait for.
				return false;
			}

			// Sequential: mermaid keeps global render state.
			// eslint-disable-next-line no-await-in-loop
			if (!await drawSlot(mermaid, slot, number, isDropped))
			{
				// ui.mermaid is held by a render that does not end: the diagrams left would each wait for it.
				return false;
			}
		}

		// The last diagram may have been dropped by the abort.
		return signal?.aborted !== true;
	}).catch(() => false);
}

// Swaps the code block of one diagram for its image. False when ui.mermaid has not answered for DRAW_WAIT
// or still holds a diagram it did not answer for.
async function drawSlot(
	mermaid: MermaidApi,
	slot: DiagramSlot,
	number: number,
	isDropped: (element: HTMLElement) => boolean,
): Promise<boolean>
{
	try
	{
		// A task boundary per diagram lets the page paint and handle input between layouts.
		await nextTask();
		if (isDropped(slot.element))
		{
			return true;
		}

		const svg = await drawDiagram(mermaid, slot.source);
		if (svg === BUSY)
		{
			return false;
		}

		const block = svg === null ? null : createDiagramBlock(svg, slot.source, number);
		// The image has to decode before the code block goes: a broken image would leave no source to read.
		if (block !== null && await decodes(block) && !isDropped(slot.element))
		{
			replace(slot.element, block);
		}
	}
	catch
	{
		// this diagram keeps its source; the rest are still drawn
	}

	return true;
}

// A data URL the page refuses (CSP img-src, a length limit) or an SVG the image decoder rejects fails here.
// Not image.decode(): Chromium resolves it with a frame, and a hidden tab draws none, so the queue would stop.
function decodes(block: HTMLElement): Promise<boolean>
{
	const image = block.querySelector('img');
	if (image === null)
	{
		return Promise.resolve(false);
	}

	return new Promise((resolve) => {
		Event.bindOnce(image, 'load', () => resolve(true));
		Event.bindOnce(image, 'error', () => resolve(false));
		if (image.complete)
		{
			// Loaded before the listeners: a broken image has no width.
			resolve(image.naturalWidth > 0);
		}
	});
}

// Focus inside the code block, on its copy button for one, would fall back to the body.
function replace(element: HTMLElement, block: HTMLElement): void
{
	const hadFocus = element.contains(document.activeElement);
	element.replaceWith(block);
	watchTabStop(block);
	if (hadFocus)
	{
		// The user may have scrolled away since focusing the code block.
		block.focus({ preventScroll: true });
	}
}

// The code blocks and every element above them that the render itself produced.
function renderedNodes(slots: DiagramSlot[]): WeakSet<Node>
{
	const nodes = new WeakSet<Node>();
	slots.forEach(({ element }) => {
		let node: Node | null = element;
		while (node !== null && !(node instanceof DocumentFragment) && !nodes.has(node))
		{
			nodes.add(node);
			node = node.parentNode;
		}
	});

	return nodes;
}

// The caller removed the block, or a rendered element around it such as a quote or a list, from its tree:
// there is nowhere to put the image. A tree outside the document is fine, the caller may still be building
// the container to insert.
function isOutOfRender(element: HTMLElement, rendered: WeakSet<Node>): boolean
{
	return rendered.has(element.getRootNode());
}

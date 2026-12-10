import { Dom, Event, Tag, Type } from 'main.core';

import { composeOverlayRect, type OverlayRect } from './lib/geometry';
import { type FrameRect } from './protocol';

type HighlightInstance = {
	setSingleMode: (flag: boolean) => HighlightInstance,
	show: (node: HTMLElement, rect: OverlayRect) => void,
	hide: (force?: boolean) => void,
};

type HighlightConstructor = new () => HighlightInstance;

const getHighlightConstructor = (): HighlightConstructor | null => {
	const highlight = (window as any).BX?.Landing?.UI?.Highlight;

	return Type.isFunction(highlight) ? (highlight as HighlightConstructor) : null;
};

/**
 * Selection outline of a fragment inside a sandboxed frame.
 *
 * The outline is always drawn in the hosting document - the editor never puts its own chrome into
 * the untrusted one. In the editor the drawing goes through landing.ui.highlight, which is loaded
 * there anyway; without the editor stack (public page, standalone bench) the class falls back to
 * its own layer, so the extension keeps no dependency on the editor.
 */
export class PickOverlay
{
	#frame: HTMLIFrameElement;
	#rect: FrameRect | null = null;
	#highlight: HighlightInstance | null = null;
	#layout: HTMLElement | null = null;
	#listening: boolean = false;

	constructor(frame: HTMLIFrameElement)
	{
		this.#frame = frame;
	}

	show(rect: FrameRect): void
	{
		this.#rect = rect;
		this.#listen();
		this.#draw();
	}

	hide(): void
	{
		this.#rect = null;
		this.#release();

		if (this.#highlight !== null)
		{
			this.#highlight.hide();
		}

		Dom.remove(this.#layout);
		this.#layout = null;
	}

	destroy(): void
	{
		this.hide();
		this.#highlight = null;
	}

	#draw(): void
	{
		if (this.#rect === null)
		{
			return;
		}

		const frameBox: DOMRect = this.#frame.getBoundingClientRect();
		const overlay = composeOverlayRect(
			{
				top: frameBox.top,
				left: frameBox.left,
				width: frameBox.width,
				height: frameBox.height,
			},
			this.#rect,
			{
				width: window.innerWidth,
				height: window.innerHeight,
			},
		);

		if (overlay === null)
		{
			this.hide();

			return;
		}

		const highlight = this.#getHighlight();
		if (highlight !== null)
		{
			highlight.show(this.#frame, overlay);

			return;
		}

		this.#drawLayout(overlay);
	}

	#getHighlight(): HighlightInstance | null
	{
		if (this.#highlight !== null)
		{
			return this.#highlight;
		}

		const Highlight = getHighlightConstructor();
		if (Highlight === null)
		{
			return null;
		}

		// an own instance in single mode: the shared one is driven by the rest of the editor
		this.#highlight = new Highlight().setSingleMode(true);

		return this.#highlight;
	}

	#drawLayout(overlay: OverlayRect): void
	{
		if (this.#layout === null)
		{
			this.#layout = Tag.render`<div class="landing-custom-code__pick-overlay"></div>`;
			Dom.append(this.#layout, document.body);
		}

		Dom.style(this.#layout, {
			top: `${overlay.top}px`,
			left: `${overlay.left}px`,
			width: `${overlay.width}px`,
			height: `${overlay.height}px`,
		});
	}

	// the frame moves with the hosting page, so its own scroll and resize invalidate the outline
	#listen(): void
	{
		if (this.#listening)
		{
			return;
		}

		Event.bind(window, 'scroll', this.#handleViewportChange, true);
		Event.bind(window, 'resize', this.#handleViewportChange);
		this.#listening = true;
	}

	#release(): void
	{
		if (!this.#listening)
		{
			return;
		}

		Event.unbind(window, 'scroll', this.#handleViewportChange, true);
		Event.unbind(window, 'resize', this.#handleViewportChange);
		this.#listening = false;
	}

	#handleViewportChange = (): void => {
		this.#draw();
	};
}

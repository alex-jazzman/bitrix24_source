import { Dom, Event, Tag, Type } from 'main.core';
import { applyDiagramBlocks, createMarkdownFrame } from 'disk.viewer.markdown-document';

import { type DocumentModel } from '../../feature/document-model/document-model';
import {
	anchorToScrollTop,
	type DocumentAnchor,
	readDocumentAnchor,
} from '../../feature/edit-anchor/edit-anchor';
import { MeasureCopy, type Measurement } from '../../lib/measure-copy/measure-copy';

export type DocumentAreaOptions = {
	win: Window,
	// the name of the file: the title of the frame
	name: string,
	// the name of the region for a screen reader
	label: string,
};

/** A render of the server ready for the frame: its html and the drawn blocks of its diagrams. */
export type DocumentRender = {
	html: string,
	blocks: string[],
};

// The frame is as high as the measured document and a margin; its own scroll covers an undermeasure.
const FrameMarginPx = 64;

const FrameTestId = 'disk-md-viewer-frame';
const FrameClass = 'disk-md-viewer-page__document-frame';
const PendingFrameClass = 'disk-md-viewer-page__document-frame--pending';
const ModelClass: Record<DocumentModel, string> = Object.freeze({
	area: 'disk-md-viewer-page__document--area',
	frame: 'disk-md-viewer-page__document--frame',
});

type FrameShown = {
	frame: HTMLIFrameElement,
	render: DocumentRender,
	model: DocumentModel,
	// null in the frame model: the reader measures nothing
	measurement: Measurement | null,
	// the width of the region the measurement was made for
	width: number,
	settle: (isShown: boolean) => void,
};

type Premeasured = {
	render: DocumentRender,
	width: number,
	measurement: Measurement,
};

/**
 * The area of the document: one region for the whole life of the page, which shows the document in the view and the
 * preview in the editing. A new render loads in a second frame behind the shown one and takes its place on `load`;
 * a frame is never moved in the tree, moved it would load once more. In the area model the frame is as high as the
 * document measured by an invisible copy and the region scrolls it.
 */
export class DocumentArea
{
	#win: Window;
	#name: string;
	#element: HTMLElement;
	#measureHost: HTMLElement;
	#measureCopy: MeasureCopy;
	#resizeObserver: ResizeObserver | null = null;
	#listeners: Array<(measurement: Measurement) => void> = [];

	#shown: FrameShown | null = null;
	#pending: FrameShown | null = null;
	#premeasured: Premeasured | null = null;
	// the current width of the region as last seen
	#width: number = 0;
	// grows with each show and clear: an older one still measuring gives way
	#generation: number = 0;
	#isDestroyed: boolean = false;

	constructor(options: DocumentAreaOptions)
	{
		this.#win = options.win;
		this.#name = options.name;
		this.#element = Tag.render`
			<section
				class="disk-md-viewer-page__document"
				role="region"
				tabindex="0"
				data-testid="disk-md-document"
			></section>
		`;
		this.setLabel(options.label);
		this.#measureHost = Tag.render`<div></div>`;
		Dom.append(this.#measureHost, this.#element);
		this.#measureCopy = new MeasureCopy(this.#measureHost);
		this.#measureCopy.onRemeasure((measurement: Measurement): void => {
			this.#applyMeasurement(measurement);
		});
		this.#observeResize();
	}

	getElement(): HTMLElement
	{
		return this.#element;
	}

	setLabel(text: string): void
	{
		Dom.attr(this.#element, 'aria-label', text);
	}

	/**
	 * Resolves true once the render is shown, false if another render or a clear took its place first.
	 * In the area model the frame is shown on its `load` and the first measurement.
	 */
	async show(render: DocumentRender, model: DocumentModel): Promise<boolean>
	{
		if (this.#isDestroyed)
		{
			return false;
		}

		this.#generation++;
		const generation = this.#generation;
		this.#dropPending();

		const width = this.#element.clientWidth;
		this.#width = width;
		const measurement = model === 'area' ? await this.#measure(render, width) : null;
		if (generation !== this.#generation)
		{
			return false;
		}

		const frame = createMarkdownFrame(applyDiagramBlocks(render.html, render.blocks), this.#name);
		Dom.addClass(frame, [FrameClass, PendingFrameClass]);
		Dom.attr(frame, 'tabindex', '-1');
		if (measurement !== null)
		{
			setFrameHeight(frame, measurement);
		}

		return new Promise((resolve: (isShown: boolean) => void): void => {
			const pending: FrameShown = { frame, render, model, measurement, width, settle: resolve };
			this.#pending = pending;
			Event.bind(frame, 'load', (): void => {
				this.#swap(pending);
			});
			Dom.append(frame, this.#element);
		});
	}

	getFrame(): HTMLIFrameElement | null
	{
		return this.#shown?.frame ?? null;
	}

	getModel(): DocumentModel | null
	{
		return this.#shown?.model ?? null;
	}

	getMeasurement(): Measurement | null
	{
		return this.#shown?.measurement ?? null;
	}

	/** Returns the way to stop listening: the area outlives each preview that listens to it. */
	onMeasured(listener: (measurement: Measurement) => void): () => void
	{
		this.#listeners.push(listener);

		return (): void => {
			this.#listeners = this.#listeners.filter((item) => item !== listener);
		};
	}

	/** The shown render is measured at the current width of the region, or taken from the measurement made ahead. */
	async remeasure(): Promise<void>
	{
		const shown = this.#shown;
		if (shown === null || shown.model !== 'area')
		{
			return;
		}

		const width = this.#element.clientWidth;
		this.#width = width;
		const measurement = await this.#measure(shown.render, width);
		if (this.#shown === shown && this.#pending === null)
		{
			shown.width = width;
			this.#applyMeasurement(measurement);
		}
	}

	/** The copy measures the shown render at the width the region is about to get; the frame is not touched. */
	async premeasure(width: number): Promise<void>
	{
		const shown = this.#shown;
		if (shown === null || shown.model !== 'area')
		{
			return;
		}

		const measurement = await this.#measureCopy.measure(shown.render.html, shown.render.blocks, width);
		if (this.#shown === shown)
		{
			this.#premeasured = { render: shown.render, width, measurement };
		}
	}

	readAnchor(): DocumentAnchor | null
	{
		const measurement = this.getMeasurement();

		return measurement === null ? null : readDocumentAnchor(measurement, this.#element.scrollTop);
	}

	applyAnchor(anchor: DocumentAnchor): void
	{
		const measurement = this.getMeasurement();
		if (measurement !== null)
		{
			this.#element.scrollTop = anchorToScrollTop(measurement, anchor);
		}
	}

	/** What scrolls the document: the region in the area model, the frame itself in the frame model. */
	getScroller(): HTMLElement
	{
		const shown = this.#shown;

		return shown !== null && shown.model === 'frame' ? shown.frame : this.#element;
	}

	setHidden(isHidden: boolean): void
	{
		Dom.style(this.#element, 'display', isHidden ? 'none' : null);
	}

	setInert(isInert: boolean): void
	{
		this.#element.inert = isInert;
	}

	/** No render is shown and none is on its way. */
	clear(): void
	{
		this.#generation++;
		this.#dropPending();
		const shown = this.#shown;
		this.#shown = null;
		this.#premeasured = null;
		shown?.frame.remove();
		Dom.removeClass(this.#element, Object.values(ModelClass));
		this.#element.scrollTop = 0;
	}

	destroy(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		this.clear();
		this.#isDestroyed = true;
		this.#listeners = [];
		this.#resizeObserver?.disconnect();
		this.#resizeObserver = null;
		this.#measureCopy.destroy();
		this.#element.remove();
	}

	#swap(pending: FrameShown): void
	{
		if (this.#pending !== pending)
		{
			return;
		}

		const previous = this.#shown?.frame ?? null;
		const hadFocus = previous !== null && previous.ownerDocument.activeElement === previous;

		this.#pending = null;
		this.#shown = pending;
		this.#premeasured = null;
		Dom.removeClass(pending.frame, PendingFrameClass);
		Dom.attr(pending.frame, 'data-testid', FrameTestId);
		Dom.removeClass(this.#element, Object.values(ModelClass));
		Dom.addClass(this.#element, ModelClass[pending.model]);
		previous?.remove();
		if (hadFocus)
		{
			this.#element.focus({ preventScroll: true });
		}

		pending.settle(true);
		if (pending.measurement !== null)
		{
			this.#notify(pending.measurement);
		}

		// the region was resized while the frame loaded: its measurement is of the former width
		if (pending.model === 'area' && this.#width !== pending.width && this.#width !== 0)
		{
			void this.remeasure();
		}
	}

	#dropPending(): void
	{
		const pending = this.#pending;
		this.#pending = null;
		pending?.frame.remove();
		pending?.settle(false);
	}

	async #measure(render: DocumentRender, width: number): Promise<Measurement>
	{
		const premeasured = this.#premeasured;
		if (premeasured !== null && premeasured.render === render && premeasured.width === width)
		{
			return premeasured.measurement;
		}

		return this.#measureCopy.measure(render.html, render.blocks, width);
	}

	/** A new measurement of the frame being loaded, or of the shown one: images of the copy came, say. */
	#applyMeasurement(measurement: Measurement): void
	{
		const target = this.#pending ?? this.#shown;
		if (target === null || target.model !== 'area')
		{
			return;
		}

		target.measurement = measurement;
		setFrameHeight(target.frame, measurement);
		if (target === this.#shown)
		{
			this.#notify(measurement);
		}
	}

	#notify(measurement: Measurement): void
	{
		this.#listeners.forEach((listener) => listener(measurement));
	}

	#observeResize(): void
	{
		const Observer = (this.#win as unknown as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver
			?? globalThis.ResizeObserver;
		if (!Type.isFunction(Observer))
		{
			return;
		}

		this.#resizeObserver = new Observer((): void => {
			this.#onResize();
		});
		this.#resizeObserver.observe(this.#element);
	}

	#onResize(): void
	{
		const width = this.#element.clientWidth;
		if (width === this.#width || width === 0)
		{
			return;
		}

		this.#width = width;
		// the frame being loaded is remeasured once it is shown
		if (this.#pending === null)
		{
			void this.remeasure();
		}
	}
}

function setFrameHeight(frame: HTMLIFrameElement, measurement: Measurement): void
{
	Dom.style(frame, 'height', `${Math.ceil(measurement.height) + FrameMarginPx}px`);
}

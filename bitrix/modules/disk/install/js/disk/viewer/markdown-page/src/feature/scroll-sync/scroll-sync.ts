import { Event } from 'main.core';

import {
	buildSyncMap,
	type LinePosition,
	type Measurement,
	type SyncMap,
	type TopLevelBlocks,
} from '../../lib/block-map/block-map';

/** The part of EXT-03 (disk.markdown-editor) the sync uses: it never touches the selection or the focus. */
export type ScrollSyncEditor = {
	getTopLevelBlocks(): TopLevelBlocks,
	getFirstVisibleLine(): LinePosition,
	scrollToLine(position: LinePosition, offsetPx: number): void,
};

export type ScrollSyncOptions = {
	editor: ScrollSyncEditor,
	// the scrolled area of the preview; the top of the measured document is the top of its content
	scroller: HTMLElement,
	raf?: (callback: () => void) => number,
};

type Side = 'editor' | 'preview';

/**
 * Two-way scroll of the editor and the preview (AC-006). The side scrolled without a mark leads: the first
 * visible line of the leading side is put at the top of the other one by the map of blocks. The scroll the sync
 * makes is marked until its own event has passed (the frame after the next one), so no counter sync follows.
 */
export class ScrollSync
{
	#editor: ScrollSyncEditor;
	#scroller: HTMLElement;
	#raf: (callback: () => void) => number;

	#layout: Measurement | null = null;
	#map: SyncMap | null = null;
	// the side whose scroll was made by the sync and whose event is not to be followed
	#marked: Side | null = null;
	// grows with each mark: an older pending unmark does not drop a newer mark
	#markId: number = 0;
	// the position the sync gave the preview, its late event is not a scroll of the user
	#previewTop: number | null = null;
	#isDestroyed: boolean = false;

	#onPreviewScroll = (): void => this.#followPreview();

	constructor(options: ScrollSyncOptions)
	{
		this.#editor = options.editor;
		this.#scroller = options.scroller;
		this.#raf = options.raf ?? ((callback) => window.requestAnimationFrame(callback));
		Event.bind(this.#scroller, 'scroll', this.#onPreviewScroll, { passive: true });
	}

	/** A new measurement of the document: the map is rebuilt, the scroll positions stay. */
	setLayout(measurement: Measurement): void
	{
		this.#layout = measurement;
		this.#map = null;
	}

	/** The top-level blocks of the editor may differ: the map is rebuilt, the scroll positions stay. */
	onBlocksChanged(): void
	{
		this.#map = null;
	}

	onEditorScroll(): void
	{
		if (this.#isDestroyed || this.#marked === 'editor')
		{
			return;
		}

		this.#putPreviewAtEditor();
	}

	/** After a new render: the preview goes to the first visible block of the editor. */
	anchorToEditor(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		this.#putPreviewAtEditor();
	}

	destroy(): void
	{
		this.#isDestroyed = true;
		Event.unbind(this.#scroller, 'scroll', this.#onPreviewScroll);
		this.#layout = null;
		this.#map = null;
	}

	#followPreview(): void
	{
		if (this.#isDestroyed || this.#marked === 'preview')
		{
			return;
		}

		const top = this.#scroller.scrollTop;
		if (this.#previewTop !== null && Math.abs(top - this.#previewTop) < 1)
		{
			return;
		}

		this.#previewTop = null;
		const map = this.#getMap();
		if (map === null)
		{
			return;
		}

		this.#mark('editor');
		this.#editor.scrollToLine(map.toEditorLine(top), 0);
	}

	#putPreviewAtEditor(): void
	{
		const map = this.#getMap();
		if (map === null)
		{
			return;
		}

		const top = Math.max(0, map.toDocY(this.#editor.getFirstVisibleLine()));
		this.#mark('preview');
		this.#scroller.scrollTop = top;
		// the browser may round or clamp the value
		this.#previewTop = this.#scroller.scrollTop;
	}

	#getMap(): SyncMap | null
	{
		if (this.#layout === null)
		{
			return null;
		}

		this.#map ??= buildSyncMap(this.#editor.getTopLevelBlocks(), this.#layout);

		return this.#map;
	}

	#mark(side: Side): void
	{
		this.#marked = side;
		this.#markId++;
		const markId = this.#markId;
		// the event of a scroll made now comes at the latest in the scroll steps of the next frame
		this.#raf(() => this.#raf(() => {
			if (this.#markId === markId)
			{
				this.#marked = null;
			}
		}));
	}
}

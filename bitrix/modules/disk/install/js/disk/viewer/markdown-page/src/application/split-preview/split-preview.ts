import { Dom, Event, Loc, Tag, Type } from 'main.core';
import { type DiagramCache, renderDiagramBlocks } from 'disk.viewer.markdown-document';

import { PreviewRender, type PreviewOutcome, sourceBytes } from '../../feature/preview-render/preview-render';
import { ScrollSync, type ScrollSyncEditor } from '../../feature/scroll-sync/scroll-sync';
import {
	type EditTarget,
	type PreviewData,
	PreviewErrorCode,
	type ServiceResult,
} from '../../infrastructure/service/markdown-editor/types';
import { type Measurement } from '../../lib/measure-copy/measure-copy';
import { type Scheduler } from '../../lib/scheduler/scheduler';
import { type EditOptions } from '../../model/page-state/types';
import { type DocumentArea } from '../document-area/document-area';

/** What the split view asks of the editor: its text and what the two-way scroll needs. */
export type SplitPreviewEditor = ScrollSyncEditor & {
	getText(): string,
};

export type SplitPreviewService = {
	preview(target: EditTarget, contentBase64: string): Promise<ServiceResult<PreviewData>>,
};

export type SplitPreviewOptions = {
	win: Window,
	editor: SplitPreviewEditor,
	target: EditTarget,
	edit: EditOptions,
	hasBom: boolean,
	service: SplitPreviewService,
	scheduler: Scheduler,
	// the area of the document of the page: the preview shows its renders there and never takes it down
	area: DocumentArea,
	// the page owns the visibility of the area: the preview only asks to hide it or to show it again
	onAreaVisibility: (isVisible: boolean) => void,
	mediaQuery?: string,
	// the render of the opened revision the view already has: shown at once while the text is unchanged
	initialRender?: PreviewData | null,
};

// Not narrower than the threshold is wide: min-width includes the threshold itself.
export const SplitPreviewMediaQuery = '(min-width: 1024px)';

export const PreviewPhrases = Object.freeze({
	region: 'DISK_MARKDOWN_PAGE_PREVIEW_REGION_ARIA',
	loading: 'DISK_MARKDOWN_PAGE_PREVIEW_LOADING_ARIA',
	sizeLimit: 'DISK_MARKDOWN_PAGE_PREVIEW_SIZE_LIMIT',
	error: 'DISK_MARKDOWN_PAGE_PREVIEW_ERROR',
	previewTooLarge: 'DISK_MARKDOWN_PAGE_PREVIEW_TOO_LARGE',
});

// the name of the area in the view: given back once the preview is over
const DocumentRegionPhrase = 'DISK_MARKDOWN_PAGE_DOCUMENT_REGION_ARIA';

const ColumnMessageClass = 'disk-md-viewer-page__preview--message';

/**
 * The split view of the editing mode: in a window not narrower than the threshold, the editor on the left and the
 * preview of its unsaved text on the right (AC-001, AC-010). The preview is rendered by the server and shown in the
 * area of the document of the page (AC-005), where the next render takes the place of the shown one on its `load`;
 * the area is scrolled together with the editor (AC-006). The column of the preview is a node of its own over the
 * area: it is always shown in a wide window (AC-014), its message tells why there is no render.
 */
export class SplitPreview
{
	#win: Window;
	#editor: SplitPreviewEditor;
	#area: DocumentArea;
	#onAreaVisibility: (isVisible: boolean) => void;
	#mediaQuery: string;
	#hasBom: boolean;
	// the threshold of the preview in bytes of UTF-8, the BOM included: a text over it is not rendered
	#previewMaxBytes: number;
	#render: PreviewRender;
	#diagramCache: DiagramCache = new Map();

	#host: HTMLElement | null = null;
	#media: MediaQueryList | null = null;
	#column: HTMLElement | null = null;
	#status: HTMLElement | null = null;
	#message: HTMLElement | null = null;
	// lives while the preview is shown in a wide window
	#scrollSync: ScrollSync | null = null;
	// what the page was last asked about the area; null - nothing asked yet
	#isAreaVisible: boolean | null = null;

	#isSuspended: boolean = false;
	// the server turned the feature off, or the editing ended: nothing comes back until the next entry
	#isOff: boolean = false;
	#isRendering: boolean = false;
	// grows with each outcome: an older one still drawing its diagrams or loading gives way
	#generation: number = 0;
	// what the area shows or is about to show; an outcome of the same render draws no new frame
	#latest: PreviewData | null = null;
	#initialRender: PreviewData | null;
	#stopListeningToArea: () => void;

	constructor(options: SplitPreviewOptions)
	{
		this.#win = options.win;
		this.#editor = options.editor;
		this.#area = options.area;
		this.#onAreaVisibility = options.onAreaVisibility;
		this.#mediaQuery = options.mediaQuery ?? SplitPreviewMediaQuery;
		this.#initialRender = options.initialRender ?? null;
		this.#hasBom = options.hasBom;
		this.#previewMaxBytes = Math.min(options.edit.previewMaxSize ?? options.edit.maxSize, options.edit.maxSize);
		this.#render = new PreviewRender({
			scheduler: options.scheduler,
			getText: (): string => this.#editor.getText(),
			hasBom: options.hasBom,
			maxBytes: options.edit.maxSize,
			previewMaxBytes: this.#previewMaxBytes,
			send: (contentBase64: string): Promise<ServiceResult<PreviewData>> => {
				this.#setBusy(true);

				return options.service.preview(options.target, contentBase64);
			},
			onOutcome: (outcome: PreviewOutcome): void => {
				void this.#applyOutcome(outcome);
			},
		});
		this.#stopListeningToArea = this.#area.onMeasured((measurement: Measurement): void => {
			this.#scrollSync?.setLayout(measurement);
		});
	}

	mount(host: HTMLElement): void
	{
		if (this.#host !== null || this.#isOff)
		{
			return;
		}

		this.#host = host;
		this.#area.setLabel(getMessage(PreviewPhrases.region));
		this.#media = this.#win.matchMedia(this.#mediaQuery);
		Event.bind(this.#media, 'change', this.#onMediaChange);
		this.#layout();
	}

	/** The text may have changed. */
	notifyChange(): void
	{
		this.#initialRender = null;
		this.#render.notifyChange();
	}

	onBlocksChanged(): void
	{
		this.#scrollSync?.onBlocksChanged();
	}

	onEditorScroll(): void
	{
		this.#scrollSync?.onEditorScroll();
	}

	/** No render is asked and no answer is shown; the layout stays as it is. */
	suspend(): void
	{
		this.#isSuspended = true;
		this.#stopRendering();
	}

	/** The current text is rendered at once where the preview is shown. */
	resume(): void
	{
		this.#isSuspended = false;
		this.#layout();
	}

	/** The editing is over: the column goes, the area is given back with its current frame. Safe to call twice. */
	stop(): void
	{
		this.#turnOff();
		this.#stopListeningToArea();
		if (this.#media !== null)
		{
			Event.unbind(this.#media, 'change', this.#onMediaChange);
			this.#media = null;
		}
	}

	#onMediaChange = (): void => {
		this.#layout();
	};

	#isWide(): boolean
	{
		return this.#media?.matches === true;
	}

	#layout(): void
	{
		if (this.#isOff || this.#host === null)
		{
			return;
		}

		if (!this.#isWide())
		{
			// the area stays under the editor in a narrow window: only a hidden one is asked back
			this.#stopRendering();
			this.#removeColumn();
			if (this.#isAreaVisible === false)
			{
				this.#askArea(true);
			}

			return;
		}

		this.#ensureColumn();
		this.#attachArea();
		if (this.#message === null)
		{
			this.#askArea(true);
		}

		if (!this.#isSuspended && !this.#isRendering)
		{
			this.#isRendering = true;
			this.#showInitialRender();
			this.#render.start();
		}
	}

	/**
	 * The text is still that of the revision the view rendered: its render is shown without waiting for the
	 * server (AC-001); in the area model the area already shows it and no new frame is drawn. The render of the
	 * text is asked all the same and replaces it only if it differs. A text over the threshold shows the message
	 * instead (AC-008): its render is neither shown nor measured.
	 */
	#showInitialRender(): void
	{
		const initial = this.#initialRender;
		this.#initialRender = null;
		if (initial === null)
		{
			return;
		}

		const text = this.#editor.getText();
		if (sourceBytes(text, this.#hasBom) > this.#previewMaxBytes)
		{
			return;
		}

		if (this.#area.getModel() === 'area' && this.#area.getFrame() !== null)
		{
			this.#latest = { html: initial.html, diagrams: initial.diagrams };

			return;
		}

		// the view shows it in the frame model (AC-002): the render goes to the area model in a frame of its own
		void this.#applyOutcome({ kind: 'rendered', ...initial, text });
	}

	#stopRendering(): void
	{
		this.#isRendering = false;
		this.#latest = null;
		this.#generation++;
		this.#render.stop();
		this.#setBusy(false);
	}

	#turnOff(): void
	{
		const wasMounted = this.#host !== null && !this.#isOff;
		this.#isOff = true;
		this.#stopRendering();
		this.#removeColumn();
		if (this.#isAreaVisible === false)
		{
			this.#askArea(true);
		}

		if (wasMounted)
		{
			this.#area.setLabel(getMessage(DocumentRegionPhrase));
		}
	}

	#askArea(isVisible: boolean): void
	{
		if (this.#isAreaVisible === isVisible)
		{
			return;
		}

		this.#isAreaVisible = isVisible;
		this.#onAreaVisibility(isVisible);
	}

	#ensureColumn(): void
	{
		if (this.#column !== null)
		{
			return;
		}

		this.#status = Tag.render`<p class="disk-md-viewer-page__loading"></p>`;
		const column: HTMLElement = Tag.render`
			<div class="disk-md-viewer-page__preview" data-testid="disk-md-preview"></div>
		`;
		this.#column = column;
		Dom.append(column, this.#host as HTMLElement);
	}

	#removeColumn(): void
	{
		this.#detachArea();
		this.#removeMessage();
		this.#column?.remove();
		this.#column = null;
		this.#status = null;
	}

	/** The area is the preview: it is scrolled together with the editor. */
	#attachArea(): void
	{
		if (this.#scrollSync !== null)
		{
			return;
		}

		this.#scrollSync = new ScrollSync({ editor: this.#editor, scroller: this.#area.getElement() });
		const measurement = this.#area.getMeasurement();
		if (measurement !== null)
		{
			this.#scrollSync.setLayout(measurement);
		}
	}

	#detachArea(): void
	{
		this.#scrollSync?.destroy();
		this.#scrollSync = null;
	}

	#setBusy(isBusy: boolean): void
	{
		const status = this.#status;
		if (isBusy && status !== null && this.#scrollSync !== null)
		{
			status.textContent = getMessage(PreviewPhrases.loading);
			Dom.append(status, this.#column as HTMLElement);
			Dom.attr(this.#area.getElement(), 'aria-busy', 'true');

			return;
		}

		status?.remove();
		Dom.attr(this.#area.getElement(), 'aria-busy', null);
	}

	async #applyOutcome(outcome: PreviewOutcome): Promise<void>
	{
		if (outcome.kind === 'rendered' && isSameRender(this.#latest, outcome))
		{
			this.#setBusy(false);

			return;
		}

		this.#latest = outcome.kind === 'rendered' ? { html: outcome.html, diagrams: outcome.diagrams } : null;
		this.#generation++;
		const generation = this.#generation;
		this.#setBusy(false);

		if (outcome.kind === 'too-large')
		{
			this.#showMessage(outcome.reason === 'preview' ? PreviewPhrases.previewTooLarge : PreviewPhrases.sizeLimit);

			return;
		}

		if (outcome.kind === 'failed')
		{
			if (outcome.code === PreviewErrorCode.featureDisabled)
			{
				// the emergency switch of the portal, not a mistake of the user: the preview just goes
				this.#turnOff();

				return;
			}

			this.#showMessage(getFailureMessage(outcome.code));

			return;
		}

		const blocks = await renderDiagramBlocks(outcome.diagrams, this.#diagramCache);
		if (generation !== this.#generation || this.#scrollSync === null)
		{
			// a stale render keeps its hands off the cache: the current one may need what it would drop
			return;
		}

		pruneDiagramCache(this.#diagramCache, outcome.diagrams);
		// a hidden area has no width to measure the render at: the message gives way to the render at once
		this.#removeMessage();
		this.#askArea(true);
		const isShown = await this.#area.show({ html: outcome.html, blocks }, 'area');
		if (isShown && generation === this.#generation)
		{
			this.#scrollSync?.anchorToEditor();
		}
	}

	/** No render to show: the column tells why, the area is hidden with its frame. */
	#showMessage(code: string): void
	{
		const column = this.#column;
		if (column === null || this.#scrollSync === null)
		{
			return;
		}

		this.#removeMessage();
		const message: HTMLElement = Tag.render`
			<p class="disk-md-viewer-page__preview-message" role="status" data-testid="disk-md-preview-message"></p>
		`;
		message.textContent = getMessage(code);
		this.#message = message;
		Dom.addClass(column, ColumnMessageClass);
		Dom.append(message, column);
		this.#askArea(false);
	}

	#removeMessage(): void
	{
		this.#message?.remove();
		this.#message = null;
		if (this.#column !== null)
		{
			Dom.removeClass(this.#column, ColumnMessageClass);
		}
	}
}

function isSameRender(latest: PreviewData | null, render: PreviewData): boolean
{
	return latest !== null
		&& latest.html === render.html
		&& latest.diagrams.length === render.diagrams.length
		&& latest.diagrams.every((source: string, index: number) => source === render.diagrams[index]);
}

/** Only the sources of the last render stay: the cache does not grow with every diagram ever typed. */
function pruneDiagramCache(cache: DiagramCache, diagrams: string[]): void
{
	const kept = new Set(diagrams);
	[...cache.keys()].forEach((source: string): void => {
		if (!kept.has(source))
		{
			cache.delete(source);
		}
	});
}

function getFailureMessage(code: string): string
{
	switch (code)
	{
		case PreviewErrorCode.previewTooLarge:
			return PreviewPhrases.previewTooLarge;
		case PreviewErrorCode.sizeLimit:
			return PreviewPhrases.sizeLimit;
		default:
			return PreviewPhrases.error;
	}
}

function getMessage(code: string): string
{
	const message = Loc.getMessage(code);

	return Type.isStringFilled(message) ? message : '';
}

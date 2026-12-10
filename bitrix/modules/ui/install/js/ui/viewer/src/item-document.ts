import {
	Text,
	Tag,
	Uri,
	Loc,
	Dom,
	Reflection,
	Event,
	Runtime,
	ajax,
	focus,
	util,
} from 'main.core';
import { EventEmitter } from 'main.core.events';

import { type Controller } from './controller';
import {
	Item,
	type ItemOptions,
	type ItemResponse,
	type ViewerAction,
	type ViewerNode,
} from './item';
import { PrintService, type PrintDocument, type PrintPage, type PrintViewport } from './document/print-service';
import { getPageLayerStyle } from './document/page-layer-style';

export type PdfViewport = PrintViewport & { clone(options: { dontFlip: boolean }): PdfViewport };
export type PdfPage = Omit<PrintPage, 'getViewport' | 'render'> & {
	pageNumber: number,
	getViewport(options: { scale: number, rotation?: number }): PdfViewport,
	render: PrintPage['render'] & ((context: {
		canvasContext: CanvasRenderingContext2D | null, viewport: PdfViewport,
	}) => { promise: Promise<unknown> }),
	getAnnotations(): Promise<unknown[]>,
	streamTextContent(): unknown,
};
export type PdfDocument = Omit<PrintDocument, 'getPage'> & {
	getPage(pageNumber: number): Promise<PdfPage>,
	destroy(): Promise<void>,
};
type PdfjsLayer = { render(options?: Record<string, unknown>): { promise: Promise<unknown> } };
type PdfLinkService = { setDocument(pdf: PdfDocument): void };
export type PdfjsApi = {
	GlobalWorkerOptions: { workerSrc: string },
	getDocument(source: string | Uri | ArrayBuffer | null | undefined): { promise: Promise<PdfDocument> },
	AnnotationLayer: new(options: Record<string, unknown>) => PdfjsLayer,
	TextLayer: new(options: Record<string, unknown>) => PdfjsLayer,
	PDFLinkService: new() => PdfLinkService,
};

export const DEFAULT_SCALE = 1.4;
export const SCALE_MIN = 0.5;
export const SCALE_MAX = 3;

const PAGES_TO_PRELOAD = 3;

function isInvalidPdf(error: unknown): boolean
{
	return (error as { name?: unknown } | null)?.name === 'InvalidPDFException';
}

function logError(error: unknown): void
{
	console.error(error);
}

// noinspection JSClosureCompilerSyntax
/**
 * @memberof BX.UI.Viewer
 * @extends BX.UI.Viewer.Item
 */
export class Document extends Item
{
	static #loadingLibraryPromise: Promise<PdfjsApi> | null = null;
	#pdfjs: PdfjsApi | null = null;
	#pageNumber: number = 1;
	#firstPageHeight: number | null = null;
	#loadingDocumentPromise: Promise<PdfDocument> | null = null;
	#updatingScalePromise: Promise<void | unknown[]> | null = null;
	#pdfSrc: string | Uri | ArrayBuffer | null | undefined;
	#controlsEvent: MouseEvent | null = null;
	#controlsTimeoutId: number | null = null;
	#renderGeneration: number = 0;

	declare pdfDocument: PdfDocument | null | undefined;
	pdfPages: Record<number, PdfPage> = {};
	scale: number = DEFAULT_SCALE;
	pdfRenderedPages: Record<number, PdfPage | Promise<PdfPage>> = {};
	lastRenderedPdfPage: number | null = 0;
	declare contentNode: HTMLDivElement | undefined;
	declare previewHtml: HTMLElement | undefined;
	extraActions: HTMLElement | null = null;
	disableAnnotationLayer: boolean = true;

	declare printer: PrintService | undefined;
	#isPrinting: boolean = false;
	declare firstWidthDocumentPage: number | undefined;

	constructor(rawOptions?: ItemOptions & { scale?: number })
	{
		super(rawOptions);

		const options = rawOptions || {};

		this.scale = options.scale || DEFAULT_SCALE;
	}

	setPropertiesByNode(node: ViewerNode): void
	{
		super.setPropertiesByNode(node);

		this.disableAnnotationLayer = Object.prototype.hasOwnProperty.call(node.dataset, 'disableAnnotationLayer')
			? true
			: this.disableAnnotationLayer
		;
	}

	applyReloadOptions(options?: unknown): void
	{
		(this.controller as Controller).unsetCachedData(this.src);
	}

	listContainerModifiers(): Array<string>
	{
		const result = [
			'ui-viewer-document',
		];
		if ((this.controller as Controller).stretch)
		{
			result.push('--stretch');
		}

		return result;
	}

	setSrc(src: string | Uri): this
	{
		this.src = src;
		this.#pdfSrc = null;

		return this.#resetState();
	}

	setPdfSource(pdfSource: string | Uri | ArrayBuffer): this
	{
		this.#pdfSrc = pdfSource;

		return this.#resetState();
	}

	#resetState(): this
	{
		this.pdfRenderedPages = {};
		this.lastRenderedPdfPage = null;
		this.pdfDocument = null;
		this.#loadingDocumentPromise = null;
		this.pdfPages = {};
		this.#firstPageHeight = null;
		this.setPageNumber(1);
		this.#cancelPrint();

		return this;
	}

	#cancelPrint(): void
	{
		if (!this.printer)
		{
			return;
		}

		this.hidePrintProgress();
		this.printer.destroy();
		this.printer = undefined;
		this.#isPrinting = false;
	}

	loadLibrary(): Promise<PdfjsApi>
	{
		if (Document.#loadingLibraryPromise !== null)
		{
			return Document.#loadingLibraryPromise;
		}
		Document.#loadingLibraryPromise = new Promise<PdfjsApi>((resolve, reject) => {
			(Runtime.loadExtension('ui.pdfjs') as unknown as Promise<PdfjsApi>).then((pdfjs) => {
				if (!pdfjs.GlobalWorkerOptions.workerSrc)
				{
					// eslint-disable-next-line no-param-reassign -- pdf.js takes its worker from this shared option
					pdfjs.GlobalWorkerOptions.workerSrc = '/bitrix/js/ui/pdfjs/dist/pdfjs.worker.bundle.js';
				}

				Document.#loadingLibraryPromise = null;

				resolve(pdfjs);
			})
				.catch((error) => {
					// A failed load is not kept, so the next document requests pdf.js again
					Document.#loadingLibraryPromise = null;
					reject(error);
				});
		});

		return Document.#loadingLibraryPromise;
	}

	loadData(): Promise<this>
	{
		return new Promise((resolve, reject) => {
			const rejectWithError = (): void => {
				// eslint-disable-next-line prefer-promise-reject-errors -- the controller reads reason.item
				reject({ item: this, type: 'error' });
			};

			if (this.#pdfSrc)
			{
				this.#resolveWhenLibraryLoaded(resolve, rejectWithError);

				return;
			}

			const ajaxPromise = ajax.promise({
				url: Uri.addParam(String(this.src), { ts: 'bxviewer' }),
				method: 'GET',
				dataType: 'json',
				headers: [
					{
						name: 'BX-Viewer-src',
						value: this.src,
					},
					{
						name: 'BX-Viewer',
						value: 'document',
					},
				],
			});

			ajaxPromise.then((response: ItemResponse) => {
				if (!response || !response.data)
				{
					this.isTransforming = false;
					// eslint-disable-next-line prefer-promise-reject-errors -- the controller reads reason.item
					reject({
						item: this,
						message: Loc.getMessage('JS_UI_VIEWER_ITEM_TRANSFORMATION_ERROR_1', {
							'#DOWNLOAD_LINK#': Text.encode(String(this.getSrc())),
						}) as string,
						type: 'error',
					});

					return;
				}

				if (Object.prototype.hasOwnProperty.call(response.data, 'pullTag'))
				{
					if (!this.isTransforming)
					{
						this.registerTransformationHandler(response.data.pullTag);
					}
					this.isTransforming = true;
				}

				if (response.data.data && response.data.data.src)
				{
					this.isTransforming = false;
					this.#pdfSrc = response.data.data.src;
					this.#resolveWhenLibraryLoaded(resolve, rejectWithError);
				}
			}).catch(rejectWithError);
		});
	}

	#resolveWhenLibraryLoaded(resolve: (item: this) => void, reject: () => void): void
	{
		this.loadLibrary().then((pdfjs) => {
			this.#pdfjs = pdfjs;
			resolve(this);
		}).catch((e) => {
			console.error('Load pdf library error', e);
			reject();
		});
	}

	render(): HTMLDivElement
	{
		(this.controller as Controller).showLoading();

		this.contentNode = Tag.render`
			<div
				class="ui-viewer-item-document-content"
				style="--scale-factor: ${this.scale};"
				tabindex="2208"
			></div>
		`;

		const handleScroll = Runtime.throttle(this.handleScrollDocument.bind(this), 100);
		Event.bind(this.contentNode as HTMLDivElement, 'scroll', handleScroll);

		return this.contentNode as HTMLDivElement;
	}

	getNakedActions(): ViewerAction[]
	{
		const nakedActions = super.getNakedActions();

		return this.insertPrintBeforeInfo(nakedActions);
	}

	insertPrintBeforeInfo(rawActions: ViewerAction[]): ViewerAction[]
	{
		let actions = rawActions || [];

		let infoIndex = null;
		for (const [i, action] of actions.entries())
		{
			if (action.type === 'info')
			{
				infoIndex = i;
			}
		}

		const printAction = {
			type: 'print',
			action: this.print.bind(this),
		};

		if (infoIndex === null)
		{
			actions.push(printAction);
		}
		else
		{
			actions = util.insertIntoArray(actions, infoIndex, printAction);
		}

		return actions;
	}

	renderExtraActions(): HTMLElement
	{
		if (this.extraActions === null)
		{
			this.extraActions = Tag.render`
				<div class="ui-viewer-extra-actions">
					<div 
						class="ui-viewer-action-btn" 
						onclick="${this.zoomOut.bind(this)}"
						title="${Text.encode(Loc.getMessage('JS_UI_VIEWER_SINGLE_DOCUMENT_SCALE_ZOOM_OUT') as string)}"
					>
						<div class="ui-icon-set --zoom-out ui-viewer-action-btn-icon"></div>
					</div>
					<div 
						class="ui-viewer-action-btn" 
						onclick="${this.zoomIn.bind(this)}" 
						title="${Text.encode(Loc.getMessage('JS_UI_VIEWER_SINGLE_DOCUMENT_SCALE_ZOOM_IN') as string)}"
					>
						<div class="ui-icon-set --zoom-in ui-viewer-action-btn-icon"></div>
					</div>
					<div 
						class="ui-viewer-action-btn" 
						onclick="${this.print.bind(this)}" 
						title="${Text.encode(Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_PRINT') as string)}"
					>
						<div class="ui-icon-set --print-1 ui-viewer-action-btn-icon"></div>
					</div>
				</div>
			`;
		}

		return this.extraActions as HTMLElement;
	}

	zoomIn(): void
	{
		const newScale = Math.min(SCALE_MAX, Math.max(SCALE_MIN, this.scale * 1.1));
		this.#updateScaleAndControls(newScale);
	}

	zoomOut(): void
	{
		const newScale = Math.min(SCALE_MAX, Math.max(SCALE_MIN, this.scale * 0.9));
		this.#updateScaleAndControls(newScale);
	}

	#updateScaleAndControls(scale: number): void
	{
		const renderGeneration = this.#renderGeneration;
		void this.updateScale(scale).then(() => {
			// The controls belong to another file once this document is hidden
			if (renderGeneration === this.#renderGeneration)
			{
				(this.controller as Controller).adjustControlsSize(this.getContentWidth());
			}
		});
	}

	getFirstDocumentPageHeight(): Promise<number>
	{
		if (this.#firstPageHeight)
		{
			return Promise.resolve(this.#firstPageHeight);
		}

		return new Promise((resolve) => {
			this.getDocumentPage(this.pdfDocument as PdfDocument, 1).then((page) => {
				const viewport = this.#getViewport(page);
				this.#firstPageHeight = viewport.height;

				resolve(this.#firstPageHeight);
			}).catch(logError);
		});
	}

	handleScrollDocument(event: Event): void
	{
		this.getFirstDocumentPageHeight().then((height) => {
			const contentNode = this.contentNode as HTMLDivElement;
			const scrollBottom = contentNode.scrollHeight
				- contentNode.scrollTop
				- contentNode.clientHeight
			;
			if (
				scrollBottom < height * PAGES_TO_PRELOAD
				&& (this.pdfDocument as PdfDocument).numPages > (this.lastRenderedPdfPage as number)
			)
			{
				for (
					let i = (this.lastRenderedPdfPage as number) + 1;
					i <= Math.min(
						(this.pdfDocument as PdfDocument).numPages,
						(this.lastRenderedPdfPage as number) + PAGES_TO_PRELOAD,
					);
					i++
				)
				{
					this.renderDocumentPage(this.pdfDocument as PdfDocument, i);
				}
			}

			this.setPageNumber((contentNode.scrollTop / height) + 1);
		}).catch(logError);
	}

	loadDocument(): Promise<PdfDocument>
	{
		if (this.pdfDocument)
		{
			return Promise.resolve(this.pdfDocument);
		}

		if (this.#loadingDocumentPromise)
		{
			return this.#loadingDocumentPromise;
		}

		// The source was replaced while loading, so this loading gives the current one instead
		const isStale = () => this.#loadingDocumentPromise !== loadingDocumentPromise;
		const loadingDocumentPromise = new Promise<PdfDocument>((resolve) => {
			this.loadData().then(() => {
				// Checked before the request, otherwise the current source would be downloaded twice
				if (isStale())
				{
					resolve(this.loadDocument());

					return;
				}

				this.#openPdfDocument(isStale, resolve);
			}).catch(() => {
				// The controller shows the errors of the item loading, which it runs itself
				this.#forgetFailedDocumentLoading(isStale);
			});
		});
		this.#loadingDocumentPromise = loadingDocumentPromise;

		return loadingDocumentPromise;
	}

	#openPdfDocument(isStale: () => boolean, resolve: (pdf: PdfDocument | Promise<PdfDocument>) => void): void
	{
		const library = this.#pdfjs === null ? this.loadLibrary() : Promise.resolve(this.#pdfjs);
		library.then((pdfjs) => {
			this.#pdfjs = pdfjs;

			return pdfjs.getDocument(this.#pdfSrc).promise;
		}).then((pdf) => {
			if (isStale())
			{
				void pdf.destroy();
				resolve(this.loadDocument());

				return;
			}

			this.pdfDocument = pdf;
			this.#loadingDocumentPromise = null;

			resolve(this.pdfDocument);
		}).catch((error) => {
			logError(error);
			const isCurrentLoading = !isStale();
			this.#forgetFailedDocumentLoading(isStale);
			if (isCurrentLoading && isInvalidPdf(error))
			{
				this.#showInvalidDocumentError();
			}
		});
	}

	// pdf.js cannot read the file, so the viewer shows the error with the download link instead of the loader
	#showInvalidDocumentError(): void
	{
		const controller = this.controller as Controller | null;
		if (controller?.isOpen())
		{
			controller.handleItemError({ item: this, type: 'error' });
		}
	}

	// The failed loading stays pending for its callers, but the next loadDocument() starts it again
	#forgetFailedDocumentLoading(isStale: () => boolean): void
	{
		if (!isStale())
		{
			this.#loadingDocumentPromise = null;
		}
	}

	getDocumentPage(pdf: PdfDocument, pageNumber: number): Promise<PdfPage>
	{
		if (this.pdfPages[pageNumber])
		{
			return Promise.resolve(this.pdfPages[pageNumber]);
		}

		return new Promise((resolve) => {
			pdf.getPage(pageNumber).then((page) => {
				this.pdfPages[pageNumber] = page;

				resolve(this.pdfPages[pageNumber]);
			}).catch(logError);
		});
	}

	renderDocumentPage(pdf: PdfDocument, pageNumber: number): Promise<PdfPage>
	{
		const pagePromise = this.pdfRenderedPages[pageNumber];
		if (pagePromise instanceof Promise)
		{
			return pagePromise;
		}

		if (pagePromise)
		{
			return Promise.resolve(pagePromise);
		}

		// A page of a hidden document neither renders into its detached content nor touches the current file
		const renderGeneration = this.#renderGeneration;
		const isStale = () => renderGeneration !== this.#renderGeneration;
		this.pdfRenderedPages[pageNumber] = new Promise<PdfPage>((resolve) => {
			this.getDocumentPage(pdf, pageNumber).then((page) => {
				this.#drawDocumentPage(pdf, page, pageNumber, isStale, resolve);
			}).catch(logError);
		});

		return this.pdfRenderedPages[pageNumber];
	}

	#drawDocumentPage(
		pdf: PdfDocument,
		page: PdfPage,
		pageNumber: number,
		isStale: () => boolean,
		resolve: (page: PdfPage, canvas?: HTMLCanvasElement) => void,
	): void
	{
		if (isStale())
		{
			return;
		}

		const canvas = this.createCanvasPage();
		const viewport = this.#getViewport(page);
		canvas.height = viewport.height;
		canvas.width = viewport.width;
		const renderTask = page.render({ canvasContext: canvas.getContext('2d'), viewport });

		if (!this.disableAnnotationLayer)
		{
			renderTask.promise.then(() => {
				const annotationLayerNode = Dom.create('div', {
					props: { className: 'ui-viewer-pdf-annotation-layer' },
				});

				Dom.insertAfter(annotationLayerNode, canvas);

				return this.#renderAnnotationLayer(page, canvas, annotationLayerNode, pdf);
			}).catch(logError);
		}

		renderTask.promise.then(() => {
			const textLayerNode = Dom.create('div', {
				props: { className: 'ui-viewer-pdf-text-layer' },
			});

			Dom.insertAfter(textLayerNode, canvas);

			return this.#renderTextLayer(page, canvas, textLayerNode);
		}).catch(logError);

		this.lastRenderedPdfPage = Math.max(pageNumber, this.lastRenderedPdfPage as number);

		if (pageNumber === 1)
		{
			this.firstWidthDocumentPage = canvas.width;
		}

		renderTask.promise.then(() => {
			if (isStale())
			{
				return;
			}

			(this.controller as Controller).hideLoading();
			this.pdfRenderedPages[pageNumber] = page;

			resolve(page, canvas);
		}).catch(logError);
	}

	#getViewport(page: PdfPage): PdfViewport
	{
		return page.getViewport({ scale: this.scale });
	}

	#renderAnnotationLayer(
		page: PdfPage,
		canvas: HTMLCanvasElement,
		annotationLayerNode: HTMLElement,
		pdf: PdfDocument,
	): Promise<unknown>
	{
		return page.getAnnotations().then((annotationData) => {
			const viewport = this.#getViewport(page);
			this.#applyPageLayerStyle(annotationLayerNode, canvas, viewport.rotation);

			const annotationLayer = new (this.#getPdfjs().AnnotationLayer)({
				div: annotationLayerNode,
				accessibilityManager: null,
				annotationCanvasMap: new Map(),
				l10n: {
					async translate(element: HTMLElement)
					{
						return Promise.resolve();
					},
					async get(key: string, args?: any)
					{
						return Promise.resolve(key);
					},
				},
				page,
				viewport,
			});

			const pdfLinkService = new (this.#getPdfjs().PDFLinkService)();
			pdfLinkService.setDocument(pdf);

			return annotationLayer.render({
				viewport: viewport.clone({ dontFlip: true }),
				linkService: pdfLinkService,
				div: annotationLayerNode,
				annotations: annotationData,
				page,
			}).promise;
		});
	}

	// The layers and the document are made only after loadLibrary() has loaded pdf.js
	#getPdfjs(): PdfjsApi
	{
		return this.#pdfjs as PdfjsApi;
	}

	#applyPageLayerStyle(layerNode: HTMLElement, canvas: HTMLCanvasElement, rotation: number): void
	{
		Object.entries(getPageLayerStyle(canvas, rotation)).forEach(([property, value]) => {
			Dom.style(layerNode, property, value);
		});
	}

	#renderTextLayer(page: PdfPage, canvas: HTMLCanvasElement, textLayerNode: HTMLElement): Promise<unknown>
	{
		const viewport = this.#getViewport(page);
		this.#applyPageLayerStyle(textLayerNode, canvas, viewport.rotation);

		const textLayer = new (this.#getPdfjs().TextLayer)({
			textContentSource: page.streamTextContent(),
			viewport,
			container: textLayerNode,
		});

		return textLayer.render().promise;
	}

	createCanvasPage(): HTMLCanvasElement
	{
		const canvas = document.createElement('canvas');
		canvas.className = 'ui-viewer-document-page-canvas';
		Dom.append(canvas, this.contentNode);

		return canvas;
	}

	/**
	 * Stays pending once the document is hidden, so the controls of the next file keep their size.
	 */
	getContentWidth(): Promise<number>
	{
		const renderGeneration = this.#renderGeneration;

		return new Promise((resolve) => {
			this.loadDocument().then(() => {
				if (renderGeneration !== this.#renderGeneration)
				{
					return null;
				}

				return this.renderDocumentPage(this.pdfDocument as PdfDocument, 1);
			}).then((page) => {
				if (page === null)
				{
					return;
				}

				const contentWidth = this.#getViewport(page).width;
				const contentNode = this.contentNode as HTMLDivElement;
				const scrollWidth = contentNode.offsetWidth - contentNode.clientWidth;

				resolve(contentWidth + scrollWidth);
			}).catch(logError);
		});
	}

	afterRender(): void
	{
		const renderGeneration = ++this.#renderGeneration;
		this.loadDocument().then((pdf) => {
			if (renderGeneration !== this.#renderGeneration)
			{
				return;
			}

			for (let i = 1; i <= Math.min(pdf.numPages, PAGES_TO_PRELOAD); i++)
			{
				if (i === 1)
				{
					Event.unbind(window, 'mousemove', this.#handleControls);
					this.#cancelControls();
					(this.controller as Controller).enableReadingMode(true);

					Event.bind(window, 'mousemove', this.#handleControls);
				}

				this.renderDocumentPage(pdf, i);
			}
		}).catch(logError);
	}

	beforeHide(): void
	{
		this.#renderGeneration++;
		this.pdfRenderedPages = {};
		// Pages of the hidden document never settle, so a pending zoom must not block zooms after returning
		this.#updatingScalePromise = null;
		this.#firstPageHeight = null;
		Event.unbind(window, 'mousemove', this.#handleControls);
		this.#cancelControls();
		this.#cancelPrint();
	}

	// Throttles mouse moves, but the controls always get the latest position of the cursor
	#handleControls = (event: MouseEvent): void => {
		this.#controlsEvent = event;
		if (this.#controlsTimeoutId === null)
		{
			this.#flushControls();
		}
	};

	#flushControls(): void
	{
		const event = this.#controlsEvent;
		if (event === null)
		{
			this.#controlsTimeoutId = null;

			return;
		}

		this.#controlsEvent = null;
		(this.controller as Controller).handleVisibleControls(event);
		this.#controlsTimeoutId = setTimeout(() => this.#flushControls(), 20);
	}

	#cancelControls(): void
	{
		clearTimeout(this.#controlsTimeoutId as number | undefined);
		this.#controlsTimeoutId = null;
		this.#controlsEvent = null;
	}

	updatePrintProgressMessage(index: number, total: number): void
	{
		const progress = Math.round((index / total) * 100);
		const text = (Loc.getMessage('JS_UI_VIEWER_ITEM_PREPARING_TO_PRINT') as string)
			.replace('#PROGRESS#', String(progress));
		(this.controller as Controller).setTextOnLoading(text);
	}

	showPrintProgress(index: number, total: number): void
	{
		Dom.style(this.contentNode, 'opacity', 0.7);
		Dom.style(this.contentNode, 'filter', 'blur(2px)');

		(this.controller as Controller).showLoading({
			zIndex: 1,
		});

		this.updatePrintProgressMessage(index, total);
	}

	hidePrintProgress(): void
	{
		Dom.style(this.contentNode, 'opacity', null);
		Dom.style(this.contentNode, 'filter', null);

		(this.controller as Controller).hideLoading();
	}

	print(): void
	{
		if (!this.pdfDocument)
		{
			return;
		}

		if (this.#isPrinting)
		{
			return;
		}

		this.showPrintProgress(0, (this.pdfDocument as PdfDocument).numPages);

		this.printer?.destroy();
		const printer = new PrintService({
			pdf: this.pdfDocument,
		});
		this.printer = printer;
		this.#isPrinting = true;

		// #cancelPrint() destroys the printer when the document is hidden or replaced
		const isCancelled = () => this.printer !== printer;

		printer.init()
			.then(() => {
				if (isCancelled())
				{
					return null;
				}

				return printer.prepare({
					onProgress: this.updatePrintProgressMessage.bind(this),
				});
			})
			.then(() => {
				if (isCancelled())
				{
					return;
				}

				this.hidePrintProgress();
				printer.performPrint();
			})
			.catch((error) => {
				logError(error);
				// A cancelled print has already been torn down by #cancelPrint()
				if (!isCancelled())
				{
					this.#cancelPrint();
				}
			})
			.finally(() => {
				if (!isCancelled())
				{
					this.#isPrinting = false;
				}
			});
	}

	handleKeyPress(event: KeyboardEvent): boolean
	{
		if (!this.isLoaded)
		{
			return false;
		}

		if (['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp'].includes(event.code))
		{
			focus(this.contentNode as HTMLDivElement);

			return false;
		}

		if (event.code === 'Equal')
		{
			event.preventDefault();
			event.stopPropagation();

			this.zoomIn();

			return true;
		}

		if (event.code === 'Minus')
		{
			event.preventDefault();
			event.stopPropagation();

			this.zoomOut();

			return true;
		}

		return false;
	}

	getScale(): number
	{
		return this.scale;
	}

	setScale(scale: number): this
	{
		this.scale = scale;

		return this;
	}

	updateScale(rawScale: number): Promise<void | unknown[]>
	{
		if (this.#updatingScalePromise)
		{
			return this.#updatingScalePromise.then(() => {
				return this.updateScale(rawScale);
			});
		}

		const scale = Number(rawScale);
		if (this.scale === scale)
		{
			return Promise.resolve();
		}

		const ratio = scale / this.scale;

		const updatePageScale = ((
			page: PdfPage,
			canvases: HTMLCanvasElement[],
			annotationLayers: HTMLDivElement[],
			textLayers: HTMLDivElement[],
		): Promise<unknown> => {
			const canvas = canvases[page.pageNumber - 1];
			if (!canvas)
			{
				return Promise.resolve();
			}

			const viewport = this.#getViewport(page);
			canvas.width = viewport.width;
			canvas.height = viewport.height;

			return page.render({
				canvasContext: canvas.getContext('2d'),
				viewport,
			}).promise.then(() => {
				const annotationLayerNode = annotationLayers[page.pageNumber - 1];
				if (!annotationLayerNode)
				{
					return null;
				}

				Dom.clean(annotationLayerNode);

				return this.#renderAnnotationLayer(page, canvas, annotationLayerNode, this.pdfDocument as PdfDocument);
			}).then(() => {
				const textLayerNode = textLayers[page.pageNumber - 1];
				if (!textLayerNode)
				{
					return null;
				}

				Dom.clean(textLayerNode);

				return this.#renderTextLayer(page, canvas, textLayerNode);
			});
		});

		const promises: Promise<unknown>[] = [];
		this.scale = scale;
		const contentNode = this.contentNode as HTMLDivElement;
		const canvases = [
			...contentNode.querySelectorAll<HTMLCanvasElement>('canvas[class="ui-viewer-document-page-canvas"]'),
		];
		const annotationLayers = [
			...contentNode.querySelectorAll<HTMLDivElement>('div[class="ui-viewer-pdf-annotation-layer"]'),
		];
		const textLayers = [...contentNode.querySelectorAll<HTMLDivElement>('div[class="ui-viewer-pdf-text-layer"]')];
		Object.values(this.pdfRenderedPages).forEach((renderedPage) => {
			if (renderedPage instanceof Promise)
			{
				promises.push(new Promise((resolve) => {
					renderedPage.then((page) => {
						return updatePageScale(page, canvases, annotationLayers, textLayers);
					}).then(resolve).catch(logError);
				}));
			}
			else
			{
				promises.push(updatePageScale(renderedPage, canvases, annotationLayers, textLayers));
			}
		});

		Dom.style(this.contentNode, {
			'--scale-factor': scale,
		});

		const scrollTop = contentNode.scrollTop * ratio;
		contentNode.scrollTo(contentNode.scrollLeft, scrollTop);

		const updatingScalePromise = Promise.all(promises).finally(() => {
			if (this.#updatingScalePromise === updatingScalePromise)
			{
				this.#updatingScalePromise = null;
				this.#firstPageHeight = null;
			}
		});
		this.#updatingScalePromise = updatingScalePromise;

		return updatingScalePromise;
	}

	getPagesNumber(): number | null
	{
		if (!this.pdfDocument)
		{
			return null;
		}

		return Text.toInteger((this.pdfDocument as PdfDocument).numPages);
	}

	scrollToPage(pageNumber: number): Promise<void>
	{
		const isChanged = this.setPageNumber(pageNumber) !== null;
		if (!isChanged)
		{
			return Promise.resolve();
		}

		return new Promise((resolve) => {
			const renderPromises = [];
			for (let i = 1; i < pageNumber; i++)
			{
				renderPromises.push(this.renderDocumentPage(this.pdfDocument as PdfDocument, i));
			}
			Promise.all(renderPromises).then((pages) => {
				let height = 0;

				pages.forEach((page) => {
					const viewport = page.getViewport({ scale: this.scale });
					height += viewport.height + 7;
				});

				const contentNode = this.contentNode as HTMLDivElement;
				contentNode.scrollTo(contentNode.scrollLeft, height);

				resolve();
			}).catch(logError);
		});
	}

	getPageNumber(): number
	{
		return this.#pageNumber;
	}

	setPageNumber(rawPageNumber: number): this | null
	{
		let pageNumber = Text.toInteger(rawPageNumber);
		if (pageNumber < 0)
		{
			pageNumber = 1;
		}

		let numPages = this.getPagesNumber();
		if (!numPages)
		{
			numPages = 1;
		}

		if (pageNumber > numPages)
		{
			pageNumber = numPages;
		}

		if (this.#pageNumber !== pageNumber)
		{
			this.#pageNumber = pageNumber;
			EventEmitter.emit(this, 'BX.UI.Viewer.Item.Document:updatePageNumber');

			return this;
		}

		return null;
	}
}

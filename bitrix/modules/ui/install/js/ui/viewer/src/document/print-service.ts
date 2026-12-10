import { Dom, Type } from 'main.core';

export type DocumentOverview = {
	width?: number,
	height?: number,
	rotation?: number,
};

export type PrintViewport = { width: number, height: number, rotation: number };
export type PrintRenderContext = {
	canvasContext: CanvasRenderingContext2D,
	transform: number[],
	viewport: PrintViewport,
	intent: string,
};
export type PrintPage = {
	getViewport(options: { scale: number, rotation?: number }): PrintViewport,
	render(context: PrintRenderContext): { promise: Promise<unknown> },
};
export type PrintDocument = {
	numPages: number,
	getPage(pageNumber: number): Promise<PrintPage>,
};
export type PrintServiceOptions = { pdf: PrintDocument };
export type PrintPrepareOptions = { onProgress?: (pageNumber: number, pageCount: number) => void };

const PRINT_SCALE = 1;

export class PrintService
{
	declare pdf: PrintDocument;
	declare iframe: HTMLIFrameElement | null;
	declare frame: HTMLIFrameElement | undefined;
	declare documentOverview: DocumentOverview;
	declare disableCreateObjectURL: boolean | undefined;
	#objectUrls: string[] = [];
	#destroyed: boolean = false;

	constructor(rawOptions: PrintServiceOptions)
	{
		const options = rawOptions || {};
		this.pdf = options.pdf;
		this.iframe = null;
		this.documentOverview = {};
	}

	init(): Promise<DocumentOverview>
	{
		if (Type.isNumber(this.documentOverview.width))
		{
			return Promise.resolve(this.documentOverview);
		}

		return this.pdf.getPage(1).then((page) => {
			const viewport = page.getViewport({ scale: PRINT_SCALE });

			this.documentOverview = {
				width: viewport.width, height: viewport.height, rotation: viewport.rotation,
			};

			return this.documentOverview;
		});
	}

	/**
	 * @param {?Object} rawOptions
	 * @param {Function} [rawOptions.onProgress]
	 */
	prepare(rawOptions?: PrintPrepareOptions): Promise<void>
	{
		const options = rawOptions || {};
		const pageCount = this.pdf.numPages;
		let currentPage = -1;
		let onProgress: PrintPrepareOptions['onProgress'] | null = null;
		if (Type.isFunction(options.onProgress))
		{
			onProgress = options.onProgress;
		}

		this.frame = this.createIframe();

		return new Promise((resolve, reject) => {
			const process = () => {
				// The frame is destroyed while preparing, so there is nothing left to print
				if (!(this.frame as HTMLIFrameElement).contentWindow)
				{
					return;
				}

				if (++currentPage >= pageCount)
				{
					setTimeout(() => {
						resolve();
					}, 1000);

					return;
				}

				this.renderPage(currentPage + 1).then(() => {
					if (onProgress && (this.frame as HTMLIFrameElement).contentWindow)
					{
						onProgress(currentPage + 1, pageCount);
					}
					process();
				}).catch(reject);
			};

			process();
		});
	}

	renderPage(pageNumber: number): Promise<void>
	{
		return this.pdf.getPage(pageNumber).then((page) => {
			const scratchCanvas = document.createElement('canvas');
			const viewport = page.getViewport({ scale: PRINT_SCALE });
			// The size of the canvas in pixels for printing.
			const PRINT_RESOLUTION = 150;
			const PRINT_UNITS = PRINT_RESOLUTION / 72;
			scratchCanvas.width = Math.floor(viewport.width * PRINT_UNITS);
			scratchCanvas.height = Math.floor(viewport.height * PRINT_UNITS);

			// The physical size of the img as specified by the PDF document.
			const CSS_UNITS = 96 / 72;
			const width = `${Math.floor(viewport.width * CSS_UNITS)}px`;
			const height = `${Math.floor(viewport.height * CSS_UNITS)}px`;

			const ctx = scratchCanvas.getContext('2d') as CanvasRenderingContext2D;
			ctx.save();
			ctx.fillStyle = 'rgb(255, 255, 255)';
			ctx.fillRect(0, 0, scratchCanvas.width, scratchCanvas.height);
			ctx.restore();

			const renderContext = {
				canvasContext: ctx,
				transform: [PRINT_UNITS, 0, 0, PRINT_UNITS, 0, 0],
				viewport: page.getViewport({ scale: PRINT_SCALE, rotation: viewport.rotation }),
				intent: 'print',
			};

			return page.render(renderContext).promise.then(() => {
				return {
					scratchCanvas, width, height,
				};
			});
		}).then((printItem) => {
			const frameWindow = this.frame?.contentWindow;
			if (!frameWindow)
			{
				return;
			}

			const img = document.createElement('img');
			Dom.style(img, 'width', printItem.width);
			Dom.style(img, 'height', printItem.height);

			const scratchCanvas = printItem.scratchCanvas;
			if (('toBlob' in scratchCanvas) && !this.disableCreateObjectURL)
			{
				scratchCanvas.toBlob((blob) => {
					// The blob may come after the print has been cancelled, and its URL would never be revoked
					if (this.#destroyed || !blob)
					{
						return;
					}

					img.src = URL.createObjectURL(blob);
					this.#objectUrls.push(img.src);
				});
			}
			else
			{
				img.src = scratchCanvas.toDataURL();
			}

			const wrapper = document.createElement('div');
			Dom.append(img, wrapper);

			Dom.append(wrapper, frameWindow.document.body);
		});
	}

	destroy(): void
	{
		this.#destroyed = true;
		if (this.frame)
		{
			Dom.remove(this.frame);
		}

		this.#objectUrls.forEach((url) => URL.revokeObjectURL(url));
		this.#objectUrls = [];
	}

	createIframe(): HTMLIFrameElement
	{
		const frame = document.createElement('iframe');
		frame.src = 'about:blank';
		frame.name = 'document-print-frame';
		Dom.style(frame, 'display', 'none');
		Dom.append(frame, document.body);

		const frameWindow = frame.contentWindow as Window;
		const frameDoc = frameWindow.document;
		frameDoc.open();
		frameDoc.write('<html><head>');

		const pageSize = this.getDocumentOverview();
		let headTags = '<style>';
		headTags += 'html, body { background: #fff !important; height: 100%; }';
		headTags += '@supports ((size:A4) and (size:1pt 1pt)) {';
		headTags += `@page { size: ${pageSize.width}pt ${pageSize.height}pt;}}`;
		headTags += '#ad{ display:none;}';
		headTags += '#leftbar{ display:none;}';
		headTags += '</style>';

		frameDoc.write(headTags);

		frameDoc.write('</head><body>');
		frameDoc.write('</body></html>');
		frameDoc.close();

		return frame;
	}

	performPrint(): void
	{
		((this.frame as HTMLIFrameElement).contentWindow as Window).focus();
		((this.frame as HTMLIFrameElement).contentWindow as Window).print();
	}

	getDocumentOverview(): DocumentOverview
	{
		return this.documentOverview;
	}
}

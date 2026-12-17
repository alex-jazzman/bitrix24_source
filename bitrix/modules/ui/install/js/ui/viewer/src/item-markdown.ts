import { Dom, Event, Runtime, Type, Uri } from 'main.core';
import { type MarkdownToHtmlRenderer, type MarkdownToHtmlResult } from 'ui.markdown.to-html';

import { Item, type ItemOptions, type ViewerNode } from './item';

type RendererClass = typeof MarkdownToHtmlRenderer;
type RendererExports = { MarkdownToHtmlRenderer?: RendererClass } | undefined;

// The scroll containers ui.bbcode.formatter.html-formatter gives a code block and a table
const WIDE_BLOCK_SELECTOR = '.ui-typography-code, .ui-typography-table-scroll';
// A diagram of ui.markdown.to-html keeps its tab stop itself, but scrolls with the side arrows as well
const SCROLLED_BLOCK_SELECTOR = `${WIDE_BLOCK_SELECTOR}, .ui-typography-diagram`;
const TAB_STOP_ATTRIBUTE = 'data-viewer-tab-stop';
// The step of the browser for an arrow key
const ARROW_SCROLL_STEP = 40;
// Blocks that fit again while having the focus: they leave the tab order once the focus leaves them
const blocksAwaitingBlur: WeakSet<HTMLElement> = new WeakSet();

/**
 * @extends {BX.UI.Viewer.Item}
 */
export class Markdown extends Item
{
	declare content: string | undefined;
	declare rendererClass?: RendererClass;
	declare sheetNode?: HTMLElement;
	declare abortController?: AbortController;
	declare contentNode?: HTMLElement;
	declare isSheetComplete?: boolean;
	declare isSheetPending?: boolean;
	declare xhr?: XMLHttpRequest | null;
	declare rejectRequest?: (() => void) | null;
	declare resizeObserver?: ResizeObserver | null;

	constructor(rawOptions?: ItemOptions)
	{
		const options = rawOptions || {};

		super(rawOptions);

		this.content = options.content;
	}

	/**
	 * @param {HTMLElement} node
	 */
	setPropertiesByNode(node: ViewerNode): void
	{
		super.setPropertiesByNode(node);

		this.content = node.dataset.content;
	}

	getCopyableText(): string | null
	{
		return this.isLoaded && Type.isStringFilled(this.content) ? this.content : null;
	}

	/**
	 * The built-in item has no page of its own to open in a separate tab: a separate node opens in the viewer.
	 */
	isSeparateItem(): string | boolean
	{
		return false;
	}

	listContainerModifiers(): string[]
	{
		return [
			'ui-viewer-document',
			'ui-viewer-document-markdown',
		];
	}

	loadData(): Promise<Item>
	{
		return new Promise((resolve, reject) => {
			const fail = (): void => {
				// eslint-disable-next-line prefer-promise-reject-errors -- the controller reads reason.item
				reject({
					item: this,
					type: 'error',
				});
			};

			// abort() may come while the renderer is still loading, before the request is sent
			let isCancelled = false;
			this.rejectRequest = (): void => {
				isCancelled = true;
				fail();
			};

			const loading = Runtime.loadExtension('ui.markdown.to-html') as unknown as Promise<RendererExports>;
			loading.then((exports) => {
				if (isCancelled)
				{
					return;
				}

				if (!Type.isFunction(exports?.MarkdownToHtmlRenderer))
				{
					this.rejectRequest = null;
					fail();

					return;
				}

				this.rendererClass = exports.MarkdownToHtmlRenderer;

				if (Type.isString(this.content))
				{
					this.rejectRequest = null;
					resolve(this);

					return;
				}

				const xhr = new XMLHttpRequest();
				this.xhr = xhr;
				xhr.onreadystatechange = () => {
					if (xhr.readyState !== XMLHttpRequest.DONE)
					{
						return;
					}

					this.xhr = null;
					this.rejectRequest = null;

					// An empty body is a valid empty document, but only for a real 2xx answer:
					// status 0 also means a network failure, an abort or a CORS block
					const isSuccess = (xhr.status >= 200 && xhr.status < 300)
						|| Boolean(xhr.status === 0 && xhr.response);
					if (isSuccess)
					{
						this.content = Type.isString(xhr.response) ? xhr.response : '';

						resolve(this);
					}
					else
					{
						fail();
					}
				};
				xhr.open('GET', Uri.addParam(String(this.src), { ts: 'bxviewerText' }), true);
				xhr.responseType = 'text';
				xhr.send();
			}).catch(() => {
				if (!isCancelled)
				{
					this.xhr = null;
					this.rejectRequest = null;
					fail();
				}
			});
		});
	}

	/**
	 * Renders the document in chunks while the viewer shows its loader. Preloading does not call it.
	 */
	prepareToShow(): Promise<void>
	{
		// A drawn document is shown again as it is: a large file takes seconds to render
		if (this.contentNode && this.isSheetComplete)
		{
			return Promise.resolve();
		}

		const content = this.content ?? '';
		const signal = this.startRender();

		return this.renderDocumentInChunks(content, signal).then((result) => {
			if (signal.aborted)
			{
				throw getAbortReason(signal);
			}

			this.buildSheet(content, result, signal);
			this.isSheetPending = true;
		});
	}

	render(): HTMLElement
	{
		if (this.contentNode && (this.isSheetPending || this.isSheetComplete))
		{
			this.isSheetPending = false;

			return this.contentNode;
		}

		// Called without prepareToShow(): the document is rendered at once, within the budget of a whole render
		const content = this.content ?? '';
		const signal = this.startRender();
		this.buildSheet(content, this.renderWholeDocument(content, signal), signal);

		return this.contentNode as HTMLElement;
	}

	startRender(): AbortSignal
	{
		this.abortController?.abort();
		this.abortController = new AbortController();
		this.isSheetComplete = false;
		this.isSheetPending = false;

		return this.abortController.signal;
	}

	buildSheet(content: string, result: MarkdownToHtmlResult | null, signal: AbortSignal): void
	{
		// The sheet is a light surface of its own: the Air portal marks the body as a dark edge, whose tokens
		// would turn the text of the typography light
		this.sheetNode = Dom.create('div', {
			attrs: {
				className: 'ui-viewer-markdown__sheet ui-typography-container --ui-context-content-light',
			},
		});

		if (result?.status === 'rendered')
		{
			this.sheetNode.append(result.fragment);

			// Diagrams cut short by hiding the item, or not drawn while ui.mermaid did not load or answer, are left
			// as source, so such a sheet is rendered anew
			void result.diagramsReady.then((isFinal: boolean) => {
				if (isFinal && !signal.aborted)
				{
					this.isSheetComplete = true;
				}
			});
		}
		else
		{
			this.isSheetComplete = true;

			Dom.append(this.createSourceNode(content), this.sheetNode);
		}

		const title = this.getTitle();
		const attrs: Record<string, string> = {
			className: 'ui-viewer-item-document-content ui-viewer-markdown',
			tabindex: '0',
		};
		if (Type.isStringFilled(title))
		{
			attrs.role = 'region';
			attrs['aria-label'] = title;
		}

		this.contentNode = Dom.create('div', {
			attrs,
			children: [this.sheetNode],
		});
	}

	createSourceNode(text: string): HTMLElement
	{
		return Dom.create('pre', {
			attrs: {
				className: 'ui-viewer-markdown__source',
			},
			text,
		});
	}

	/**
	 * Resolves with null when the renderer fails: the document is then shown as its source text.
	 * Rejects when the render is aborted.
	 */
	async renderDocumentInChunks(content: string, signal: AbortSignal): Promise<MarkdownToHtmlResult | null>
	{
		const Renderer = this.rendererClass as RendererClass;

		try
		{
			// A file is a whole document, not a message: the renderer measures it against its larger budget
			// and leaves ":)" as the text it is instead of drawing a smiley
			const renderer = new Renderer({ budget: 'document', smileys: false });

			// The policy is set by the renderer right after each chunk: Chromium requests an image before the fragment
			// comes back from the render
			return await renderer.renderDocument(content, {
				signal,
				renderRefused: (text: string): Node => this.createSourceNode(text),
				imageReferrerPolicy: 'no-referrer',
			});
		}
		catch (error)
		{
			if (signal.aborted)
			{
				throw getAbortReason(signal);
			}

			console.error('BX.UI.Viewer.Markdown: the document could not be rendered', error);

			return null;
		}
	}

	/**
	 * Returns null when the renderer fails: the document is then shown as its source text.
	 */
	renderWholeDocument(content: string, signal: AbortSignal): MarkdownToHtmlResult | null
	{
		const Renderer = this.rendererClass as RendererClass;

		try
		{
			const renderer = new Renderer({ budget: 'document', smileys: false });
			const result = renderer.render(content, { signal });
			if (result.status === 'rendered')
			{
				// Set right after the render, Chromium and Firefox start loading images later, WebKit does it on src,
				// where only loading="lazy", set by ui.bbcode.formatter.html-formatter before src, defers it
				for (const image of result.fragment.querySelectorAll('img'))
				{
					image.setAttribute('referrerpolicy', 'no-referrer');
				}
			}

			return result;
		}
		catch (error)
		{
			console.error('BX.UI.Viewer.Markdown: the document could not be rendered', error);

			return null;
		}
	}

	handleKeyPress(event: KeyboardEvent): boolean
	{
		const area = this.contentNode;
		if (!this.isLoaded || !area)
		{
			return false;
		}

		const isInside = event.target instanceof Node && area.contains(event.target);
		if (isInside && event.code === 'Space')
		{
			// The browser scrolls the document or presses the focused button
			return true;
		}

		const wideBlock = isInside && ['ArrowLeft', 'ArrowRight'].includes(event.code)
			? this.getWideBlock(event.target)
			: null;
		if (wideBlock)
		{
			// Scrolled here, not by the browser: WebKit does not scroll a focused block with the arrows
			event.preventDefault();
			wideBlock.scrollBy({ left: event.code === 'ArrowRight' ? ARROW_SCROLL_STEP : -ARROW_SCROLL_STEP });

			return true;
		}

		if (
			!isInside
			&& ['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.code)
			&& !this.isKeyTakenByTarget(event.target)
		)
		{
			area.focus({ preventScroll: true });
		}

		return false;
	}

	isSwipeTakenByTarget(target: EventTarget | null): boolean
	{
		// The block scrolls sideways under the finger
		return this.getWideBlock(target) !== null;
	}

	getWideBlock(target: EventTarget | null): Element | null
	{
		const block = target instanceof Element ? target.closest(SCROLLED_BLOCK_SELECTOR) : null;

		return block !== null && block.scrollWidth > block.clientWidth ? block : null;
	}

	/**
	 * A text field moves its caret and a menu its selection with these keys.
	 */
	isKeyTakenByTarget(target: EventTarget | null): boolean
	{
		if (!(target instanceof Element))
		{
			return false;
		}

		return (target instanceof HTMLElement && target.isContentEditable)
			|| target.closest('input, textarea, select, [role="menu"], [role="listbox"], .popup-window') !== null;
	}

	abort(): boolean
	{
		const reject = this.rejectRequest;
		if (!reject || this.isLoaded)
		{
			return false;
		}

		const xhr = this.xhr;
		this.xhr = null;
		this.rejectRequest = null;
		if (xhr)
		{
			// The loading is rejected here, not by the request: an aborted request may report nothing
			xhr.onreadystatechange = null;
			xhr.abort();
		}

		reject();

		return true;
	}

	afterRender(): void
	{
		this.watchWideBlocks();
	}

	/**
	 * A code block or a table wider than the sheet scrolls sideways, so it takes the keyboard focus to scroll it
	 * with the arrows while it is wider: the width of the sheet follows the window.
	 */
	watchWideBlocks(): void
	{
		this.unwatchWideBlocks();
		const sheet = this.sheetNode;
		if (!sheet)
		{
			return;
		}

		this.updateWideBlocks();
		if (!Type.isUndefined(window.ResizeObserver))
		{
			// The sheet also grows when its diagrams take the place of their code blocks
			this.resizeObserver = new ResizeObserver(() => this.updateWideBlocks());
			this.resizeObserver.observe(sheet);
		}
	}

	unwatchWideBlocks(): void
	{
		this.resizeObserver?.disconnect();
		this.resizeObserver = null;
	}

	updateWideBlocks(): void
	{
		const sheet = this.sheetNode;
		if (!sheet?.isConnected)
		{
			return;
		}

		for (const block of sheet.querySelectorAll<HTMLElement>(WIDE_BLOCK_SELECTOR))
		{
			const isWide = block.scrollWidth > block.clientWidth;
			if (isWide && !block.hasAttribute('tabindex'))
			{
				Dom.attr(block, { tabindex: '0', [TAB_STOP_ATTRIBUTE]: 'true' });
			}
			else if (!isWide && block.hasAttribute(TAB_STOP_ATTRIBUTE))
			{
				if (block.contains(document.activeElement))
				{
					// Taken out now, the block would drop the focus to the body
					this.dropTabStopOnBlur(block);
				}
				else
				{
					Dom.attr(block, { tabindex: null, [TAB_STOP_ATTRIBUTE]: null });
				}
			}
		}
	}

	dropTabStopOnBlur(block: HTMLElement): void
	{
		if (blocksAwaitingBlur.has(block))
		{
			return;
		}

		blocksAwaitingBlur.add(block);
		const handleFocusOut = (event: FocusEvent): void => {
			if (event.relatedTarget instanceof Node && block.contains(event.relatedTarget))
			{
				return;
			}

			Event.unbind(block, 'focusout', handleFocusOut);
			blocksAwaitingBlur.delete(block);
			if (block.hasAttribute(TAB_STOP_ATTRIBUTE) && block.scrollWidth <= block.clientWidth)
			{
				Dom.attr(block, { tabindex: null, [TAB_STOP_ATTRIBUTE]: null });
			}
		};
		Event.bind(block, 'focusout', handleFocusOut);
	}

	beforeHide(): void
	{
		this.unwatchWideBlocks();

		// The viewer clears its stage right before it shows a prepared sheet: its diagrams are still drawn
		if (!this.isSheetPending)
		{
			this.abortController?.abort();
		}

		super.beforeHide();
	}

	destroy(): void
	{
		this.abort();
		this.abortController?.abort();
		this.unwatchWideBlocks();
		super.destroy();
	}

	getContentWidth(): Promise<number>
	{
		return Promise.resolve((this.sheetNode as HTMLElement).offsetWidth);
	}
}

function getAbortReason(signal: AbortSignal): unknown
{
	return Type.isUndefined(signal.reason) ? new DOMException('Aborted', 'AbortError') : signal.reason;
}

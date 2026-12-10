import {
	Dom,
	Event,
	Loc,
	Tag,
	Text,
	Type,
	Uri,
} from 'main.core';

import { type Controller, type ViewportSize } from './controller';
import {
	Item,
	type CachedItemData,
	type ItemOptions,
	type ReloadOptions,
	type Timer,
	type ViewerAction,
	type ViewerNode,
} from './item';
import { type ViewerWindow } from './register-viewer';

export type Point = { x: number, y: number };
export type PendingGesture = { zoom: number, clientX: number, clientY: number, dx: number, dy: number };
export type GestureLayout = ViewportSize & { centerX: number, centerY: number, viewport: ViewportSize };
export interface ViewerImageElement extends HTMLImageElement
{
	get alt(): string;
	set alt(value: string | undefined);
	get src(): string;
	set src(value: string | undefined);
}
export type LoadedImage = Image & { imageNode: ViewerImageElement, isLoaded: true, getView(): Window };

declare const window: ViewerWindow;

const IMAGE_MIN_SCALE = 1;
const IMAGE_MAX_SCALE = 4;
// A pinch near the initial size rarely stops exactly at it, so a scale below this one becomes 1
const IMAGE_MIN_SCALE_SNAP = 1.01;

/**
 * @extends {BX.UI.Viewer.Item}
 */
export class Image extends Item
{
	declare src: string | undefined;
	declare resizedSrc: string | undefined;
	declare width: number | string | undefined;
	declare height: number | string | undefined;
	declare scale: number;
	declare rotation: number;
	declare translate: Point;
	declare panning: boolean;
	declare imageNode: ViewerImageElement | null;
	declare xhr: XMLHttpRequest | null;
	declare onPointerDownHandler: ((event: PointerEvent) => void) | null;
	declare onPointerMoveHandler: ((event: PointerEvent) => void) | null;
	declare onPointerUpHandler: ((event: PointerEvent) => void) | null;
	declare pointerDocument: globalThis.Document | null;
	declare pointerPosition: Point | null;
	declare pointerId: number | null;
	declare directGestureTimeoutId: Timer | null;
	declare pendingGesture: PendingGesture | null;
	declare pendingGestureFrameId: number | null;
	declare gestureScale: number | null;
	declare isControlsSizeOutdated: boolean;
	declare gestureLayout: GestureLayout | null;

	constructor(rawOptions?: ItemOptions)
	{
		const options = rawOptions || {};

		super(rawOptions);

		this.resizedSrc = options.resizedSrc;
		this.width = options.width;
		this.height = options.height;

		this.scale = 1;
		this.rotation = 0;
		this.translate = { x: 0, y: 0 };
		this.panning = false;

		/**
		 * @type {HTMLImageElement}
		 */
		this.imageNode = null;
		this.layout = {
			container: null,
			actions: null,
		};

		this.xhr = null;

		this.onPointerDownHandler = null;
		this.onPointerMoveHandler = null;
		this.onPointerUpHandler = null;
		this.pointerDocument = null;
		this.pointerPosition = null;
		this.pointerId = null;
		this.directGestureTimeoutId = null;
		this.pendingGesture = null;
		this.pendingGestureFrameId = null;
		// Unsnapped scale of the current gesture, so a slow pinch from the initial size can leave the snapping range
		this.gestureScale = null;
		this.isControlsSizeOutdated = false;
		this.gestureLayout = null;
	}

	/**
	 * @param {HTMLElement} node
	 */
	setPropertiesByNode(node: ViewerNode): void
	{
		super.setPropertiesByNode(node);

		this.src = node.dataset.src || node.src;
		this.width = node.dataset.width;
		this.height = node.dataset.height;

		if (!Type.isUndefined(node.dataset.viewerResized))
		{
			this.resizedSrc = this.src;
		}
	}

	getSourcePreviewUrl(node: ViewerNode): string | null
	{
		return Type.isStringFilled(node.src) ? node.src : null;
	}

	applyReloadOptions(options?: ReloadOptions): void
	{
		(this.controller as Controller).unsetCachedData(this.src);
	}

	tryToExportResizedSrcFromSourceNode(): void
	{
		/**
		 * @see .ui-viewer-inner-content-wrapper > * {
		 * max-height: calc(100% - 210px)
		 */
		const paddingHeight = 210;
		if (!(this.sourceNode instanceof window.Image))
		{
			return;
		}

		if (!this.sourceNode.naturalWidth || this.sourceNode.src.startsWith('data:image'))
		{
			return;
		}

		if (this.sourceNode.src === this.src)
		{
			this.resizedSrc = this.src;
		}
		else if (!this.sourceNode.src.endsWith('.gif') && !this.sourceNode.src.endsWith('.webp'))
		{
			const offsetHeight = (this.controller as Controller).getItemContainer().offsetHeight;
			const offsetWidth = (this.controller as Controller).getItemContainer().offsetWidth;
			const scale = offsetHeight / offsetWidth;
			const realMaxHeight = (offsetHeight - paddingHeight);
			const realMaxWidth = realMaxHeight / scale;

			if (this.sourceNode.naturalWidth >= realMaxWidth || this.sourceNode.naturalHeight >= realMaxHeight)
			{
				this.resizedSrc = this.sourceNode.src;
			}
		}
	}

	loadData(): Promise<Item>
	{
		return new Promise((resolve, reject) => {
			const handleImageError = () => {
				// eslint-disable-next-line prefer-promise-reject-errors -- the controller reads reason.item
				reject({
					item: this,
					type: 'error',
				});
			};

			if (!Type.isStringFilled(this.resizedSrc))
			{
				if (this.shouldRunLocalResize())
				{
					this.tryToExportResizedSrcFromSourceNode();

					const cachedData = (this.controller as Controller).getCachedData(this.src);
					if (cachedData)
					{
						this.resizedSrc = cachedData.resizedSrc;
					}
				}
				else
				{
					this.resizedSrc = this.src;
				}
			}

			if (this.resizedSrc)
			{
				this.imageNode = new window.Image();
				this.imageNode.className = 'ui-viewer-image';
				this.imageNode.draggable = false;
				this.imageNode.onload = () => {
					resolve(this);
				};
				this.imageNode.onabort = handleImageError;
				this.imageNode.onerror = handleImageError;

				this.imageNode.src = this.resizedSrc;
			}
			else
			{
				const xhr = new XMLHttpRequest();
				this.xhr = xhr;
				xhr.onreadystatechange = () => {
					if (xhr.readyState !== XMLHttpRequest.DONE)
					{
						return;
					}

					if (
						(xhr.status === 200 || xhr.status === 0)
						&& Type.isBlob(xhr.response)
						&& /^image\/[\d.a-z-]+$/i.test(xhr.response.type)
					)
					{
						const blobUrl = URL.createObjectURL(xhr.response);
						this.resizedSrc = blobUrl;
						this.imageNode = new window.Image();
						this.imageNode.className = 'ui-viewer-image';
						this.imageNode.draggable = false;
						this.imageNode.onload = () => {
							resolve(this);
						};

						// The blob may pass the type check and still fail to decode.
						// It is released, so the next loading requests the image again instead of reusing it
						const handleDecodeError = () => {
							URL.revokeObjectURL(blobUrl);
							this.resizedSrc = undefined;
							(this.controller as Controller).unsetCachedData(this.src);
							handleImageError();
						};
						this.imageNode.onabort = handleDecodeError;
						this.imageNode.onerror = handleDecodeError;
						this.imageNode.src = blobUrl;

						(this.controller as Controller).setCachedData(this.src, {
							resizedSrc: this.resizedSrc,
						});
					}
					else
					{
						handleImageError();
					}
				};

				xhr.open('GET', Uri.addParam(String(this.src), { ts: 'bxviewer' }), true);
				xhr.responseType = 'blob';
				xhr.setRequestHeader('BX-Viewer-image', 'x');
				xhr.send();
			}
		});
	}

	abort(): boolean
	{
		if (this.xhr !== null && !this.isLoaded)
		{
			this.xhr.abort();
			this.xhr = null;

			return true;
		}

		return false;
	}

	shouldRunLocalResize(): boolean
	{
		return !(this.controller as Controller).isExternalLink(this.src);
	}

	render(): DocumentFragment
	{
		const item = document.createDocumentFragment();
		item.append(this.imageNode as ViewerImageElement);
		// An item without a title must not be announced as "undefined"
		(this.imageNode as ViewerImageElement).alt = this.title ?? '';

		return item;
	}

	getMoreMenuItems(): ViewerAction[]
	{
		if (this.title)
		{
			return [{
				text: Loc.getMessage('JS_UI_VIEWER_IMAGE_VIEW_FULL_SIZE_MSGVER_1'),
				href: Uri.addParam(String(this.src), { ts: 'bxviewer', ibxShowImage: 1 }),
				target: '_blank',
				onclick: () => {
					(this.controller as Controller).moreMenu?.close();
				},
			}];
		}

		return [];
	}

	renderExtraActions(): HTMLElement | null | undefined | void
	{
		if (this.layout.actions === null)
		{
			this.layout.actions = Tag.render`
				<div class="ui-viewer-image-extra-actions">
					<div
						class="ui-viewer-action-btn"
						onclick="${this.handleZoomOut.bind(this)}"
						title="${Text.encode(Loc.getMessage('JS_UI_VIEWER_SINGLE_DOCUMENT_SCALE_ZOOM_OUT') as string)}"
					>
						<div class="ui-icon-set --zoom-out ui-viewer-action-btn-icon"></div>
					</div>
					<div
						class="ui-viewer-action-btn"
						onclick="${this.handleZoomIn.bind(this)}"
						title="${Text.encode(Loc.getMessage('JS_UI_VIEWER_SINGLE_DOCUMENT_SCALE_ZOOM_IN') as string)}"
					>
						<div class="ui-icon-set --zoom-in ui-viewer-action-btn-icon"></div>
					</div>
					<div
						class="ui-viewer-action-btn"
						onclick="${this.handleRotate.bind(this)}"
						title="${Text.encode(Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_ROTATE') as string)}"
					>
						<div class="ui-icon-set --image-rotate-left ui-viewer-action-btn-icon"></div>
					</div>
				</div>
			`;
		}

		return this.layout.actions;
	}

	getContentWidth(): Promise<number>
	{
		return Promise.resolve((this.imageNode as ViewerImageElement).offsetWidth * this.scale);
	}

	afterRender(): void
	{
		this.applyTransform();
	}

	enablePanning(): void
	{
		if (this.panning)
		{
			return;
		}

		this.onPointerDownHandler = this.handlePointerDown.bind(this);
		if (this.imageNode)
		{
			Event.bind(this.imageNode, 'pointerdown', this.onPointerDownHandler);
		}

		this.panning = true;
	}

	disablePanning(): void
	{
		this.handlePointerUp();
		if (!this.panning)
		{
			return;
		}

		if (this.imageNode && this.onPointerDownHandler)
		{
			Event.unbind(this.imageNode, 'pointerdown', this.onPointerDownHandler);
		}
		this.onPointerDownHandler = null;
		this.panning = false;
	}

	handleKeyPress(event: KeyboardEvent): boolean | void
	{
		if (!this.isLoaded)
		{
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

	handleClickOnItemContainer(event: MouseEvent): void
	{
		if (!this.panning)
		{
			(this.controller as Controller).close();
		}
	}

	handlePointerDown(event: PointerEvent): void
	{
		if (event.button !== 0 || (this.pointerId !== null && event.pointerId !== this.pointerId))
		{
			return;
		}

		this.endDirectGesture();
		this.handlePointerUp();
		this.pointerId = event.pointerId;
		this.pointerPosition = { x: event.clientX, y: event.clientY };
		this.onPointerMoveHandler = this.handlePointerMove.bind(this);
		this.onPointerUpHandler = this.handlePointerUp.bind(this);

		this.pointerDocument = (this.imageNode as ViewerImageElement).ownerDocument;
		Event.bind(this.pointerDocument, 'pointermove', this.onPointerMoveHandler);
		Event.bind(this.pointerDocument, 'pointerup', this.onPointerUpHandler);
		Event.bind(this.pointerDocument, 'pointercancel', this.onPointerUpHandler);
	}

	handlePointerMove(event: PointerEvent): void
	{
		if (!this.pointerPosition || event.pointerId !== this.pointerId)
		{
			return;
		}

		if ((event.buttons & 1) === 0)
		{
			this.handlePointerUp();

			return;
		}

		const dx = event.clientX - this.pointerPosition.x;
		const dy = event.clientY - this.pointerPosition.y;
		this.pointerPosition = { x: event.clientX, y: event.clientY };
		// Pointer events may come faster than frames, so the moves of a frame are applied together
		this.beginDirectGesture();
		this.queuePan(dx, dy);
	}

	handlePointerUp(event?: PointerEvent): void
	{
		if (event && event.pointerId !== this.pointerId)
		{
			return;
		}

		if (this.pointerPosition)
		{
			// The moves made before the release are not lost with the frame
			this.flushPendingGesture();
		}

		if (this.pointerDocument && this.onPointerMoveHandler && this.onPointerUpHandler)
		{
			Event.unbind(this.pointerDocument, 'pointermove', this.onPointerMoveHandler);
			Event.unbind(this.pointerDocument, 'pointerup', this.onPointerUpHandler);
			Event.unbind(this.pointerDocument, 'pointercancel', this.onPointerUpHandler);
		}

		this.pointerDocument = null;
		this.pointerPosition = null;
		this.pointerId = null;
		this.onPointerMoveHandler = null;
		this.onPointerUpHandler = null;
	}

	beginDirectGesture(): void
	{
		const view = this.getView();
		if (!this.isLoaded || !view)
		{
			return;
		}

		view.clearTimeout(this.directGestureTimeoutId as number);
		if (!Dom.hasClass(this.imageNode, '--direct-gesture'))
		{
			this.finishTransformAnimations();
			Dom.addClass(this.imageNode, '--direct-gesture');
			this.applyTransform();
		}

		if (!this.gestureLayout)
		{
			// The layout box does not change during a gesture, so every frame reuses it without a reflow
			const rect = (this.imageNode as HTMLImageElement).getBoundingClientRect();
			this.gestureLayout = {
				width: (this.imageNode as HTMLImageElement).offsetWidth,
				height: (this.imageNode as HTMLImageElement).offsetHeight,
				centerX: rect.left + rect.width / 2 - this.translate.x,
				centerY: rect.top + rect.height / 2 - this.translate.y,
				viewport: (this.controller as Controller).getImageViewportSize(view),
			};
		}

		this.directGestureTimeoutId = view.setTimeout(() => this.endDirectGesture(), 150);
	}

	finishTransformAnimations(): void
	{
		(this.imageNode as ViewerImageElement).getAnimations().forEach((animation) => {
			if ((animation.effect as AnimationEffect).getComputedTiming().endTime !== Infinity)
			{
				animation.finish();
			}
		});
	}

	/**
	 * Trackpads send up to 120 wheel events per second, so the deltas are accumulated
	 * and applied once per animation frame.
	 */
	queueZoom(factor: number, clientX: number, clientY: number): void
	{
		if (!Number.isFinite(factor) || factor <= 0)
		{
			return;
		}

		const pending = this.getPendingGesture();
		if (pending)
		{
			// flushPendingGesture() limits the resulting scale
			pending.zoom *= factor;
			pending.clientX = clientX;
			pending.clientY = clientY;
		}
	}

	queuePan(dx: number, dy: number): void
	{
		const pending = this.getPendingGesture();
		if (pending)
		{
			pending.dx += dx;
			pending.dy += dy;
		}
	}

	getPendingGesture(): PendingGesture | null
	{
		const view = this.getView();
		if (!this.pendingGesture && view)
		{
			this.pendingGesture = { zoom: 1, clientX: 0, clientY: 0, dx: 0, dy: 0 };
			this.pendingGestureFrameId = view.requestAnimationFrame(() => this.flushPendingGesture());
		}

		return this.pendingGesture;
	}

	flushPendingGesture(): void
	{
		const pending = this.pendingGesture;
		this.cancelPendingGesture();
		if (!pending)
		{
			return;
		}

		if (pending.zoom !== 1)
		{
			this.gestureScale = this.limitScale((this.gestureScale ?? this.scale) * pending.zoom);
			this.zoomAt(this.gestureScale, pending.clientX, pending.clientY);
		}

		if (pending.dx !== 0 || pending.dy !== 0)
		{
			this.panBy(pending.dx, pending.dy);
		}
	}

	cancelPendingGesture(): void
	{
		this.getView()?.cancelAnimationFrame(this.pendingGestureFrameId as number);
		this.pendingGestureFrameId = null;
		this.pendingGesture = null;
	}

	endDirectGesture(): void
	{
		this.flushPendingGesture();
		const view = this.getView();
		if (view)
		{
			view.clearTimeout(this.directGestureTimeoutId as number);
		}
		this.directGestureTimeoutId = null;
		this.gestureLayout = null;
		this.gestureScale = null;

		if (this.imageNode && Dom.hasClass(this.imageNode, '--direct-gesture'))
		{
			this.imageNode.getBoundingClientRect();
			Dom.removeClass(this.imageNode, '--direct-gesture');
			this.imageNode.getBoundingClientRect();
		}

		if (this.isControlsSizeOutdated)
		{
			this.isControlsSizeOutdated = false;
			(this.controller as Controller).adjustControlsSize(this.getContentWidth());
		}
	}

	/**
	 * Drops the gesture of an image that is going away instead of applying its pending frame.
	 */
	abortDirectGesture(): void
	{
		this.cancelPendingGesture();
		this.isControlsSizeOutdated = false;
		this.endDirectGesture();
	}

	beforeHide(): void
	{
		this.abortDirectGesture();
		this.handlePointerUp();
	}

	destroy(): void
	{
		this.abortDirectGesture();
		this.disablePanning();
		super.destroy();
	}

	getView(): Window | null
	{
		return this.imageNode?.ownerDocument.defaultView ?? null;
	}

	clampTranslate(): void
	{
		this.scale = Number.isFinite(this.scale) ? this.limitScale(this.scale) : IMAGE_MIN_SCALE;
		this.rotation = Number.isFinite(this.rotation) ? this.rotation : 0;

		const view = this.getView();
		if (!this.isLoaded || !view)
		{
			this.resetTranslate();

			return;
		}

		const viewport = this.gestureLayout?.viewport
			?? (this.controller as Controller).getImageViewportSize(view);
		let imageWidth = this.gestureLayout?.width ?? (this.imageNode as HTMLImageElement).offsetWidth;
		let imageHeight = this.gestureLayout?.height ?? (this.imageNode as HTMLImageElement).offsetHeight;
		if (imageWidth <= 0 || imageHeight <= 0 || viewport.width <= 0 || viewport.height <= 0)
		{
			this.resetTranslate();

			return;
		}

		if (this.getNormalizedRotation() % 180 !== 0)
		{
			[imageWidth, imageHeight] = [imageHeight, imageWidth];
		}

		const maxX = Math.max(0, (imageWidth * this.scale - viewport.width) / 2);
		const maxY = Math.max(0, (imageHeight * this.scale - viewport.height) / 2);
		this.translate.x = Number.isFinite(this.translate.x)
			? Math.min(maxX, Math.max(-maxX, this.translate.x)) : 0
		;
		this.translate.y = Number.isFinite(this.translate.y)
			? Math.min(maxY, Math.max(-maxY, this.translate.y)) : 0
		;
	}

	zoomAt(
		scale: number,
		clientX: number,
		clientY: number,
	): boolean | void
	{
		if (
			!this.isLoaded || !this.getView()
			|| !Number.isFinite(scale) || !Number.isFinite(clientX) || !Number.isFinite(clientY)
			|| (this.gestureLayout?.width ?? (this.imageNode as HTMLImageElement).offsetWidth) <= 0
			|| (this.gestureLayout?.height ?? (this.imageNode as HTMLImageElement).offsetHeight) <= 0
		)
		{
			return;
		}

		let centerX = this.gestureLayout?.centerX;
		let centerY = this.gestureLayout?.centerY;
		if (this.gestureLayout)
		{
			this.clampTranslate();
		}
		else
		{
			this.finishTransformAnimations();
			this.applyTransform();
			const rect = (this.imageNode as HTMLImageElement).getBoundingClientRect();
			centerX = rect.left + rect.width / 2 - this.translate.x;
			centerY = rect.top + rect.height / 2 - this.translate.y;
		}

		const x = clientX - (centerX as number);
		const y = clientY - (centerY as number);
		let nextScale = this.limitScale(scale);
		if (nextScale < IMAGE_MIN_SCALE_SNAP)
		{
			nextScale = IMAGE_MIN_SCALE;
		}

		const ratio = nextScale / this.scale;
		this.translate.x = x - (x - this.translate.x) * ratio;
		this.translate.y = y - (y - this.translate.y) * ratio;
		this.scale = nextScale;
		if (this.scale === IMAGE_MIN_SCALE)
		{
			this.resetTranslate();
		}

		this.applyTransform();
		this.togglePanning();
		if (Dom.hasClass(this.imageNode, '--direct-gesture'))
		{
			this.isControlsSizeOutdated = true;
		}
		else
		{
			(this.controller as Controller).adjustControlsSize(this.getContentWidth());
		}
	}

	panBy(dx: number, dy: number): void
	{
		if (!this.isLoaded || !this.imageNode || !Number.isFinite(dx) || !Number.isFinite(dy))
		{
			return;
		}

		this.translate.x += dx;
		this.translate.y += dy;
		this.applyTransform();
	}

	handleResize(): void
	{
		this.gestureLayout = null;
		this.applyTransform();
	}

	applyTransform(): void
	{
		this.clampTranslate();
		if (!this.isLoaded || !this.imageNode)
		{
			return;
		}

		Dom.style(this.imageNode, 'translate', `${this.translate.x}px ${this.translate.y}px`);
		Dom.style(this.imageNode, 'scale', this.scale);
		Dom.style(this.imageNode, 'rotate', `${this.rotation}deg`);
	}

	isZoomed(): boolean
	{
		return this.scale > IMAGE_MIN_SCALE;
	}

	limitScale(scale: number): number
	{
		return Math.min(IMAGE_MAX_SCALE, Math.max(IMAGE_MIN_SCALE, scale));
	}

	resetTranslate(): void
	{
		this.translate.x = 0;
		this.translate.y = 0;
	}

	/**
	 * The rotation keeps counting full turns, so that the CSS rotate animation goes on in the same direction.
	 * @return {number} 0, 90, 180 or 270
	 */
	getNormalizedRotation(): number
	{
		return ((this.rotation % 360) + 360) % 360;
	}

	togglePanning(): void
	{
		if (this.isZoomed() || this.getNormalizedRotation() !== 0)
		{
			this.enablePanning();
		}
		else
		{
			this.disablePanning();
		}
	}

	zoomIn(): void
	{
		this.endDirectGesture();
		this.scale = this.limitScale(this.scale + 1);
		this.applyTransform();
		this.togglePanning();

		(this.controller as Controller).adjustControlsSize(this.getContentWidth());
	}

	zoomOut(): void
	{
		this.endDirectGesture();
		this.scale = this.limitScale(this.scale - 1);

		this.resetTranslate();
		this.applyTransform();
		this.togglePanning();

		(this.controller as Controller).adjustControlsSize(this.getContentWidth());
	}

	rotate(): void
	{
		this.endDirectGesture();
		this.rotation -= 90;

		this.resetTranslate();
		this.applyTransform();
		this.togglePanning();
	}

	handleZoomOut(): void
	{
		this.zoomOut();
	}

	handleZoomIn(): void
	{
		this.zoomIn();
	}

	handleRotate(): void
	{
		this.rotate();
	}
}

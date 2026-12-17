/* eslint-disable */
declare global {
	namespace BX.UI.Viewer {
		type ItemOptions = {
			title?: string;
			src?: string;
			nakedActions?: ViewerAction[];
			actions?: ViewerAction[];
			contentType?: string;
			downloadDisabled?: boolean;
			transformationTimeout?: number;
			resizedSrc?: string;
			width?: number | string;
			height?: number | string;
			content?: string;
		};

		type ViewerAction = Omit<BX.Main.MenuItemOptions, 'onclick' | 'items' | 'text' | 'id'> & {
			id?: string;
			type?: string;
			text?: string | null;
			href?: string;
			action?: string | ActionHandler;
			params?: ActionParams;
			extension?: string | string[];
			buttonIconClass?: string;
			disableBeforeLoaded?: boolean;
			onclick?: string | ((event: globalThis.Event, item: BX.Main.MenuItem) => void);
			items?: ViewerAction[];
		};

		type ReloadOptions = {
			forceTransformation?: boolean;
		};

		type ControllerOptions = {
			baseContainer?: HTMLElement;
			items?: Item[];
			cycleMode?: boolean;
			stretch?: boolean;
		};

		type ShowOptions = {
			asFirstToShow?: boolean;
			zIndex?: number;
			text?: string;
		};

		type PdfDocument = Omit<PrintDocument, 'getPage'> & {
			getPage(pageNumber: number): Promise<PdfPage>;
			destroy(): Promise<void>;
		};

		type PdfPage = Omit<PrintPage, 'getViewport' | 'render'> & {
			pageNumber: number;
			getViewport(options: {
				scale: number;
				rotation?: number;
			}): PdfViewport;
			render: PrintPage['render'] & ((context: {
				canvasContext: CanvasRenderingContext2D | null;
				viewport: PdfViewport;
			}) => {
				promise: Promise<unknown>;
			});
			getAnnotations(): Promise<unknown[]>;
			streamTextContent(): unknown;
		};

		type PdfViewport = PrintViewport & {
			clone(options: {
				dontFlip: boolean;
			}): PdfViewport;
		};

		type DocumentOverview = {
			width?: number;
			height?: number;
			rotation?: number;
		};

		type PrintServiceOptions = {
			pdf: PrintDocument;
		};

		type PrintPrepareOptions = {
			onProgress?: (pageNumber: number, pageCount: number) => void;
		};

		type PdfjsApi = {
			GlobalWorkerOptions: {
				workerSrc: string;
			};
			getDocument(source: string | BX.Uri | ArrayBuffer | null | undefined): {
				promise: Promise<PdfDocument>;
			};
			AnnotationLayer: new (options: Record<string, unknown>) => PdfjsLayer;
			TextLayer: new (options: Record<string, unknown>) => PdfjsLayer;
			PDFLinkService: new () => PdfLinkService;
		};

		interface ViewerApi {
			Item: typeof Item;
			Image: typeof Image;
			PlainText: typeof PlainText;
			Audio: typeof Audio;
			HightlightCode: typeof HightlightCode;
			Markdown: typeof Markdown;
			Unknown: typeof Unknown;
			Video: typeof Video;
			Controller: typeof Controller;
			InlineController: typeof InlineController;
			Document: typeof Document;
			PrintService: typeof PrintService;
			SingleDocumentController: typeof SingleDocumentController;
			readonly Instance: Controller;
			buildItemByNode(node: HTMLElement): Item;
			buildItemByTypeAndNode(type: typeof Item, node: HTMLElement): Item;
			addType(type: string, className: string): void;
			triggerEventToFindTypeClass(type: string | undefined): void;
			bind(container: HTMLElement, filter?: DelegateFilter): void;
		}

		type PageCanvasSize = {
			width: number;
			height: number;
			offsetWidth: number;
			offsetHeight: number;
		};

		type PageLayerStyle = {
			margin: string;
			width: string;
			height: string;
			transform: string | null;
		};

		class Item {
			controller: Controller | null;
			title: string | undefined;
			src: string | BX.Uri | undefined;
			nakedActions: ViewerAction[];
			actions: ViewerAction[];
			contentType: string | undefined;
			isLoaded: boolean;
			isLoading: boolean;
			isTransforming: boolean;
			isTransformationError: boolean;
			sourceNode: ViewerNode | null;
			transformationTimeoutId: Timer | null;
			longPollingTimeoutId: Timer | null;
			viewerGroupBy: string | null | undefined;
			previewUrl: string | null;
			linkUrl: string | null;
			downloadUrl: string | null;
			downloadDisabled: boolean;
			isSeparate: string | false;
			transformationTimeout: number;
			layout: ItemLayout;
			onTransformationComplete: (event: BX.Event.BaseEvent) => void;
			options: ItemOptions;
			_loadPromise?: Promise<Item>;
			rejectLoading?: (reason: ItemLoadError) => void;
			constructor(rawOptions?: ItemOptions);
			setController(controller: Controller): void;
			/**
			 * @param {HTMLElement} node
			 */
			setPropertiesByNode(node: ViewerNode): void;
			/**
			 * The preview of an item whose node has no preview data
			 */
			getSourcePreviewUrl(node: ViewerNode): string | null;
			/**
			 * @param {HTMLElement} node
			 */
			bindSourceNode(node: ViewerNode): void;
			applyReloadOptions(options?: ReloadOptions): void;
			isSeparateItem(): string | boolean;
			isPullConnected(): boolean;
			registerTransformationHandler(pullTag?: string): void;
			handleTransformationComplete(event: BX.Event.BaseEvent): void;
			resetTransformationTimeout(): void;
			resetLongPollingTimeout(): void;
			init(): void;
			load(): Promise<Item>;
			/**
			 * Returns list of classes which will be added to viewer container before showing
			 * and will be deleted after hiding.
			 * @return {Array}
			 */
			listContainerModifiers(): string[];
			getSrc(): string | BX.Uri | undefined;
			hashCode(source: string | BX.Uri): number;
			generateUniqueId(): number;
			getTitle(): string | undefined;
			getPreviewUrl(): string | null;
			getLinkUrl(): string | null;
			getCopyableText(): string | null;
			getDownloadUrl(): string | BX.Uri | undefined;
			isDownloadDisabled(): boolean;
			setDownloadUrl(url: string | null): void;
			getGroupBy(): string | null | undefined;
			getNakedActions(): ViewerAction[];
			setActions(actions: ViewerAction[]): void;
			getActions(): ViewerAction[];
			loadData(): PromiseLike<Item>;
			/**
			 * Runs after load() and before render() while the viewer shows its loader.
			 * Preloading of neighbouring items does not call it.
			 */
			prepareToShow(): Promise<void>;
			render(options?: ShowOptions): Node | null | void;
			renderExtraActions(): HTMLElement | null | undefined | void;
			getMoreMenuItems(): ViewerAction[];
			getContentWidth(): PromiseLike<number> | void;
			handleKeyPress(event: KeyboardEvent): boolean | void;
			/**
			 * Whether a horizontal swipe started at the target is the item's own gesture rather than a move to another file.
			 */
			isSwipeTakenByTarget(target: EventTarget | null): boolean;
			handleClickOnItemContainer(event: MouseEvent): void;
			handleResize(): void;
			asFirstToShow(): void;
			afterRender(): void;
			beforeHide(): void;
			destroy(): void;
			abort(): boolean;
		}

		class Controller {
			items: Item[];
			currentIndex: number | null;
			handlers: {
				handleCarouselItemError: (event: globalThis.Event) => void;
				keyPress?: (event: KeyboardEvent) => boolean | void;
				touchStart?: (event: TouchEvent) => void;
				touchEnd?: (event: TouchEvent) => void;
				resize?: () => void;
				showNext?: () => void;
				showPrev?: () => void;
				close?: () => void;
				copyLink?: () => void;
				copyText?: () => void;
				handleClickOnItemContainer?: (event: MouseEvent) => void;
				handleSliderCloseByEsc?: (event: SidePanelEvent) => void;
			};
			baseContainer: HTMLElement;
			isBodyPaddingAdded: boolean | null;
			isScrollLocked: boolean;
			bodyOverflowBeforeLock: {
				property: string;
				value: string;
				priority: string;
			}[] | null;
			cycleMode: boolean | undefined;
			stretch: boolean | undefined;
			cachedData: Record<string, CachedItemData | null>;
			optionsByGroup: Record<string, GroupOptions>;
			layout: ControllerLayout;
			actionPanel: {
				getItemById(): void;
			};
			maxParallelLoads: number;
			loadingItems: Set<Item>;
			moreMenu: BX.Main.Menu | null;
			eventsAlreadyBinded: boolean;
			pinchZoomHandler: ((event: ViewerGestureEvent) => void) | null;
			pageZoomGuardHandler: ((event: WheelEvent) => void) | null;
			pageZoomGuardTarget: HTMLElement | null;
			imageGesturesTarget: HTMLElement | null;
			imageGesturesItem: LoadedImage | null;
			safariGestureScale: number | null;
			safariGestureTime: number;
			showGeneration: number;
			copyHintTimers: Partial<Record<CopyHintKey, Timer>>;
			closeCleanupHandler: ((event?: globalThis.Event) => void) | null;
			_timerIdReadingMode?: Timer;
			_timeoutIdMouseWheel?: Timer;
			_viewportContent?: string | null;
			_isOpen?: boolean;
			swipeDirection?: 'left' | 'right' | null;
			startX?: number;
			startY?: number;
			startTime?: number;
			isSwipeTaken?: boolean;
			constructor(options: ControllerOptions);
			/**
			 * @param {HTMLElement} node
			 */
			buildItemListByNode(node: ViewerNode): Promise<Item[]>;
			/**
			 * @param {HTMLElement} node
			 * @return {boolean}
			 */
			isSeparateItem(node: ViewerNode): string | boolean | undefined;
			shouldProcessSeparateMode(items: Item[]): string | boolean | undefined;
			shouldRunViewer(node: ViewerNode): boolean;
			/**
			 *
			 * @param {HTMLElement[]} nodes
			 * @return {Array}
			 */
			collectExtensionsForItems(nodes: ViewerNode[]): string[];
			/**
			 * @param {MouseEvent} event
			 * @return {HTMLElement|null}
			 */
			extractTargetFromEvent(event: MouseEvent): ViewerNode | null;
			handleDocumentClick(event: MouseEvent): boolean | void;
			bindEvents(): void;
			handleVisibleControls(ev: MouseEvent): void;
			handleMoreBtnClick(): void;
			enableReadingMode(withTimer?: boolean): void;
			disableReadingMode(): void;
			cursorInPerimeter(ev: MouseEvent): boolean;
			/**
			 * @param {BX.SidePanel.Event} event
			 */
			handleSliderCloseByEsc(event: SidePanelEvent): void;
			adjustViewport(): void;
			restoreViewport(): void;
			unbindEvents(): void;
			init(): void;
			openByNode(node: ViewerNode): void;
			runActionByNode(node: ViewerNode, actionId: string, additionalParams?: ActionParams): void;
			runAction(index: number, actionId: string, additionalParams?: ActionParams): unknown;
			/**
			 * @returns {number}
			 */
			getZindex(): number;
			/**
			 * @param items
			 * @return {Promise<extensionsCollection>}
			 */
			setItems(items: Item[]): Promise<unknown>;
			/**
			 *
			 * @param {String|String[]} extensions - Extension name
			 * @return {Promise<extensionsCollection>}
			 */
			loadExtensions(extensions: string | string[]): Promise<unknown>;
			/**
			 *
			 * @param {BX.UI.Viewer.Item[]} items
			 * @return {Array}
			 */
			collectExtensionsForAction(items: Item[]): string[];
			appendItem(item: Item): void;
			/**
			 * Reloads item in collection items. It means that we replace old item by the one new
			 * which is the copy.
			 * @param {BX.UI.Viewer.Item} item
			 * @param {Object} options
			 */
			reloadItem(item: Item, rawOptions?: ReloadOptions): void;
			show(rawIndex?: number, rawOptions?: ShowOptions): void;
			getPinchZoomHandler(): (event: ViewerGestureEvent) => void;
			/**
			 * While an overlay viewer is open, a pinch anywhere over it must not zoom the browser page,
			 * whatever the current file is: an image, its loading, an error, a document or a video.
			 */
			bindPageZoomGuard(): void;
			unbindPageZoomGuard(): void;
			/**
			 * Whether the viewer is a part of the page instead of an overlay above it:
			 * the page keeps its scroll and its browser zoom outside the image.
			 */
			isEmbedded(): boolean;
			shouldLockPageScroll(): boolean;
			/**
			 * The image, or the navigation strip above an enlarged image, is under the gesture.
			 */
			isImageGestureEvent(item: LoadedImage, event: ViewerGestureEvent): boolean;
			isSafariGestureActive(): boolean;
			/**
			 * The area an enlarged image may be moved within.
			 * @param {Window} view
			 */
			getImageViewportSize(view: Window): ViewportSize;
			handleImageWheel(item: LoadedImage, event: WheelEvent): void;
			/**
			 * Desktop Safari reports a trackpad pinch as gesturestart/gesturechange/gestureend
			 * with a scale relative to the gesture start instead of ctrl+wheel.
			 */
			handleImageSafariGesture(item: LoadedImage, event: SafariGestureEvent): void;
			/**
			 * Keeps the scale of a Safari pinch that started over the image, also for its events that do not zoom it,
			 * so that the next event over the image applies only its own change. Only events over the image
			 * renew the timeout, so an expired pinch does not own the events over the rest of the viewer again.
			 * @param {Event} event
			 * @param {boolean} isOverImage
			 * @return {?{ scale: number, previousScale: number }}
			 */
			trackSafariGesture(event: SafariGestureEvent, isOverImage: boolean): {
				scale: number;
				previousScale: number;
			} | null;
			/**
			 * Subscribes the viewer to image gestures while an image is current, even before it is loaded.
			 */
			listenImageGestures(): void;
			/**
			 * The caller makes sure the item is still current: show() checks it with isStale().
			 */
			bindImageGestures(item: Item): void;
			unbindImageGestures(): void;
			processPreload(fromIndex: number, direction: 'forward' | 'backward'): void;
			/**
			 * Reloads item and rerun show if item was as current item.
			 * @param {BX.UI.Viewer.Item} item
			 * @param {Object} options
			 */
			reload(item: Item, options?: ReloadOptions): void;
			/**
			 * Reloads and show current item.
			 * @param {?Object} options
			 */
			reloadCurrentItem(options?: ReloadOptions): void;
			/**
			 * @param {BX.UI.Viewer.Item} item
			 */
			processShowItem(item: Item, options?: ShowOptions): void;
			adjustControlsSize(contentWidth: PromiseLike<number> | void): void;
			/**
			 * Reports a failed item to the subscribers and shows the error if the item is the current one.
			 */
			handleItemError(reason: ItemLoadError): void;
			/**
			 * @param {Object} reason
			 * @param {BX.UI.Viewer.Item} item
			 */
			processError(rawReason: ItemLoadError, item: Item): void;
			hideErrorBlock(): void;
			/**
			 * @param {Object} options
			 * @param {?string} [options.viewType='info']
			 * @param {?string} [options.title]
			 * @param {?string} [options.description]
			 * @param {BX.UI.Viewer.Item} item
			 * @return {null}
			 */
			getErrorBlock(options: ErrorBlockOptions, item: Item): HTMLElement;
			/**
			 * @param {String} link
			 * @return {boolean}
			 */
			isExternalLink(link: string | BX.Uri | undefined): boolean;
			/**
			 * @param {BX.UI.Viewer.Item} item
			 */
			createMoreMenuItems(item: Item): ViewerAction[];
			/**
			 * @param {BX.UI.Viewer.Item} item
			 */
			refineItemActions(item: Item): ViewerAction[];
			getLoader(options?: ShowOptions): ViewerElement;
			getPrevButton(): ViewerElement;
			getNextButton(): ViewerElement;
			handleMouseWheelOnControlButton(controlNode: ViewerElement, event: WheelEvent): void;
			getCloseButton(): ViewerElement;
			getCopyLinkIcon(): ViewerElement;
			getCopyLinkButton(): ViewerElement;
			getCopyTextIcon(): ViewerElement;
			getCopyTextButton(): ViewerElement;
			/**
			 * The source text of a file is the file itself, so it is not copied when the download is disabled.
			 */
			getCopyableText(item: Item | null | undefined): string | null;
			updateCopyTextButton(item: Item): void;
			getDownloadButton(): ViewerElement;
			getMoreButton(): ViewerElement;
			isOpen(): boolean | undefined;
			addBodyPadding(): void;
			removeBodyPadding(): void;
			openSeparate(index: number): void;
			open(index: number): void;
			setTitle(title: string | undefined): void;
			getTitleContainer(): ViewerElement;
			getExtraActions(): ViewerElement;
			getDefaultActions(): ViewerElement;
			observeItemLoading(item: Item): void;
			unobserveItemLoading(item: Item): void;
			updateActions(item: Item): void;
			getCarouselContainer(): ViewerElement;
			getCarouselScrollable(): ViewerElement;
			getCarouselItems(): ViewerElement;
			getCarouselItemWidth(selected?: boolean): number;
			createCarouselItems(selectedIndex: number): void;
			loadCarouselPreviews(): void;
			getFileExtension(filename: string | undefined): string;
			handleCarouselClick(event: MouseEvent): void;
			handleCarouselScroll(event: globalThis.Event): void;
			handleCarouselItemError(event: globalThis.Event): void;
			createItemIcon(item: Item): InstanceType<typeof import('ui.icons.generator').FileIcon>;
			isCarouselEnabled(): boolean;
			selectCarouselItem(index: number, smooth?: boolean): boolean | void;
			adjustCarouselPosition(index: number | null, smooth?: boolean): boolean;
			hideCurrentItem(): void;
			updateControls(): void;
			/**
			 * @return {BX.UI.Viewer.Item}
			 */
			getCurrentItem(): Item | null | undefined;
			/**
			 * @param {HTMLElement} node
			 * @return {int}
			 */
			getIndexByNode(node: ViewerNode): number | null;
			/**
			 *
			 * @param index
			 * @returns BX.UI.Viewer.Item
			 */
			getItemByIndex(rawIndex: number | string | null): Item | null | undefined;
			getItemsCount(): number;
			handleClickOnItemContainer(event: MouseEvent): void;
			allowToUseCycleMode(): boolean | undefined;
			showNext(): void;
			showPrev(): void;
			close(): void;
			cancelCloseCleanup(): void;
			copyLink(): Promise<void>;
			copyText(): Promise<void>;
			writeTextToClipboard(text: string): Promise<boolean>;
			/**
			 * BX.clipboard copies a rendered selection, which collapses spaces and tabs,
			 * while a textarea keeps the indentation of code. A textarea turns CR and CRLF into LF,
			 * so the copy event puts the original text into the clipboard where the browser allows it.
			 */
			copyWithTextarea(text: string): boolean;
			/**
			 * @param generation The value of showGeneration at the click: the hint is shown only for the same item.
			 */
			showCopyResultHint(hintKey: CopyHintKey, target: ViewerElement, text: string, generation: number): Promise<void>;
			hideCopyResultHints(): void;
			showLoading(rawOptions?: ShowOptions): void;
			setTextOnLoading(text: string | null): void;
			hideLoading(): void;
			lockScroll(): void;
			unLockScroll(): void;
			renderExtraActions(item: Item): HTMLElement | void;
			cleanExtraActions(): void;
			lockExtraActions(): void;
			unlockExtraActions(): void;
			handleWindowResize(): void;
			adjustViewerHeight(): void;
			getViewerContainer(): ViewerElement;
			getItemContainer(): ViewerElement;
			handleTouchStart(event: TouchEvent): void;
			handleTouchEnd(event: TouchEvent): void;
			isOnTop(): boolean;
			handleKeyPress(event: KeyboardEvent): boolean | void;
			setOptionsByGroup(groupBy: string, options: GroupOptions): Controller;
			getCachedData(id: string | BX.Uri | undefined): CachedItemData | null | undefined;
			setCachedData(id: string | BX.Uri | undefined, data: CachedItemData): void;
			unsetCachedData(id: string | BX.Uri | undefined): void;
			/**
			 * @param {String} type
			 * @param {String} className
			 */
			addType(type: string, className: string): void;
		}

		/**
		 * @extends {BX.UI.Viewer.Item}
		 */
		class Image extends Item {
			src: string | undefined;
			resizedSrc: string | undefined;
			width: number | string | undefined;
			height: number | string | undefined;
			scale: number;
			rotation: number;
			translate: Point;
			panning: boolean;
			imageNode: ViewerImageElement | null;
			xhr: XMLHttpRequest | null;
			onPointerDownHandler: ((event: PointerEvent) => void) | null;
			onPointerMoveHandler: ((event: PointerEvent) => void) | null;
			onPointerUpHandler: ((event: PointerEvent) => void) | null;
			pointerDocument: globalThis.Document | null;
			pointerPosition: Point | null;
			pointerId: number | null;
			directGestureTimeoutId: Timer | null;
			pendingGesture: PendingGesture | null;
			pendingGestureFrameId: number | null;
			gestureScale: number | null;
			isControlsSizeOutdated: boolean;
			gestureLayout: GestureLayout | null;
			constructor(rawOptions?: ItemOptions);
			/**
			 * @param {HTMLElement} node
			 */
			setPropertiesByNode(node: ViewerNode): void;
			getSourcePreviewUrl(node: ViewerNode): string | null;
			applyReloadOptions(options?: ReloadOptions): void;
			tryToExportResizedSrcFromSourceNode(): void;
			loadData(): Promise<Item>;
			abort(): boolean;
			shouldRunLocalResize(): boolean;
			render(): DocumentFragment;
			getMoreMenuItems(): ViewerAction[];
			renderExtraActions(): HTMLElement | null | undefined | void;
			getContentWidth(): Promise<number>;
			afterRender(): void;
			enablePanning(): void;
			disablePanning(): void;
			handleKeyPress(event: KeyboardEvent): boolean | void;
			handleClickOnItemContainer(event: MouseEvent): void;
			handlePointerDown(event: PointerEvent): void;
			handlePointerMove(event: PointerEvent): void;
			handlePointerUp(event?: PointerEvent): void;
			beginDirectGesture(): void;
			finishTransformAnimations(): void;
			/**
			 * Trackpads send up to 120 wheel events per second, so the deltas are accumulated
			 * and applied once per animation frame.
			 */
			queueZoom(factor: number, clientX: number, clientY: number): void;
			queuePan(dx: number, dy: number): void;
			getPendingGesture(): PendingGesture | null;
			flushPendingGesture(): void;
			cancelPendingGesture(): void;
			endDirectGesture(): void;
			/**
			 * Drops the gesture of an image that is going away instead of applying its pending frame.
			 */
			abortDirectGesture(): void;
			beforeHide(): void;
			destroy(): void;
			getView(): Window | null;
			clampTranslate(): void;
			zoomAt(scale: number, clientX: number, clientY: number): boolean | void;
			panBy(dx: number, dy: number): void;
			handleResize(): void;
			applyTransform(): void;
			isZoomed(): boolean;
			limitScale(scale: number): number;
			resetTranslate(): void;
			/**
			 * The rotation keeps counting full turns, so that the CSS rotate animation goes on in the same direction.
			 * @return {number} 0, 90, 180 or 270
			 */
			getNormalizedRotation(): number;
			togglePanning(): void;
			zoomIn(): void;
			zoomOut(): void;
			rotate(): void;
			handleZoomOut(): void;
			handleZoomIn(): void;
			handleRotate(): void;
		}

		/**
		 * @extends {BX.UI.Viewer.Item}
		 */
		class PlainText extends Item {
			content: string | undefined;
			constructor(rawOptions?: ItemOptions);
			/**
			 * @param {HTMLElement} node
			 */
			setPropertiesByNode(node: ViewerNode): void;
			render(): HTMLElement;
		}

		/**
		 * @extends {BX.UI.Viewer.Item}
		 */
		class Audio extends Item {
			src: string | undefined;
			playerId: string;
			player: ViewerPlayer | null;
			contentNode: HTMLElement | null;
			errorNode: HTMLElement | null;
			onPlayerError: () => void;
			constructor(rawOptions?: ItemOptions);
			/**
			 * @param {HTMLElement} node
			 */
			setPropertiesByNode(node: ViewerNode): void;
			loadData(): Promise<Item>;
			getContentType(): string;
			isPlaybackSupported(): boolean;
			render(): HTMLElement;
			afterRender(): void;
			handlePlayerError(): void;
			showPlaybackError(): void;
			focusError(): void;
			beforeHide(): void;
			destroy(): void;
		}

		/**
		 * @extends {BX.UI.Viewer.Item}
		 */
		class HightlightCode extends Item {
			src: string | undefined;
			content: string | undefined;
			codeNode?: HTMLElement;
			constructor(rawOptions?: ItemOptions);
			/**
			 * @param {HTMLElement} node
			 */
			setPropertiesByNode(node: ViewerNode): void;
			getCopyableText(): string | null;
			listContainerModifiers(): string[];
			loadData(): Promise<Item>;
			render(): HTMLElement | null | void;
			getContentWidth(): Promise<number>;
			afterRender(): void;
		}

		/**
		 * @extends {BX.UI.Viewer.Item}
		 */
		class Markdown extends Item {
			content: string | undefined;
			rendererClass?: RendererClass;
			sheetNode?: HTMLElement;
			abortController?: AbortController;
			contentNode?: HTMLElement;
			isSheetComplete?: boolean;
			isSheetPending?: boolean;
			xhr?: XMLHttpRequest | null;
			rejectRequest?: (() => void) | null;
			resizeObserver?: ResizeObserver | null;
			constructor(rawOptions?: ItemOptions);
			/**
			 * @param {HTMLElement} node
			 */
			setPropertiesByNode(node: ViewerNode): void;
			getCopyableText(): string | null;
			/**
			 * The built-in item has no page of its own to open in a separate tab: a separate node opens in the viewer.
			 */
			isSeparateItem(): string | boolean;
			listContainerModifiers(): string[];
			loadData(): Promise<Item>;
			/**
			 * Renders the document in chunks while the viewer shows its loader. Preloading does not call it.
			 */
			prepareToShow(): Promise<void>;
			render(): HTMLElement;
			startRender(): AbortSignal;
			buildSheet(content: string, result: BX.UI.Markdown.ToHtml.MarkdownToHtmlResult | null, signal: AbortSignal): void;
			createSourceNode(text: string): HTMLElement;
			/**
			 * Resolves with null when the renderer fails: the document is then shown as its source text.
			 * Rejects when the render is aborted.
			 */
			renderDocumentInChunks(content: string, signal: AbortSignal): Promise<BX.UI.Markdown.ToHtml.MarkdownToHtmlResult | null>;
			/**
			 * Returns null when the renderer fails: the document is then shown as its source text.
			 */
			renderWholeDocument(content: string, signal: AbortSignal): BX.UI.Markdown.ToHtml.MarkdownToHtmlResult | null;
			handleKeyPress(event: KeyboardEvent): boolean;
			isSwipeTakenByTarget(target: EventTarget | null): boolean;
			getWideBlock(target: EventTarget | null): Element | null;
			/**
			 * A text field moves its caret and a menu its selection with these keys.
			 */
			isKeyTakenByTarget(target: EventTarget | null): boolean;
			abort(): boolean;
			afterRender(): void;
			/**
			 * A code block or a table wider than the sheet scrolls sideways, so it takes the keyboard focus to scroll it
			 * with the arrows while it is wider: the width of the sheet follows the window.
			 */
			watchWideBlocks(): void;
			unwatchWideBlocks(): void;
			updateWideBlocks(): void;
			dropTabStopOnBlur(block: HTMLElement): void;
			beforeHide(): void;
			destroy(): void;
			getContentWidth(): Promise<number>;
		}

		/**
		 * @extends {BX.UI.Viewer.Item}
		 */
		class Unknown extends Item {
			render(): HTMLElement;
		}

		/**
		 * @extends {BX.UI.Viewer.Item}
		 */
		class Video extends Item {
			player: ViewerPlayer | null;
			sources: VideoSource[] | undefined;
			contentNode: HTMLElement | null;
			forceTransformation: boolean;
			videoWidth: number | null;
			playerId: string;
			width?: number | string;
			height?: number | string;
			resolveContentWidth?: (width: number) => void;
			constructor(rawOptions?: ItemOptions);
			/**
			 * @param {HTMLElement} node
			 */
			setPropertiesByNode(node: ViewerNode): void;
			applyReloadOptions(options: ReloadOptions): void;
			loadData(): Promise<Item>;
			handleAfterInit(): void;
			handleVideoError(): boolean;
			adjustVideo(): void;
			adjustVideoWidth(maxWidth: number, maxHeight: number, videoWidth: number, videoHeight: number): boolean;
			getContentWidth(): Promise<number>;
			render(options?: ShowOptions): HTMLElement | null | void;
			shouldDisablePictureInPicture(): boolean;
			asFirstToShow(): void;
			afterRender(): void;
			destroy(): void;
			beforeHide(): void;
			handleResize(): void;
		}

		/**
		 * @param {HTMLElement} node
		 * @returns {BX.UI.Viewer.Item}
		 */
		const buildItemByNode: (node: HTMLElement) => Item;

		/**
		 * @param type
		 * @param {HTMLElement} node
		 * @return {BX.UI.Viewer.Item}
		 */
		const buildItemByTypeAndNode: (ItemType: typeof Item, node: HTMLElement) => Item;

		/**
		 * @param {String} type
		 * @param {String} className
		 */
		const addType: (type: string, className: string) => void;

		const triggerEventToFindTypeClass: (type: string | undefined) => void;

		/**
		 * @param {HTMLElement} container
		 * @param filter
		 */
		const bind: (container: HTMLElement, rawFilter?: DelegateFilter) => void;

		/**
		 * @extends {BX.UI.Viewer.Controller}
		 */
		class InlineController extends Controller {
			constructor(options?: ControllerOptions);
			adjustViewport(): void;
			addBodyPadding(): void;
			adjustViewerHeight(): void;
			/**
			 * @param {HTMLElement} node
			 */
			renderItemByNode(node: ViewerNode): void;
			getViewerContainer(): ViewerElement;
			handleClickOnItemContainer(): void;
			handleKeyPress(): boolean | void;
			isEmbedded(): boolean;
			getImageViewportSize(): ViewportSize;
		}

		/**
		 * @memberof BX.UI.Viewer
		 * @extends BX.UI.Viewer.Item
		 */
		class Document extends Item {
			pdfDocument: PdfDocument | null | undefined;
			pdfPages: Record<number, PdfPage>;
			scale: number;
			pdfRenderedPages: Record<number, PdfPage | Promise<PdfPage>>;
			lastRenderedPdfPage: number | null;
			contentNode: HTMLDivElement | undefined;
			previewHtml: HTMLElement | undefined;
			extraActions: HTMLElement | null;
			disableAnnotationLayer: boolean;
			printer: PrintService | undefined;
			firstWidthDocumentPage: number | undefined;
			constructor(rawOptions?: ItemOptions & {
				scale?: number;
			});
			setPropertiesByNode(node: ViewerNode): void;
			applyReloadOptions(options?: unknown): void;
			listContainerModifiers(): Array<string>;
			setSrc(src: string | BX.Uri): this;
			setPdfSource(pdfSource: string | BX.Uri | ArrayBuffer): this;
			loadLibrary(): Promise<PdfjsApi>;
			loadData(): Promise<this>;
			render(): HTMLDivElement;
			getNakedActions(): ViewerAction[];
			insertPrintBeforeInfo(rawActions: ViewerAction[]): ViewerAction[];
			renderExtraActions(): HTMLElement;
			zoomIn(): void;
			zoomOut(): void;
			getFirstDocumentPageHeight(): Promise<number>;
			handleScrollDocument(event: BX.Event): void;
			loadDocument(): Promise<PdfDocument>;
			getDocumentPage(pdf: PdfDocument, pageNumber: number): Promise<PdfPage>;
			renderDocumentPage(pdf: PdfDocument, pageNumber: number): Promise<PdfPage>;
			createCanvasPage(): HTMLCanvasElement;
			/**
			 * Stays pending once the document is hidden, so the controls of the next file keep their size.
			 */
			getContentWidth(): Promise<number>;
			afterRender(): void;
			beforeHide(): void;
			updatePrintProgressMessage(index: number, total: number): void;
			showPrintProgress(index: number, total: number): void;
			hidePrintProgress(): void;
			print(): void;
			handleKeyPress(event: KeyboardEvent): boolean;
			getScale(): number;
			setScale(scale: number): this;
			updateScale(rawScale: number): Promise<void | unknown[]>;
			getPagesNumber(): number | null;
			scrollToPage(pageNumber: number): Promise<void>;
			getPageNumber(): number;
			setPageNumber(rawPageNumber: number): this | null;
		}

		class PrintService {
			pdf: PrintDocument;
			iframe: HTMLIFrameElement | null;
			frame: HTMLIFrameElement | undefined;
			documentOverview: DocumentOverview;
			disableCreateObjectURL: boolean | undefined;
			constructor(rawOptions: PrintServiceOptions);
			init(): Promise<DocumentOverview>;
			/**
			 * @param {?Object} rawOptions
			 * @param {Function} [rawOptions.onProgress]
			 */
			prepare(rawOptions?: PrintPrepareOptions): Promise<void>;
			renderPage(pageNumber: number): Promise<void>;
			destroy(): void;
			createIframe(): HTMLIFrameElement;
			performPrint(): void;
			getDocumentOverview(): DocumentOverview;
		}

		/**
		 * @memberof BX.UI.Viewer
		 * @extends BX.UI.Viewer.InlineController
		 */
		class SingleDocumentController extends InlineController {
			listingControl: ListingControl | undefined;
			scaleControl: ScaleControl | undefined;
			bindEvents(): void;
			unbindEvents(): void;
			shouldLockPageScroll(): boolean;
			getDocumentItem(): Document | undefined;
			updateControls(): void;
			getViewerContainer(): HTMLElement;
			getControlsContainer(): HTMLElement;
			getListingControl(): ListingControl;
			getScaleControl(): ScaleControl;
			updateListingControl(): void;
			setScale(scale: number): this;
			setPdfSource(pdfSource: string | BX.Uri | ArrayBuffer): this;
			print(): void;
		}

		const Instance: Controller;
	}
}

type SidePanelEvent = InstanceType<typeof import('main.sidepanel').Event>;

type CachedItemData = {
	resizedSrc?: string;
	content?: string;
};

type GroupOptions = {
	cycleMode?: boolean;
};

type ControllerLayout = {
	controlsContainer?: ViewerElement | null;
	container: ViewerElement | null;
	content: ViewerElement | null;
	inner: ViewerElement | null;
	title: ViewerElement | null;
	itemContainer: ViewerElement | null;
	next: ViewerElement | null;
	prev: ViewerElement | null;
	close: ViewerElement | null;
	copyLinkIcon: ViewerElement | null;
	copyLinkButton: ViewerElement | null;
	copyLinkHint: ViewerHint | null;
	copyTextIcon: ViewerElement | null;
	copyTextButton: ViewerElement | null;
	copyTextHint: ViewerHint | null;
	downloadBtn: ViewerElement | null;
	moreBtn: ViewerElement | null;
	error: ViewerElement | null;
	loader: ViewerElement | null;
	loaderContainer: ViewerElement | null;
	loaderText: ViewerElement | null;
	defaultActions: ViewerElement | null;
	extraActions: ViewerElement | null;
	carouselItems: ViewerElement | null;
	carouselContainer: ViewerElement | null;
	carouselScrollable: ViewerElement | null;
};

interface ViewerElement extends HTMLElement {
	style: ViewerStyle;
}

interface ViewerStyle extends CSSStyleDeclaration {
	get width(): string;
	set width(value: string | null);
	get maxWidth(): string;
	set maxWidth(value: string | null);
	get pointerEvents(): string;
	set pointerEvents(value: string | null);
	get zIndex(): string;
	set zIndex(value: string | number | undefined);
}

type ViewerHint = Omit<ReturnType<typeof import('ui.hint').Hint.createInstance>, 'show'> & {
	show(anchor: HTMLElement, text: string, centerPos?: boolean, checkAttribute?: boolean): void;
};

type ViewerGestureEvent = WheelEvent & SafariGestureEvent;

type SafariGestureEvent = MouseEvent & {
	scale: number;
};

type LoadedImage = BX.UI.Viewer.Image & {
	imageNode: ViewerImageElement;
	isLoaded: true;
	getView(): Window;
};

type Point = {
	x: number;
	y: number;
};

interface ViewerImageElement extends HTMLImageElement {
	get alt(): string;
	set alt(value: string | undefined);
	get src(): string;
	set src(value: string | undefined);
}

type Timer = ReturnType<typeof window.setTimeout>;

type PendingGesture = {
	zoom: number;
	clientX: number;
	clientY: number;
	dx: number;
	dy: number;
};

type GestureLayout = ViewportSize & {
	centerX: number;
	centerY: number;
	viewport: ViewportSize;
};

type ViewportSize = {
	width: number;
	height: number;
};

type ActionHandler = (this: BX.UI.Viewer.Controller, item: BX.UI.Viewer.Item, additionalParams?: ActionParams) => unknown;

type ActionParams = Record<string, unknown>;

type ViewerNode = HTMLElement & {
	src?: string;
	alt?: string;
};

type CopyHintKey = 'copyLinkHint' | 'copyTextHint';

type ItemLoadError = {
	item?: BX.UI.Viewer.Item;
	type?: string;
	status?: string;
	errors?: {
		code: number | string;
		message?: string;
	}[];
	message?: string;
	description?: string;
};

type ErrorBlockOptions = {
	viewType?: string;
	title?: string;
	description?: string;
};

type ItemLayout = {
	container: HTMLElement | null;
	actions?: HTMLElement | null;
};

type ViewerPlayer = Omit<BX.UI.VideoPlayer.Player, 'vjsPlayer' | 'width' | 'height'> & {
	vjsPlayer: VideoJsPlayer | null;
	width: number;
	height: number;
};

type VideoJsPlayer = {
	videoWidth(): number;
	videoHeight(): number;
	fluid(value: boolean): void;
	width(value: string): void;
	height(value: string): void;
	el(): HTMLElement;
	error(): unknown;
	one(event: string, listener: () => void): void;
	isInPictureInPicture(): boolean;
	controlBar: {
		removeChild(name: string): void;
	};
};

type RendererClass = typeof BX.UI.Markdown.ToHtml.MarkdownToHtmlRenderer;

type VideoSource = {
	src?: string;
	type?: string;
};

type DelegateFilter = Parameters<typeof BX.bindDelegate>[2];

type PrintDocument = {
	numPages: number;
	getPage(pageNumber: number): Promise<PrintPage>;
};

type PrintPage = {
	getViewport(options: {
		scale: number;
		rotation?: number;
	}): PrintViewport;
	render(context: PrintRenderContext): {
		promise: Promise<unknown>;
	};
};

type PrintViewport = {
	width: number;
	height: number;
	rotation: number;
};

type PrintRenderContext = {
	canvasContext: CanvasRenderingContext2D;
	transform: number[];
	viewport: PrintViewport;
	intent: string;
};

type PdfjsLayer = {
	render(options?: Record<string, unknown>): {
		promise: Promise<unknown>;
	};
};

type PdfLinkService = {
	setDocument(pdf: BX.UI.Viewer.PdfDocument): void;
};

declare class ListingControl extends BX.Event.EventEmitter {
	pages: number;
	current: number;
	container: HTMLElement | null;
	pagesContainer: HTMLElement | null;
	arrowClickHandler: (event: MouseEvent) => void;
	constructor(current?: number, pages?: number);
	update(rawCurrent: number, rawPages?: number | null): void;
	adjust(): void;
	getCurrent(): number;
	render(): HTMLElement;
	renderPages(): string;
	handleArrowClick(event: MouseEvent): void;
}

declare class ScaleControl extends BX.Event.EventEmitter {
	scale: number;
	container: HTMLElement | null;
	zoomInContainer: HTMLElement | null;
	zoomOutContainer: HTMLElement | null;
	zoomValueNode: HTMLElement | null;
	scaleClickHandler: (event: MouseEvent) => void;
	constructor();
	getScale(): number;
	setDefaultScale(): void;
	adjust(): void;
	update(rawScale: number): void;
	render(): HTMLElement;
	getZoomInContainer(): HTMLElement;
	getZoomOutContainer(): HTMLElement;
	getZoomValueNode(): HTMLElement;
	handleScaleClick(event: MouseEvent): void;
}

export {};

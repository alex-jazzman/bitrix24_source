import {
	Browser,
	Dom,
	Event,
	Loc,
	Page,
	Reflection,
	Runtime,
	Tag,
	Text,
	Type,
	ZIndexManager,
	addCustomEvent,
	bindDelegate,
	findChildren,
	findParent,
	getEventTarget,
	mergeEx,
	onCustomEvent,
	prop,
	removeCustomEvent,
	type Uri,
} from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { Loader } from 'main.loader';
import { Menu, type MenuItemOptions } from 'main.popup';
import { InteractivityChecker, LiveAnnouncer } from 'ui.a11y';
import { Icon, Outline } from 'ui.icon-set.api.core';
import { FileIcon } from 'ui.icons.generator';

import {
	Item,
	type ActionParams,
	type CachedItemData,
	type ItemLoadError,
	type ItemOptions,
	type ReloadOptions,
	type ShowOptions,
	type Timer,
	type ViewerAction,
	type ViewerNode,
} from './item';
import { Image, type GestureLayout, type LoadedImage, type PendingGesture } from './item-image';
import { type InlineController } from './inline-controller';
import { type ViewerGlobal, type ViewerWindow } from './register-viewer';

export type ViewportSize = { width: number, height: number };
export type SafariGestureEvent = MouseEvent & { scale: number };
export type ViewerGestureEvent = WheelEvent & SafariGestureEvent;
export type DelegateFilter = Parameters<typeof bindDelegate>[2];
export type ControllerOptions = {
	baseContainer?: HTMLElement,
	items?: Item[],
	cycleMode?: boolean,
	stretch?: boolean,
};
export type GroupOptions = { cycleMode?: boolean };
export type ErrorBlockOptions = { viewType?: string, title?: string, description?: string };
export type ViewerHint = Omit<ReturnType<typeof import('ui.hint').Hint.createInstance>, 'show'> & {
	show(anchor: HTMLElement, text: string, centerPos?: boolean, checkAttribute?: boolean): void,
};
export type ControllerLayout = {
	controlsContainer?: ViewerElement | null,
	container: ViewerElement | null,
	content: ViewerElement | null,
	inner: ViewerElement | null,
	title: ViewerElement | null,
	itemContainer: ViewerElement | null,
	next: ViewerElement | null,
	prev: ViewerElement | null,
	close: ViewerElement | null,
	copyLinkIcon: ViewerElement | null,
	copyLinkButton: ViewerElement | null,
	copyLinkHint: ViewerHint | null,
	copyTextIcon: ViewerElement | null,
	copyTextButton: ViewerElement | null,
	copyTextHint: ViewerHint | null,
	downloadBtn: ViewerElement | null,
	moreBtn: ViewerElement | null,
	error: ViewerElement | null,
	loader: ViewerElement | null,
	loaderContainer: ViewerElement | null,
	loaderText: ViewerElement | null,
	defaultActions: ViewerElement | null,
	extraActions: ViewerElement | null,
	carouselItems: ViewerElement | null,
	carouselContainer: ViewerElement | null,
	carouselScrollable: ViewerElement | null,
};
export type HintExports = { Hint: typeof import('ui.hint').Hint };
export type CopyHintKey = 'copyLinkHint' | 'copyTextHint';
export type SidePanelEvent = InstanceType<typeof import('main.sidepanel').Event>;
export type SidePanelSlider = InstanceType<typeof import('main.sidepanel').Slider>;
export type SidePanelManager = InstanceType<typeof import('main.sidepanel').SliderManager>;
export interface ViewerStyle extends CSSStyleDeclaration
{
	get width(): string;
	set width(value: string | null);
	get maxWidth(): string;
	set maxWidth(value: string | null);
	get pointerEvents(): string;
	set pointerEvents(value: string | null);
	get zIndex(): string;
	set zIndex(value: string | number | undefined);
}
export interface ViewerElement extends HTMLElement
{
	style: ViewerStyle;
}
export type InitializedController = Controller & { items: Item[] };
export type ControllerWithLayout<Keys extends keyof ControllerLayout> = Controller & {
	layout: ControllerLayout & { [Key in Keys]: NonNullable<ControllerLayout[Key]> },
};
export type ControllerWithCurrentItem = Omit<Controller, 'getCurrentItem'> & { getCurrentItem(): Item };

declare const BX: ViewerGlobal;
declare const window: ViewerWindow;
declare const top: ViewerWindow;
declare const BXIM: { messenger: { popupMessenger?: { getZIndex(): number } } };

// gesture* events are the trackpad pinch of desktop Safari, which does not send ctrl+wheel
const imageGestureEvents = ['wheel', 'gesturestart', 'gesturechange', 'gestureend'];
// A Safari pinch whose gestureend was lost (e.g. the window lost focus) stops owning the events
const SAFARI_GESTURE_TIMEOUT = 1000;
// Chromium reports a trackpad pinch as ctrl+wheel with deltaY = -100 * ln(scale change)
const WHEEL_PINCH_DELTA_PER_E = 100;
// One ctrl+wheel event changes the scale at most by these factors, so a mouse wheel notch does not jump
const WHEEL_PINCH_MIN_FACTOR = 0.75;
const WHEEL_PINCH_MAX_FACTOR = 1.25;

export class Controller
{
	declare items: Item[];
	declare currentIndex: number | null;
	declare handlers: {
		handleCarouselItemError: (event: globalThis.Event) => void,
		keyPress?: (event: KeyboardEvent) => boolean | void,
		touchStart?: (event: TouchEvent) => void,
		touchEnd?: (event: TouchEvent) => void,
		resize?: () => void,
		showNext?: () => void,
		showPrev?: () => void,
		close?: () => void,
		copyLink?: () => void,
		copyText?: () => void,
		handleClickOnItemContainer?: (event: MouseEvent) => void,
		handleSliderCloseByEsc?: (event: SidePanelEvent) => void,
	};

	declare baseContainer: HTMLElement;
	declare isBodyPaddingAdded: boolean | null;
	declare isScrollLocked: boolean;
	declare bodyOverflowBeforeLock: { property: string, value: string, priority: string }[] | null;
	declare cycleMode: boolean | undefined;
	declare stretch: boolean | undefined;
	declare cachedData: Record<string, CachedItemData | null>;
	declare optionsByGroup: Record<string, GroupOptions>;
	declare layout: ControllerLayout;
	declare actionPanel: { getItemById(): void };
	declare maxParallelLoads: number;
	declare loadingItems: Set<Item>;
	declare moreMenu: Menu | null;
	declare eventsAlreadyBinded: boolean;
	declare pinchZoomHandler: ((event: ViewerGestureEvent) => void) | null;
	declare pageZoomGuardHandler: ((event: WheelEvent) => void) | null;
	declare pageZoomGuardTarget: HTMLElement | null;
	declare imageGesturesTarget: HTMLElement | null;
	declare imageGesturesItem: LoadedImage | null;
	declare safariGestureScale: number | null;
	declare safariGestureTime: number;
	declare showGeneration: number;
	declare copyHintTimers: Partial<Record<CopyHintKey, Timer>>;
	declare closeCleanupHandler: ((event?: globalThis.Event) => void) | null;
	// eslint-disable-next-line @bitrix24/bitrix24-rules/no-pseudo-private -- legacy public field
	declare _timerIdReadingMode?: Timer;
	// eslint-disable-next-line @bitrix24/bitrix24-rules/no-pseudo-private -- legacy public field
	declare _timeoutIdMouseWheel?: Timer;
	// eslint-disable-next-line @bitrix24/bitrix24-rules/no-pseudo-private -- legacy public field
	declare _viewportContent?: string | null;
	// eslint-disable-next-line @bitrix24/bitrix24-rules/no-pseudo-private -- legacy public field
	declare _isOpen?: boolean;
	declare swipeDirection?: 'left' | 'right' | null;
	declare startX?: number;
	declare startY?: number;
	declare startTime?: number;
	declare isSwipeTaken?: boolean;

	constructor(options: ControllerOptions)
	{
		/**
		 * @type {BX.UI.Viewer.Item[]}
		 */
		this.items = [];
		this.currentIndex = null;
		this.handlers = {
			handleCarouselItemError: this.handleCarouselItemError.bind(this),
		};

		this.baseContainer = options.baseContainer || document.body;

		this.setItems(options.items || []);

		this.isBodyPaddingAdded = null;
		this.isScrollLocked = false;
		this.bodyOverflowBeforeLock = null;
		this.cycleMode = Object.prototype.hasOwnProperty.call(options, 'cycleMode') ? options.cycleMode : true;
		this.stretch = Object.prototype.hasOwnProperty.call(options, 'stretch') ? options.stretch : false;
		this.cachedData = {};
		this.optionsByGroup = {};
		this.layout = {
			container: null,
			content: null,
			inner: null,
			title: null,
			itemContainer: null,
			next: null,
			prev: null,
			close: null,
			copyLinkIcon: null,
			copyLinkButton: null,
			copyLinkHint: null,
			copyTextIcon: null,
			copyTextButton: null,
			copyTextHint: null,
			downloadBtn: null,
			moreBtn: null,
			error: null,
			loader: null,
			loaderContainer: null,
			loaderText: null,
			defaultActions: null,
			extraActions: null,
			carouselItems: null,
			carouselContainer: null,
			carouselScrollable: null,
		};

		// Compatibility for BX.Disk.Viewer.Actions.runActionEdit
		this.actionPanel = {
			getItemById: () => {},
		};

		this.maxParallelLoads = 3;
		this.loadingItems = new Set();
		this.moreMenu = null;

		this.eventsAlreadyBinded = false;
		this.pinchZoomHandler = null;
		this.pageZoomGuardHandler = null;
		this.pageZoomGuardTarget = null;
		this.imageGesturesTarget = null;
		this.imageGesturesItem = null;
		this.safariGestureScale = null;
		this.safariGestureTime = 0;
		this.showGeneration = 0;
		this.copyHintTimers = {};
		this.closeCleanupHandler = null;

		this.init();
	}

	/**
	 * @param {HTMLElement} node
	 */
	buildItemListByNode(node: ViewerNode): Promise<Item[]>
	{
		let nodes: ViewerNode[] = [];

		if (this.isSeparateItem(node))
		{
			nodes = [node];
		}
		else if (node.dataset.viewerGroupBy)
		{
			const groupSelector = `[data-viewer][data-viewer-group-by="${CSS.escape(node.dataset.viewerGroupBy)}"]`;
			nodes = [].slice.call(node.ownerDocument.querySelectorAll(groupSelector));
		}
		else
		{
			nodes = [node];
		}

		return this.loadExtensions(this.collectExtensionsForItems(nodes)).then(() => {
			return nodes.map((node) => {
				return BX.UI.Viewer.buildItemByNode(node);
			});
		});
	}

	/**
	 * @param {HTMLElement} node
	 * @return {boolean}
	 */
	isSeparateItem(node: ViewerNode): string | boolean | undefined
	{
		return node.dataset.viewerSeparateItem;
	}

	shouldProcessSeparateMode(items: Item[]): string | boolean | undefined
	{
		return items.length === 1 && items[0].isSeparateItem();
	}

	shouldRunViewer(node: ViewerNode): boolean
	{
		if (!Type.isDomNode(node) || !node.dataset)
		{
			return false;
		}

		return Object.prototype.hasOwnProperty.call(node.dataset, 'viewer');
	}

	/**
	 *
	 * @param {HTMLElement[]} nodes
	 * @return {Array}
	 */
	collectExtensionsForItems(nodes: ViewerNode[]): string[]
	{
		const extensionSet = new Set<string>();
		nodes.forEach((node) => {
			if (Type.isString(node.dataset.viewerExtension))
			{
				extensionSet.add(node.dataset.viewerExtension);
			}
		});

		const extensions: string[] = [];
		extensionSet.forEach((ext) => {
			if (shouldLoadExtensions(ext))
			{
				extensions.push(ext);
			}
		});

		return extensions;
	}

	/**
	 * @param {MouseEvent} event
	 * @return {HTMLElement|null}
	 */
	extractTargetFromEvent(event: MouseEvent): ViewerNode | null
	{
		let target = getEventTarget(event);

		let shouldRunViewer = false;
		let maxDepth = 8;
		do
		{
			if (this.shouldRunViewer(target))
			{
				shouldRunViewer = true;
				break;
			}

			target = target.parentNode;
			maxDepth--;
		}
		while (maxDepth > 0 && target);

		return shouldRunViewer ? target : null;
	}

	handleDocumentClick(event: MouseEvent): boolean | void
	{
		const target = this.extractTargetFromEvent(event);
		if (!target)
		{
			return undefined;
		}

		if (target.tagName !== 'A' && target.closest('a[target="_blank"]'))
		{
			return false;
		}

		event.preventDefault();

		try
		{
			if (!InteractivityChecker.isFocusable(target))
			{
				target.setAttribute('tabindex', '-1');
			}

			target.focus({ preventScroll: true });
		}
		catch
		{
			// silently failed
		}

		void this.buildItemListByNode(target).then((items: Item[]) => {
			if (items.length === 0)
			{
				return;
			}

			if (this.shouldProcessSeparateMode(items))
			{
				void this.setItems(items).then(() => {
					this.openSeparate(0);
				});

				return;
			}

			// shortcut for download
			if ((Browser.isMac() && event.metaKey) || event.ctrlKey)
			{
				this.runActionByNode(target as ViewerNode, 'download');
			}
			else
			{
				void this.setItems(items).then(() => {
					this.open(this.getIndexByNode(target as ViewerNode) as number);
				});
			}
		});

		return undefined;
	}

	bindEvents(): void
	{
		if (this.eventsAlreadyBinded)
		{
			return;
		}

		this.eventsAlreadyBinded = true;

		this.handlers.keyPress = this.handleKeyPress.bind(this);
		this.handlers.touchStart = this.handleTouchStart.bind(this);
		this.handlers.touchEnd = this.handleTouchEnd.bind(this);
		this.handlers.resize = this.handleWindowResize.bind(this);
		this.handlers.showNext = this.showNext.bind(this);
		this.handlers.showPrev = this.showPrev.bind(this);
		this.handlers.close = this.close.bind(this);
		this.handlers.copyLink = this.copyLink.bind(this);
		this.handlers.copyText = this.copyText.bind(this);
		this.handlers.handleClickOnItemContainer = this.handleClickOnItemContainer.bind(this);
		this.handlers.handleSliderCloseByEsc = this.handleSliderCloseByEsc.bind(this);

		Event.bind(document, 'keydown', this.handlers.keyPress);
		Event.bind(window, 'resize', this.handlers.resize);
		Event.bind(this.getItemContainer(), 'touchstart', this.handlers.touchStart, { passive: true });
		Event.bind(this.getItemContainer(), 'touchend', this.handlers.touchEnd);

		Event.bind(this.getItemContainer(), 'click', this.handlers.handleClickOnItemContainer);
		Event.bind(this.getNextButton(), 'click', this.handlers.showNext);
		Event.bind(this.getPrevButton(), 'click', this.handlers.showPrev);
		Event.bind(this.getCloseButton(), 'click', this.handlers.close);
		Event.bind(this.getCopyLinkButton(), 'click', this.handlers.copyLink);
		Event.bind(this.getCopyTextButton(), 'click', this.handlers.copyText);

		addCustomEvent(window, 'SidePanel.Slider:onCloseByEsc', this.handlers.handleSliderCloseByEsc);
	}

	handleVisibleControls(ev: MouseEvent): void
	{
		if (Browser.isMobile() || Dom.hasClass(document.documentElement, 'bx-touch'))
		{
			return;
		}

		if (this._timerIdReadingMode)
		{
			clearTimeout(this._timerIdReadingMode);
		}

		if (!this.cursorInPerimeter(
			ev,
		) || findParent(
			ev.target,
			{ className: 'ui-viewer-next' },
		) || findParent(
			ev.target,
			{ className: 'ui-viewer-prev' },
		))
		{
			this.disableReadingMode();
		}
		else
		{
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-pseudo-private -- legacy public field
			this._timerIdReadingMode = setTimeout(() => {
				this.enableReadingMode();
			}, 2800);
		}
	}

	handleMoreBtnClick(): void
	{
		if (this.moreMenu === null)
		{
			const item = this.getCurrentItem() as Item;

			const menuItems = [
				...item.getMoreMenuItems(),
				...this.createMoreMenuItems(item),
			];

			if (menuItems.length === 0)
			{
				return;
			}

			this.moreMenu = new Menu({
				angle: true,
				minWidth: 150,
				bindElement: this.getMoreButton(),
				offsetLeft: 30,
				offsetTop: -20,
				items: menuItems as MenuItemOptions[],
				cacheable: false,
				events: {
					onDestroy: () => {
						this.moreMenu = null;
					},
				},
			});
		}

		this.moreMenu.show();
	}

	enableReadingMode(withTimer?: boolean): void
	{
		if (Browser.isMobile() || !this.isOnTop())
		{
			return;
		}

		if (withTimer)
		{
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-pseudo-private -- legacy public field
			this._timerIdReadingMode = setTimeout(() => {
				Dom.addClass(this.layout.container, 'ui-viewer-reading-mode');
			}, 5000);

			return;
		}

		Dom.addClass(this.layout.container, 'ui-viewer-reading-mode');
	}

	disableReadingMode(): void
	{
		if (this._timerIdReadingMode)
		{
			clearTimeout(this._timerIdReadingMode);
		}

		Dom.removeClass(this.layout.container, 'ui-viewer-reading-mode');
	}

	cursorInPerimeter(ev: MouseEvent): boolean
	{
		let offsetVertical = document.body.clientHeight / 100 * 30;
		let offsetHorizontal = document.body.clientWidth / 100 * 30;

		if (offsetHorizontal < 300)
		{
			offsetHorizontal = 300;
		}

		if (offsetVertical < 300)
		{
			offsetVertical = 300;
		}

		return !(
			ev.y < offsetVertical || ev.y > document.body.clientHeight - offsetVertical
			|| ev.x < offsetHorizontal || ev.x > document.body.clientWidth - offsetHorizontal
		);
	}

	/**
	 * @param {BX.SidePanel.Event} event
	 */
	handleSliderCloseByEsc(event: SidePanelEvent): void
	{
		if (this.isOpen() && (this.getZindex() > (event.getSlider() as SidePanelSlider).getZindex()))
		{
			event.denyAction();
		}
	}

	adjustViewport(): void
	{
		const viewportNode = document.querySelector('[name="viewport"]');
		if (!viewportNode)
		{
			return;
		}
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-pseudo-private -- legacy public field
		this._viewportContent = viewportNode.getAttribute('content');
		viewportNode.setAttribute('content', 'width=device-width, user-scalable=no');
	}

	restoreViewport(): void
	{
		const viewportNode = document.querySelector('[name="viewport"]');
		if (!this._viewportContent || !viewportNode)
		{
			return;
		}

		viewportNode.setAttribute('content', this._viewportContent);
	}

	unbindEvents(): void
	{
		if (!this.eventsAlreadyBinded)
		{
			return;
		}

		this.eventsAlreadyBinded = false;
		// bindEvents() has created all the handlers
		const handlers = this.handlers as Required<Controller['handlers']>;

		Event.unbind(document, 'keydown', handlers.keyPress);
		Event.unbind(window, 'resize', handlers.resize);
		Event.unbind(this.getItemContainer(), 'touchstart', handlers.touchStart);
		Event.unbind(this.getItemContainer(), 'touchend', handlers.touchEnd);

		Event.unbind(this.getItemContainer(), 'click', handlers.handleClickOnItemContainer);
		Event.unbind(this.getNextButton(), 'click', handlers.showNext);
		Event.unbind(this.getPrevButton(), 'click', handlers.showPrev);
		Event.unbind(this.getCloseButton(), 'click', handlers.close);
		Event.unbind(this.getCopyLinkButton(), 'click', handlers.copyLink);
		Event.unbind(this.getCopyTextButton(), 'click', handlers.copyText);
		removeCustomEvent(window, 'SidePanel.Slider:onCloseByEsc', handlers.handleSliderCloseByEsc);
	}

	init(): void
	{}

	openByNode(node: ViewerNode): void
	{
		void this.buildItemListByNode(node).then((items: Item[]) => {
			if (items.length === 0)
			{
				return;
			}

			if (this.shouldProcessSeparateMode(items))
			{
				void this.setItems(items).then(() => {
					this.openSeparate(0);
				});

				return;
			}

			void this.setItems(items).then(() => {
				this.open(this.getIndexByNode(node) as number);
			});
		});
	}

	runActionByNode(node: ViewerNode, actionId: string, additionalParams?: ActionParams): void
	{
		void this.buildItemListByNode(node).then((items: Item[]) => {
			if (items.length === 0)
			{
				return;
			}

			void this.setItems(items).then(() => {
				this.runAction(this.getIndexByNode(node) as number, actionId, additionalParams);
			});
		});
	}

	runAction(index: number, actionId: string, additionalParams?: ActionParams): unknown
	{
		const item = this.getItemByIndex(index);
		if (!item)
		{
			return;
		}

		if (actionId === 'download')
		{
			if (item.isDownloadDisabled())
			{
				return;
			}

			// Compatibility: a download action doesn't exist anymore
			window.open(item.getDownloadUrl(), this.isExternalLink(item.getDownloadUrl()) ? '_blank' : '_self');

			return;
		}

		const actionToRun = item.getActions().find((action) => {
			return action.id === actionId;
		});

		if (!Type.isFunction(actionToRun?.action))
		{
			return;
		}

		actionToRun.action.call(this, item, additionalParams);
	}

	/**
	 * @returns {number}
	 */
	getZindex(): number
	{
		const container = this.getViewerContainer();
		if (!container.parentNode)
		{
			return 0;
		}

		const component = ZIndexManager.getComponent(container);

		return (component as NonNullable<typeof component>).getZIndex();
	}

	/**
	 * @param items
	 * @return {Promise<extensionsCollection>}
	 */
	setItems(items: Item[]): Promise<unknown>
	{
		const hasValidItems = Type.isArray(items);

		if (!hasValidItems)
		{
			throw new Error("BX.UI.Viewer.Controller.setItems: 'items' has to be Array.");
		}

		onCustomEvent('BX.UI.Viewer.Controller:onSetItems', [this, items]);

		if (this.items !== null)
		{
			this.items.forEach((item) => {
				item.destroy();
			});
		}

		this.items = items;
		this.items.forEach((item: Item) => {
			item.setController(this);
		});

		return this.loadExtensions(this.collectExtensionsForAction(items));
	}

	/**
	 *
	 * @param {String|String[]} extensions - Extension name
	 * @return {Promise<extensionsCollection>}
	 */
	loadExtensions(extensions: string | string[]): Promise<unknown>
	{
		return Runtime.loadExtension(extensions);
	}

	/**
	 *
	 * @param {BX.UI.Viewer.Item[]} items
	 * @return {Array}
	 */
	collectExtensionsForAction(items: Item[]): string[]
	{
		const extensionSet = new Set<string>();

		items.forEach((item) => {
			const actions = item.getActions() || [];
			actions.forEach((action) => {
				if (!action.extension)
				{
					return;
				}

				if (!Type.isArray(action.extension))
				{
					Object.assign(action, { extension: [action.extension] });
				}

				(action.extension as string[]).forEach((ext) => {
					extensionSet.add(ext);
				});
			});
		});

		const extensions: string[] = [];
		extensionSet.forEach((ext) => {
			if (shouldLoadExtensions(ext))
			{
				extensions.push(ext);
			}
		});

		return extensions;
	}

	appendItem(item: Item): void
	{
		if (!(item instanceof Item))
		{
			throw new TypeError("BX.UI.Viewer.Controller.appendItem: 'item' has to be instance of BX.UI.Viewer.Item.");
		}

		item.setController(this);
		this.items.push(item);
	}

	/**
	 * Reloads item in collection items. It means that we replace old item by the one new
	 * which is the copy.
	 * @param {BX.UI.Viewer.Item} item
	 * @param {Object} options
	 */
	reloadItem(item: Item, rawOptions?: ReloadOptions): void
	{
		const options = rawOptions || {};

		if (!(item instanceof Item))
		{
			throw new TypeError("BX.UI.Viewer.Controller.reloadItem: 'item' has to be instance of BX.UI.Viewer.Item.");
		}

		const index = this.items.indexOf(item);
		if (index === -1)
		{
			throw new Error("BX.UI.Viewer.Controller.reloadItem: there is no 'item' in items to reload.");
		}

		let newItem = null;
		if (item.sourceNode)
		{
			newItem = BX.UI.Viewer.buildItemByNode(item.sourceNode);
		}
		else
		{
			newItem = new (item.constructor as typeof Item)(item.options);
		}

		item.destroy();

		newItem.setController(this);
		newItem.applyReloadOptions(options);

		this.items[index] = newItem;

		if (index === this.currentIndex)
		{
			// The new item loads its text again, the button must not stay for a text that is not there yet
			this.updateCopyTextButton(newItem);
		}
	}

	show(rawIndex?: number, rawOptions?: ShowOptions): void
	{
		let index = rawIndex;
		// Late callers such as a click during the closing fade must not lock the page again
		if (!this._isOpen)
		{
			return;
		}

		const options = rawOptions || {};
		if (Type.isUndefined(index))
		{
			index = 0;
		}

		onCustomEvent('BX.UI.Viewer.Controller:onBeforeShow', [this, index]);

		const item = this.getItemByIndex(index);
		if (!item)
		{
			return;
		}

		const generation = ++this.showGeneration;
		this.hideCopyResultHints();
		const isStale = () => !this._isOpen || generation !== this.showGeneration || this.getCurrentItem() !== item;
		this.unbindImageGestures();
		if (item instanceof Image)
		{
			this.listenImageGestures();
		}
		this.hideErrorBlock();
		this.hideCurrentItem();
		this.disableReadingMode();
		this.showLoading();

		const moveToStart = index === 0 && this.currentIndex === this.items.length - 1;
		const moveToEnd = this.currentIndex === 0 && index === this.items.length - 1;

		const direction = (index < (this.currentIndex as number) && !moveToStart) || moveToEnd ? 'backward' : 'forward';
		this.currentIndex = index;

		this.updateActions(this.getCurrentItem() as Item);
		this.observeItemLoading(item);

		const title = item.getTitle();
		this.setTitle(Type.isStringFilled(title) ? title : '');

		item.load()
			.then((loadedItem) => {
				this.unobserveItemLoading(item as Item);

				if (isStale() || loadedItem !== item)
				{
					return null;
				}

				return new Promise<void>((resolve) => {
					resolve(loadedItem.prepareToShow());
				}).catch((inputReason) => {
					// Same reason shape as a failed Item.load(): the error block reads reason.item
					const reason: ItemLoadError = Type.isObject(inputReason) ? inputReason : { type: 'error' };
					reason.item ??= loadedItem;

					throw reason;
				}).then(() => {
					if (isStale())
					{
						return;
					}

					this.processShowItem(loadedItem, options);
					if (isStale())
					{
						return;
					}

					if (options.asFirstToShow)
					{
						loadedItem.asFirstToShow();
					}

					this.bindImageGestures(loadedItem);
					this.processPreload(index, direction);
				});
			})
			.catch((reason) => {
				this.unobserveItemLoading(item as Item);

				if (isStale())
				{
					return;
				}

				this.handleItemError(reason);
			})
		;

		this.updateControls();
		if (this.shouldLockPageScroll())
		{
			this.lockScroll();
		}
		this.adjustViewerHeight();

		const cycleMove = this.items.length > 20 && (moveToStart || moveToEnd);
		this.selectCarouselItem(this.currentIndex, options.asFirstToShow !== true && !cycleMove);
	}

	getPinchZoomHandler(): (event: ViewerGestureEvent) => void
	{
		if (!this.pinchZoomHandler)
		{
			// close() and show() unsubscribe the handler, here only replaced items are checked
			this.pinchZoomHandler = (event) => {
				const item = this.imageGesturesItem;
				const isPinch = event.type !== 'wheel' || event.ctrlKey || event.metaKey;
				if (
					// Read directly: getCurrentItem() fires a custom event, too costly for ~120 events per second
					!item || this.items?.[this.currentIndex as number] !== item || !item.isLoaded
					|| !this.isImageGestureEvent(item, event)
				)
				{
					if (event.type !== 'wheel')
					{
						this.trackSafariGesture(event, false);
					}

					return;
				}

				// The page under an embedded viewer keeps its scroll over a not zoomed image
				if (!isPinch && !item.isZoomed() && this.isEmbedded())
				{
					return;
				}

				event.preventDefault();
				event.stopImmediatePropagation();
				if (event.type === 'wheel')
				{
					this.handleImageWheel(item, event);
				}
				else
				{
					this.handleImageSafariGesture(item, event);
				}
			};
		}

		return this.pinchZoomHandler;
	}

	/**
	 * While an overlay viewer is open, a pinch anywhere over it must not zoom the browser page,
	 * whatever the current file is: an image, its loading, an error, a document or a video.
	 */
	bindPageZoomGuard(): void
	{
		if (this.isEmbedded() || this.pageZoomGuardTarget)
		{
			return;
		}

		if (!this.pageZoomGuardHandler)
		{
			this.pageZoomGuardHandler = (event) => {
				if (event.type !== 'wheel' || event.ctrlKey || event.metaKey)
				{
					event.preventDefault();
				}
			};
		}

		this.pageZoomGuardTarget = this.getViewerContainer();
		imageGestureEvents.forEach((type) => {
			Event.bind(
				this.pageZoomGuardTarget as HTMLElement,
				type,
				this.pageZoomGuardHandler as EventListener,
				{ capture: true, passive: false },
			);
		});
	}

	unbindPageZoomGuard(): void
	{
		if (!this.pageZoomGuardTarget)
		{
			return;
		}

		imageGestureEvents.forEach((type) => {
			Event.unbind(
				(this.pageZoomGuardTarget as HTMLElement),
				type,
				this.pageZoomGuardHandler as EventListener,
				true,
			);
		});
		this.pageZoomGuardTarget = null;
	}

	/**
	 * Whether the viewer is a part of the page instead of an overlay above it:
	 * the page keeps its scroll and its browser zoom outside the image.
	 */
	isEmbedded(): boolean
	{
		return false;
	}

	shouldLockPageScroll(): boolean
	{
		return !this.isEmbedded();
	}

	/**
	 * The image, or the navigation strip above an enlarged image, is under the gesture.
	 */
	isImageGestureEvent(item: LoadedImage, event: ViewerGestureEvent): boolean
	{
		if (event.target === item.imageNode || this.isSafariGestureActive())
		{
			return true;
		}

		const strips = [this.layout.prev, this.layout.next];
		if (!strips.some((strip) => strip?.contains(event.target as Node | null)))
		{
			return false;
		}

		const rect = item.imageNode.getBoundingClientRect();

		return event.clientX >= rect.left && event.clientX <= rect.right
			&& event.clientY >= rect.top && event.clientY <= rect.bottom
		;
	}

	isSafariGestureActive(): boolean
	{
		return this.safariGestureScale !== null
			&& performance.now() - this.safariGestureTime < SAFARI_GESTURE_TIMEOUT
		;
	}

	/**
	 * The area an enlarged image may be moved within.
	 * @param {Window} view
	 */
	getImageViewportSize(view: Window): ViewportSize
	{
		return { width: view.innerWidth, height: view.innerHeight };
	}

	handleImageWheel(item: LoadedImage, event: WheelEvent): void
	{
		if (this.isSafariGestureActive())
		{
			return;
		}

		const view = item.getView() as Window;
		const unitX = event.deltaMode === 2 ? view.innerWidth : (event.deltaMode === 1 ? 16 : 1);
		const unitY = event.deltaMode === 2 ? view.innerHeight : (event.deltaMode === 1 ? 16 : 1);
		const deltaX = Number.isFinite(event.deltaX) ? event.deltaX * unitX : 0;
		const deltaY = Number.isFinite(event.deltaY) ? event.deltaY * unitY : 0;
		if (event.ctrlKey || event.metaKey)
		{
			const factor = Math.min(
				WHEEL_PINCH_MAX_FACTOR,
				Math.max(WHEEL_PINCH_MIN_FACTOR, Math.exp(-deltaY / WHEEL_PINCH_DELTA_PER_E)),
			);
			item.beginDirectGesture();
			item.queueZoom(factor, event.clientX, event.clientY);
		}
		else if (item.isZoomed())
		{
			item.beginDirectGesture();
			item.queuePan(-deltaX, -deltaY);
		}
	}

	/**
	 * Desktop Safari reports a trackpad pinch as gesturestart/gesturechange/gestureend
	 * with a scale relative to the gesture start instead of ctrl+wheel.
	 */
	handleImageSafariGesture(item: LoadedImage, event: SafariGestureEvent): void
	{
		const change = this.trackSafariGesture(event, true);
		if (!change || event.type === 'gesturestart' || change.scale === change.previousScale)
		{
			return;
		}

		const { scale, previousScale } = change;

		let { clientX, clientY } = event;
		if (!Number.isFinite(clientX) || !Number.isFinite(clientY))
		{
			const rect = item.imageNode.getBoundingClientRect();
			clientX = rect.left + rect.width / 2;
			clientY = rect.top + rect.height / 2;
		}

		item.beginDirectGesture();
		item.queueZoom(scale / previousScale, clientX, clientY);
	}

	/**
	 * Keeps the scale of a Safari pinch that started over the image, also for its events that do not zoom it,
	 * so that the next event over the image applies only its own change. Only events over the image
	 * renew the timeout, so an expired pinch does not own the events over the rest of the viewer again.
	 * @param {Event} event
	 * @param {boolean} isOverImage
	 * @return {?{ scale: number, previousScale: number }}
	 */
	trackSafariGesture(
		event: SafariGestureEvent,
		isOverImage: boolean,
	): { scale: number, previousScale: number } | null
	{
		if (event.type === 'gestureend' || (!isOverImage && event.type === 'gesturestart'))
		{
			this.safariGestureScale = null;

			return null;
		}

		if (!isOverImage && this.safariGestureScale === null)
		{
			return null;
		}

		const previousScale = this.safariGestureScale ?? 1;
		const scale = Number.isFinite(event.scale) && event.scale > 0 ? event.scale : previousScale;
		this.safariGestureScale = scale;
		if (isOverImage)
		{
			this.safariGestureTime = performance.now();
		}

		return { scale, previousScale };
	}

	/**
	 * Subscribes the viewer to image gestures while an image is current, even before it is loaded.
	 */
	listenImageGestures(): void
	{
		if (this.imageGesturesTarget)
		{
			return;
		}

		this.imageGesturesTarget = this.getViewerContainer();
		imageGestureEvents.forEach((type) => {
			Event.bind(
				this.imageGesturesTarget as HTMLElement,
				type,
				this.getPinchZoomHandler() as EventListener,
				{ capture: true, passive: false },
			);
		});
	}

	/**
	 * The caller makes sure the item is still current: show() checks it with isStale().
	 */
	bindImageGestures(item: Item): void
	{
		if (!(item instanceof Image) || !item.isLoaded || !item.imageNode)
		{
			return;
		}

		this.listenImageGestures();
		this.safariGestureScale = null;
		this.imageGesturesItem = item as LoadedImage;
	}

	unbindImageGestures(): void
	{
		if (this.imageGesturesTarget && this.pinchZoomHandler)
		{
			imageGestureEvents.forEach((type) => {
				Event.unbind(
					(this.imageGesturesTarget as HTMLElement),
					type,
					this.pinchZoomHandler as EventListener,
					true,
				);
			});
		}

		this.safariGestureScale = null;
		this.imageGesturesTarget = null;
		this.imageGesturesItem = null;
		this.pinchZoomHandler = null;
	}

	processPreload(fromIndex: number, direction: 'forward' | 'backward'): void
	{
		if (this.maxParallelLoads < 1)
		{
			return;
		}

		const maxPreloads = this.maxParallelLoads - 1;
		let preloadIndex = direction === 'backward' ? fromIndex - 1 : fromIndex + 1;
		const shouldPreload = () => {
			if (direction === 'backward')
			{
				return preloadIndex > (fromIndex - 1 - maxPreloads);
			}

			return preloadIndex < (maxPreloads + fromIndex + 1);
		};

		while (shouldPreload())
		{
			const itemByIndex = this.getItemByIndex(preloadIndex);
			if (!itemByIndex)
			{
				break;
			}

			this.observeItemLoading(itemByIndex);
			itemByIndex.load()
				.then(() => {
					this.unobserveItemLoading(itemByIndex);
				})
				.catch(() => {
					this.unobserveItemLoading(itemByIndex);
				})
			;

			if (direction === 'backward')
			{
				preloadIndex--;
			}
			else
			{
				preloadIndex++;
			}
		}
	}

	/**
	 * Reloads item and rerun show if item was as current item.
	 * @param {BX.UI.Viewer.Item} item
	 * @param {Object} options
	 */
	reload(item: Item, options?: ReloadOptions): void
	{
		const isCurrentVisibleItem = this.isOpen() && this.getCurrentItem() === item;
		this.reloadItem(item, options);

		if (isCurrentVisibleItem)
		{
			this.show(this.currentIndex as number);
		}
	}

	/**
	 * Reloads and show current item.
	 * @param {?Object} options
	 */
	reloadCurrentItem(options?: ReloadOptions): void
	{
		this.reload(this.getCurrentItem() as Item, options || {});
	}

	/**
	 * @param {BX.UI.Viewer.Item} item
	 */
	processShowItem(
		item: Item,
		options?: ShowOptions,
	): void
	{
		this.hideCurrentItem();
		this.hideLoading();
		this.unlockExtraActions();
		this.updateCopyTextButton(item);

		const contentWrapper = Dom.create('div', {
			props: {
				className: 'ui-viewer-inner-content-wrapper',
			},
		});

		const title = item.getTitle();
		this.setTitle(Type.isStringFilled(title) ? title : '');

		const fragment = document.createDocumentFragment();
		const content = item.render(options);
		if (Type.isDomNode(content))
		{
			fragment.append(content);
		}
		contentWrapper.append(fragment);
		const modifierContainer = this.layout.container;
		const containerModifiers = item.listContainerModifiers();
		if (containerModifiers.length > 0)
		{
			Dom.addClass(modifierContainer, containerModifiers);
		}

		Dom.append(contentWrapper, this.layout.itemContainer);

		item.afterRender();
		this.adjustControlsSize(item.getContentWidth());

		onCustomEvent('BX.UI.Viewer.Controller:onAfterShow', [this, item]);
	}

	adjustControlsSize(contentWidth: PromiseLike<number> | void): void
	{
		Dom.style(this.getNextButton(), 'width', null);
		Dom.style(this.getPrevButton(), 'width', null);
		Dom.style(this.getNextButton(), 'maxWidth', null);
		Dom.style(this.getPrevButton(), 'maxWidth', null);

		if (contentWidth && Type.isFunction(contentWidth.then))
		{
			void contentWidth.then((width) => {
				let controlWidth = Math.floor((document.body.offsetWidth - Math.ceil(width)) / 2);
				controlWidth = Math.max(controlWidth, 70);

				Dom.style(this.getNextButton(), 'width', `${controlWidth}px`);
				Dom.style(this.getPrevButton(), 'width', `${controlWidth}px`);
				Dom.style(this.getNextButton(), 'maxWidth', 'none');
				Dom.style(this.getPrevButton(), 'maxWidth', 'none');
			});
		}
	}

	/**
	 * Reports a failed item to the subscribers and shows the error if the item is the current one.
	 */
	handleItemError(reason: ItemLoadError): void
	{
		const loadedItem = reason.item;

		onCustomEvent('BX.UI.Viewer.Controller:onItemError', [this, reason, loadedItem]);

		if (this.getCurrentItem() === loadedItem)
		{
			this.processError(reason, loadedItem as Item);
		}

		onCustomEvent('BX.UI.Viewer.Controller:onAfterProcessItemError', [this, reason, loadedItem]);
	}

	/**
	 * @param {Object} reason
	 * @param {BX.UI.Viewer.Item} item
	 */
	processError(rawReason: ItemLoadError, item: Item): void
	{
		let reason = rawReason;

		this.unbindImageGestures();
		reason = reason || {};

		let message = reason.message || null;
		if (Type.isArray(
			reason.errors,
		) && reason.errors.length > 0
			&& reason.errors[0].code === 1000 && !reason.message)
		{
			message = Loc.getMessage('JS_UI_VIEWER_ITEM_TRANSFORMATION_ERROR_1', {
				'#DOWNLOAD_LINK#': Text.encode(String(item.getSrc())),
			}) as string;
		}

		this.hideCurrentItem();
		this.hideLoading();
		this.cleanExtraActions();
		Dom.style(this.getCopyTextButton(), 'display', 'none');

		const contentWrapper = Dom.create('div', {
			props: {
				className: 'ui-viewer-inner-content-wrapper',
			},
		});

		const title = item.getTitle();
		this.setTitle(Type.isStringFilled(title) ? title : '');

		const options: ErrorBlockOptions = {};
		if (message)
		{
			options.title = message;
		}

		if (reason.description)
		{
			options.description = reason.description;
		}
		Dom.append(this.getErrorBlock(options, item), contentWrapper);

		Dom.append(contentWrapper, this.layout.itemContainer);
	}

	hideErrorBlock(): void
	{
		if (this.layout.error)
		{
			Dom.remove(this.layout.error);
		}
	}

	/**
	 * @param {Object} options
	 * @param {?string} [options.viewType='info']
	 * @param {?string} [options.title]
	 * @param {?string} [options.description]
	 * @param {BX.UI.Viewer.Item} item
	 * @return {null}
	 */
	getErrorBlock(options: ErrorBlockOptions, item: Item): HTMLElement
	{
		this.hideErrorBlock();

		const viewType = prop.getString(options, 'viewType', 'info');
		const title = prop.getString(
			options,
			'title',
			Loc.getMessage('JS_UI_VIEWER_ITEM_TRANSFORMATION_ERROR_1', {
				'#DOWNLOAD_LINK#': Text.encode(String(item.getSrc())),
			}) as string,
		);
		const description = prop.getString(
			options,
			'description',
			Loc.getMessage('JS_UI_VIEWER_ITEM_TRANSFORMATION_HINT'),
		);

		this.layout.error = Dom.create('div', {
			props: {
				className: 'ui-viewer-error',
			},
			style: description ? { maxWidth: '440px' } : {},
			children: [
				Dom.create('div', {
					props: {
						className: `ui-viewer-${viewType}-title`,
					},
					html: title,
				}),
				Dom.create('div', {
					props: {
						className: `ui-viewer-${viewType}-text`,
					},
					html: description,
				}),
			],
		});

		return this.layout.error;
	}

	/**
	 * @param {String} link
	 * @return {boolean}
	 */
	isExternalLink(link: string | Uri | undefined): boolean
	{
		const isAbsoluteLink = /^([a-z]+:\/\/|\/\/)/i;
		if (!isAbsoluteLink.test(link as string))
		{
			return false;
		}

		if (!Reflection.getClass('URL'))
		{
			return !(link as string).includes(location.hostname);
		}

		try
		{
			return (new URL(link as string)).hostname !== location.hostname;
		}
		catch
		{
			// an unparsable absolute link is treated as external
		}

		return true;
	}

	/**
	 * @param {BX.UI.Viewer.Item} item
	 */
	createMoreMenuItems(item: Item): ViewerAction[]
	{
		return item.getActions().map((action) => {
			const menuItem = { ...action };

			if (!menuItem.href && Type.isFunction(menuItem.action))
			{
				const fn = menuItem.action;
				menuItem.onclick = (event, menuItem) => {
					fn.call(this, item, { event, menuItem });
					this.moreMenu?.close();
				};
			}

			menuItem.disabled = menuItem.disableBeforeLoaded === true && item.isLoaded === false;

			if (Type.isArrayFilled(menuItem.items))
			{
				menuItem.items = menuItem.items.map((subMenuItem) => {
					const newMenuItem = { ...subMenuItem };
					if (Type.isString(newMenuItem.onclick))
					{
						// eslint-disable-next-line no-new-func -- Preserve legacy string menu handlers.
						const onclick = new Function('event', 'popupItem', newMenuItem.onclick);
						newMenuItem.onclick = (event, popupItem) => {
							onclick(event, popupItem);
							this.moreMenu?.close();
						};
					}

					return newMenuItem;
				});
			}

			return menuItem;
		});
	}

	/**
	 * @param {BX.UI.Viewer.Item} item
	 */
	refineItemActions(item: Item): ViewerAction[]
	{
		const defaultActions = {
			download: {
				id: 'download',
				type: 'download',
				text: Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_DOWNLOAD'),
				href: item.src,
				buttonIconClass: 'ui-btn-icon-download',
			},
			edit: {
				id: 'edit',
				type: 'edit',
				text: Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_EDIT'),
				buttonIconClass: 'ui-btn-icon-edit',
			},
			share: {
				id: 'share',
				type: 'share',
				text: Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_SHARE'),
				buttonIconClass: 'ui-btn-icon-share',
			},
			print: {
				id: 'print',
				type: 'print',
				text: Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_PRINT'),
				buttonIconClass: 'ui-btn-icon-print ui-btn-disabled',
				disableBeforeLoaded: true,
			},
			info: {
				id: 'info',
				type: 'info',
				text: Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_INFO'),
				buttonIconClass: 'ui-btn-icon-info ui-action-panel-item-last',
			},
			delete: {
				id: 'delete',
				type: 'delete',
				text: Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_DELETE'),
				buttonIconClass: 'ui-btn-icon-remove',
			},
		};

		const actions = [];
		for (const [, nakedAction] of item.getNakedActions().entries())
		{
			const action = (
				defaultActions[nakedAction.type as keyof typeof defaultActions]
					? mergeEx(defaultActions[nakedAction.type as keyof typeof defaultActions], nakedAction)
					: nakedAction
			);

			if (!action.id)
			{
				action.id = action.type;
			}

			if (action.id === 'download' && Type.isStringFilled(action.href))
			{
				if (!item.isDownloadDisabled())
				{
					item.setDownloadUrl(action.href);
				}

				continue;
			}

			if (!action.action && action.href)
			{
				action.action = () => {
					window.open(action.href, this.isExternalLink(action.href) ? '_blank' : '_self');
				};
			}

			if (Type.isString(action.action))
			{
				const params = action.params || {};
				const actionString = action.action;

				action.action = (item: Item, additionalParams?: ActionParams) => {
					try
					{
						// eslint-disable-next-line no-eval -- Preserve legacy string action handlers.
						const fn = eval(actionString);
						fn.call(this, item, params, additionalParams);
					}
					catch (e)
					{
						console.error(e);
					}
				};
			}

			actions.push(action);
		}

		return actions;
	}

	getLoader(options?: ShowOptions): ViewerElement
	{
		if (!this.layout.loader)
		{
			this.layout.loader = Dom.create('div', {
				props: {
					className: 'ui-viewer-loader',
				},
				style: {
					zIndex: -1,
				},
				children: [
					this.layout.loaderContainer = Dom.create('div', {
						props: {
							className: 'ui-viewer-loader-container',
						},
					}),
					this.layout.loaderText = Dom.create('div', {
						props: {
							className: 'ui-viewer-loader-text',
						},
						text: '',
					}),
				],
			});

			const loader = new Loader({ size: 130, target: this.layout.loaderContainer });
			void loader.show();
		}

		return this.layout.loader;
	}

	getPrevButton(): ViewerElement
	{
		if (!this.layout.prev)
		{
			const prev = Dom.create('div', {
				props: {
					className: 'ui-viewer-prev',
				},
			});
			Event.bind(prev, 'wheel', (event) => {
				this.handleMouseWheelOnControlButton(prev, event);
			}, { passive: true });
			this.layout.prev = prev;
		}

		return this.layout.prev;
	}

	getNextButton(): ViewerElement
	{
		if (!this.layout.next)
		{
			const next = Dom.create('div', {
				props: {
					className: 'ui-viewer-next',
				},
			});
			Event.bind(next, 'wheel', (event) => {
				this.handleMouseWheelOnControlButton(next, event);
			}, { passive: true });
			this.layout.next = next;
		}

		return this.layout.next;
	}

	handleMouseWheelOnControlButton(controlNode: ViewerElement, event: WheelEvent): void
	{
		if (this._timeoutIdMouseWheel)
		{
			clearTimeout(this._timeoutIdMouseWheel);
		}

		Dom.style(controlNode, 'pointerEvents', 'none');

		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-pseudo-private -- legacy public field
		this._timeoutIdMouseWheel = setTimeout(() => {
			Dom.style(controlNode, 'pointerEvents', null);
		}, 50);
	}

	getCloseButton(): ViewerElement
	{
		if (!this.layout.close)
		{
			this.layout.close = Dom.create('div', {
				props: {
					className: 'ui-viewer-close',
				},
				attrs: {
					'data-testid': 'ui-viewer-close-btn',
				},
				html:
					'<div class="ui-viewer-close-icon">'
						+ '<div class="ui-icon-set --cross-40"></div>'
					+ '</div>',
			});
		}

		return this.layout.close;
	}

	getCopyLinkIcon(): ViewerElement
	{
		if (!this.layout.copyLinkIcon)
		{
			this.layout.copyLinkIcon = new Icon({
				icon: Outline.LINK,
			}).render();

			Dom.addClass(this.layout.copyLinkIcon, 'ui-viewer-action-btn-icon');
		}

		return this.layout.copyLinkIcon;
	}

	getCopyLinkButton(): ViewerElement
	{
		if (!this.layout.copyLinkButton)
		{
			const copyLinkIconHtml = this.getCopyLinkIcon();

			this.layout.copyLinkButton = Tag.render`
				<button
					class="ui-viewer-action-btn"
					title="${Text.encode(Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_COPY_LINK') as string)}"
				>
					${copyLinkIconHtml}
				</button>
			` as ViewerElement;
		}

		return this.layout.copyLinkButton;
	}

	getCopyTextIcon(): ViewerElement
	{
		if (!this.layout.copyTextIcon)
		{
			this.layout.copyTextIcon = new Icon({
				icon: Outline.COPY,
			}).render();

			Dom.addClass(this.layout.copyTextIcon, 'ui-viewer-action-btn-icon');
		}

		return this.layout.copyTextIcon;
	}

	getCopyTextButton(): ViewerElement
	{
		if (!this.layout.copyTextButton)
		{
			const title = Text.encode(Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_COPY_TEXT') as string);

			this.layout.copyTextButton = Tag.render`
				<button class="ui-viewer-action-btn" title="${title}" aria-label="${title}">
					${this.getCopyTextIcon()}
				</button>
			` as ViewerElement;
		}

		return this.layout.copyTextButton;
	}

	/**
	 * The source text of a file is the file itself, so it is not copied when the download is disabled.
	 */
	getCopyableText(item: Item | null | undefined): string | null
	{
		if (!item || item.isDownloadDisabled())
		{
			return null;
		}

		return item.getCopyableText();
	}

	updateCopyTextButton(item: Item): void
	{
		const isVisible = this.getCopyableText(item) !== null;

		Dom.style(this.getCopyTextButton(), 'display', isVisible ? 'flex' : 'none');
	}

	getDownloadButton(): ViewerElement
	{
		if (!this.layout.downloadBtn)
		{
			this.layout.downloadBtn = Tag.render`
				<a
					class="ui-viewer-download-btn"
					data-testid="ui-viewer-download-btn"
					target="_blank"
					title="${Text.encode(Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_DOWNLOAD') as string)}"
					aria-label="${Text.encode(Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_DOWNLOAD') as string)}"
					href=""
					download
				>
					<div class="ui-icon-set --download ui-viewer-download-btn-icon"></div>
				</a>
			` as ViewerElement;
		}

		return this.layout.downloadBtn;
	}

	getMoreButton(): ViewerElement
	{
		if (!this.layout.moreBtn)
		{
			this.layout.moreBtn = Tag.render`
				<div class="ui-viewer-more-btn" onclick="${this.handleMoreBtnClick.bind(this)}">
					<div class="ui-icon-set --more ui-viewer-more-btn-icon"></div>
				</div>
			` as ViewerElement;
		}

		return this.layout.moreBtn;
	}

	isOpen(): boolean | undefined
	{
		return this._isOpen;
	}

	addBodyPadding(): void
	{
		const padding = window.innerWidth - document.documentElement.clientWidth;

		if (Reflection.getClass('BXIM.messenger.popupMessenger')
			|| padding === 0)
		{
			return;
		}

		Dom.style(document.body, 'paddingRight', `${padding}px`);

		const imBar = document.getElementById('bx-im-bar');
		if (imBar)
		{
			let borderColor = 'rgb(238, 242, 244)';

			if (Dom.hasClass(document.body, 'bitrix24-light-theme'))
			{
				borderColor = 'rgba(255, 255, 255, .1)';
			}

			if (Dom.hasClass(document.body, 'bitrix24-dark-theme'))
			{
				borderColor = 'rgba(82, 92, 105, .1)';
			}

			Dom.style(imBar, 'borderRight', `${padding}px solid ${borderColor}`);
		}

		this.isBodyPaddingAdded = true;
	}

	removeBodyPadding(): void
	{
		Dom.style(document.body, 'padding-right', null);

		const imBar = document.getElementById('bx-im-bar');
		if (imBar)
		{
			Dom.style(imBar, 'border-right', null);
		}

		this.isBodyPaddingAdded = false;
	}

	openSeparate(index: number): void
	{
		const item = this.getItemByIndex(index);
		if (!item)
		{
			return;
		}

		item.load()
			.catch((reason: ItemLoadError) => {
				this.handleItemError(reason);
			});
	}

	open(index: number): void
	{
		this.adjustViewport();
		this.addBodyPadding();

		const container = this.getViewerContainer();
		// Reopened during the closing fade: the pending cleanup would remove the reopened viewer
		this.cancelCloseCleanup();
		Dom.removeClass(container, 'ui-viewer-hide');

		const baseContainer = this.baseContainer || document.body;
		Dom.append(container, baseContainer);

		try
		{
			// Opened from an iframe: the top window has to take focus first, or Firefox keeps it in the frame
			if (!this.isEmbedded())
			{
				container.ownerDocument.defaultView?.focus();
			}
			container.focus({ preventScroll: true });
		}
		catch
		{
			// focus may be unavailable for a detached or non-focusable node
		}

		const component = ZIndexManager.getComponent(container);
		if (!component)
		{
			ZIndexManager.register(container);
		}

		ZIndexManager.bringToFront(container);

		this.createCarouselItems(index);

		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-pseudo-private -- legacy public field
		this._isOpen = true;
		this.bindPageZoomGuard();
		this.show(index, {
			asFirstToShow: true,
		});

		this.bindEvents();
	}

	setTitle(title: string | undefined): void
	{
		if (Type.isStringFilled(title))
		{
			this.getTitleContainer().textContent = title;
		}
	}

	getTitleContainer(): ViewerElement
	{
		if (!this.layout.title)
		{
			this.layout.title = Tag.render`
				<span class="ui-viewer-title-text"></span>
			` as ViewerElement;
		}

		return this.layout.title;
	}

	getExtraActions(): ViewerElement
	{
		if (!this.layout.extraActions)
		{
			this.layout.extraActions = Tag.render`
				<div class="ui-viewer-extra-actions"></div>
			` as ViewerElement;
		}

		return this.layout.extraActions;
	}

	getDefaultActions(): ViewerElement
	{
		if (!this.layout.defaultActions)
		{
			this.layout.defaultActions = Tag.render`
				<div class="ui-viewer-default-actions">
					${this.getCopyTextButton()}
					${this.getCopyLinkButton()}
					${this.getDownloadButton()}
					${this.getMoreButton()}
				</div>
			` as ViewerElement;
		}

		return this.layout.defaultActions;
	}

	observeItemLoading(item: Item): void
	{
		const supportAbort = Object.hasOwn(Object.getPrototypeOf(item), 'abort');
		if (item.isLoaded === true || !supportAbort)
		{
			return;
		}

		this.loadingItems.add(item);

		if (this.loadingItems.size > this.maxParallelLoads)
		{
			for (const queueItem of this.loadingItems)
			{
				if (queueItem === item || queueItem === this.getCurrentItem())
				{
					continue;
				}

				const success = queueItem.abort();
				if (success === true)
				{
					this.loadingItems.delete(queueItem);
					break;
				}
			}
		}
	}

	unobserveItemLoading(item: Item): void
	{
		this.loadingItems.delete(item);
	}

	updateActions(item: Item): void
	{
		const downloadButton = this.getDownloadButton();

		if (item.isDownloadDisabled())
		{
			downloadButton.removeAttribute('href');
			Dom.style(downloadButton, 'display', 'none');
		}
		else
		{
			downloadButton.setAttribute('href', item.getDownloadUrl() as string);
			Dom.style(downloadButton, 'display', '');
		}

		const hasMoreMenuItems = item.getActions().length > 0 || item.getMoreMenuItems().length > 0;

		if (hasMoreMenuItems)
		{
			Dom.removeClass(this.getMoreButton(), '--hidden');
		}
		else
		{
			Dom.addClass(this.getMoreButton(), '--hidden');
		}

		this.renderExtraActions(item);
		if (!item.isLoaded)
		{
			this.lockExtraActions();
		}

		const copyLinkButton = this.getCopyLinkButton();
		const linkUrl = item.getLinkUrl();

		if (Type.isStringFilled(linkUrl))
		{
			Dom.style(copyLinkButton, 'display', 'flex');

			copyLinkButton.dataset.url = linkUrl;
		}
		else
		{
			Dom.style(copyLinkButton, 'display', 'none');

			delete copyLinkButton.dataset.url;
		}

		this.updateCopyTextButton(item);
	}

	getCarouselContainer(): ViewerElement
	{
		if (!this.layout.carouselContainer)
		{
			this.layout.carouselContainer = Tag.render`
				<div class="ui-viewer-carousel">
					${this.getCarouselScrollable()}
				</div>
			` as ViewerElement;
		}

		return this.layout.carouselContainer;
	}

	getCarouselScrollable(): ViewerElement
	{
		if (!this.layout.carouselScrollable)
		{
			this.layout.carouselScrollable = Tag.render`
				<div
					class="ui-viewer-carousel-scrollable"
					onscroll="${Runtime.debounce(this.handleCarouselScroll, 200, this)}"
				>
					${this.getCarouselItems()}
				</div>
			` as ViewerElement;
		}

		return this.layout.carouselScrollable;
	}

	getCarouselItems(): ViewerElement
	{
		if (!this.layout.carouselItems)
		{
			this.layout.carouselItems = Tag.render`
				<div class="ui-viewer-carousel-items" onclick="${this.handleCarouselClick.bind(this)}"></div>
			` as ViewerElement;
		}

		return this.layout.carouselItems;
	}

	getCarouselItemWidth(selected: boolean = false): number
	{
		const margin = 4 * 2;

		return selected ? 72 + margin : 46 + margin;
	}

	createCarouselItems(selectedIndex: number): void
	{
		const itemsContainer = this.getCarouselItems();
		Dom.clean(itemsContainer);
		Dom.style(itemsContainer, 'paddingLeft', null);
		Dom.style(itemsContainer, 'paddingRight', null);
		Dom.style(this.getCarouselContainer(), 'width', null);

		Dom.remove(this.getCarouselContainer());

		if (!this.isCarouselEnabled())
		{
			return;
		}

		for (const [index, item] of this.items.entries())
		{
			const container = Tag.render`
				<div class="ui-viewer-carousel-item" data-index="${index}"></div>
			` as ViewerElement;

			if (index === selectedIndex)
			{
				Dom.addClass(container, '--selected');
			}

			if (item.getPreviewUrl() === null)
			{
				const icon = this.createItemIcon(item);
				icon.renderTo(container);
			}
			else
			{
				const img = document.createElement('img');
				img.className = 'ui-viewer-carousel-item-preview-img';
				img.onerror = this.handlers.handleCarouselItemError as OnErrorEventHandler;

				// Preload first 10 items
				if (index <= 10 || (item.getPreviewUrl() as string).startsWith('blob:'))
				{
					img.src = item.getPreviewUrl() as string;
				}
				else
				{
					img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
					container.dataset.lazyloadSrc = item.getPreviewUrl() as string;
				}

				Dom.append(img, container);
			}

			Dom.append(container, this.getCarouselItems());
		}

		Dom.append(this.getCarouselContainer(), this.getViewerContainer());

		const maxViewportWidth = this.getCarouselItemWidth() * 6 + this.getCarouselItemWidth(true); // 7 items
		const minViewportWidth = (
			(this.getItemsCount() - 1) * this.getCarouselItemWidth() + this.getCarouselItemWidth(true) / 2
		) * 2;

		const viewportWidth = Math.max(
			this.getCarouselContainer().offsetWidth,
			Math.min(minViewportWidth, maxViewportWidth),
		);
		const offset = viewportWidth / 2 - this.getCarouselItemWidth(true) / 2;

		Dom.style(this.getCarouselContainer(), {
			width: `${viewportWidth}px`,
		});

		Dom.style(itemsContainer, {
			paddingLeft: `${offset}px`,
			paddingRight: `${offset}px`,
		});
	}

	loadCarouselPreviews(): void
	{
		const itemWidth = this.getCarouselItemWidth();
		const scrollContainer = this.getCarouselItems().parentNode as HTMLElement;
		const windowWidth = (scrollContainer.parentNode as HTMLElement).offsetWidth;
		const itemsInWindow = Math.round(windowWidth / itemWidth);
		const scrollLeft = scrollContainer.scrollLeft;

		const middleItemIndex = Math.ceil(scrollLeft / itemWidth);
		const leftItemIndex = Math.max(middleItemIndex - itemsInWindow, 0);
		const rightItemIndex = Math.min(middleItemIndex + itemsInWindow * 1.5, this.items.length - 1);

		for (let index = leftItemIndex; index <= rightItemIndex; index++)
		{
			const carouselItem = this.getCarouselItems().children[index] as HTMLElement;
			if (carouselItem.dataset.lazyloadSrc)
			{
				const img = carouselItem.firstElementChild as HTMLImageElement;
				img.src = carouselItem.dataset.lazyloadSrc;

				Dom.attr(carouselItem, 'data-lazyload-src', null);
			}
		}
	}

	getFileExtension(filename: string | undefined): string
	{
		const position = Type.isStringFilled(filename) ? filename.lastIndexOf('.') : -1;

		return position > 0 ? (filename as string).slice(Math.max(0, position + 1)) : '';
	}

	handleCarouselClick(event: MouseEvent): void
	{
		const container = (event.target as HTMLElement).closest<HTMLElement>('.ui-viewer-carousel-item');
		if (!container)
		{
			return;
		}

		const index = Number(container.dataset.index);

		this.show(index);
	}

	handleCarouselScroll(event: globalThis.Event): void
	{
		this.loadCarouselPreviews();
	}

	handleCarouselItemError(event: globalThis.Event): void
	{
		const container = (event.target as HTMLElement)
			.closest<HTMLElement>('.ui-viewer-carousel-item') as HTMLElement
		;
		const index = container.dataset.index as string;
		const item = this.getItemByIndex(index) as Item;

		Dom.clean(container);

		const icon = this.createItemIcon(item);
		icon.renderTo(container);
	}

	createItemIcon(
		item: Item,
	): InstanceType<typeof import('ui.icons.generator').FileIcon>
	{
		return new FileIcon({
			name: this.getFileExtension(item.getTitle()) || '...',
			size: 18,
			mini: false,
		});
	}

	isCarouselEnabled(): boolean
	{
		if (this.items.length < 2)
		{
			return false;
		}

		return this.items.some((item) => {
			return item.getPreviewUrl() !== null;
		});
	}

	selectCarouselItem(index: number, smooth: boolean = true): boolean | void
	{
		if (!this.isCarouselEnabled())
		{
			return;
		}

		const currentSelected = this.getCarouselItems().querySelector('.ui-viewer-carousel-item.--selected');
		if (currentSelected)
		{
			Dom.removeClass(currentSelected, '--selected');
		}

		const newSelected = this.getCarouselItems().querySelector(`.ui-viewer-carousel-item[data-index="${index}"]`);
		Dom.addClass(newSelected, '--selected');

		this.adjustCarouselPosition(this.currentIndex, smooth);
		this.loadCarouselPreviews();
	}

	adjustCarouselPosition(
		index: number | null,
		smooth: boolean = true,
	): boolean
	{
		if (!this.isCarouselEnabled())
		{
			return false;
		}

		const scrollContainer = this.getCarouselItems().parentNode as HTMLElement;
		const carouselItem = this.getCarouselItems().querySelector<HTMLElement>(
			`.ui-viewer-carousel-item[data-index="${index}"]`,
		);
		if (carouselItem === null)
		{
			return false;
		}

		const scrollLeft = this.getCarouselItemWidth() * (index as number);
		if (scrollContainer.scrollLeft !== scrollLeft)
		{
			scrollContainer.scrollTo({
				left: scrollLeft,
				behavior: smooth ? 'smooth' : 'instant',
			});

			return true;
		}

		return false;
	}

	hideCurrentItem(): void
	{
		if (this.getCurrentItem())
		{
			const modifierContainer = this.layout.container;
			const containerModifiers = (this.getCurrentItem() as Item).listContainerModifiers();
			if (containerModifiers.length > 0)
			{
				Dom.removeClass(modifierContainer, containerModifiers);
			}

			(this.getCurrentItem() as Item).beforeHide();
		}

		this.moreMenu?.close();

		Dom.clean(this.layout.itemContainer);
	}

	updateControls(): void
	{
		if (!this.allowToUseCycleMode() && (this.currentIndex as number) + 1 >= this.items.length)
		{
			Dom.addClass(this.getNextButton(), 'ui-viewer-navigation-hide');
		}
		else
		{
			Dom.removeClass(this.getNextButton(), 'ui-viewer-navigation-hide');
		}

		if (!this.allowToUseCycleMode() && this.currentIndex === 0)
		{
			Dom.addClass(this.getPrevButton(), 'ui-viewer-navigation-hide');
		}
		else
		{
			Dom.removeClass(this.getPrevButton(), 'ui-viewer-navigation-hide');
		}
	}

	/**
	 * @return {BX.UI.Viewer.Item}
	 */
	getCurrentItem(): Item | null | undefined
	{
		return this.getItemByIndex(this.currentIndex);
	}

	/**
	 * @param {HTMLElement} node
	 * @return {int}
	 */
	getIndexByNode(node: ViewerNode): number | null
	{
		let nodeIndex = null;
		this.items.forEach((item, index) => {
			if (item.sourceNode === node)
			{
				nodeIndex = index;
			}
		});

		return nodeIndex;
	}

	/**
	 *
	 * @param index
	 * @returns BX.UI.Viewer.Item
	 */
	getItemByIndex(rawIndex: number | string | null): Item | null | undefined
	{
		let index = rawIndex;

		index = parseInt(index as string, 10);

		onCustomEvent('BX.UI.Viewer.Controller:onGetItemByIndex', [this, index]);

		if (index < 0 || (index - 1) > this.items.length)
		{
			return null;
		}

		return this.items[index];
	}

	getItemsCount(): number
	{
		return this.items.length;
	}

	handleClickOnItemContainer(event: MouseEvent): void
	{
		(this.getCurrentItem() as Item).handleClickOnItemContainer(event);
	}

	allowToUseCycleMode(): boolean | undefined
	{
		let cycleMode = this.cycleMode;
		const groupBy = (this.getCurrentItem() as Item).getGroupBy();
		if (this.optionsByGroup[groupBy as string] && Object.prototype.hasOwnProperty.call(
			this.optionsByGroup[groupBy as string],
			'cycleMode',
		))
		{
			cycleMode = this.optionsByGroup[groupBy as string].cycleMode;
		}

		return this.items.length > 1 && cycleMode;
	}

	showNext(): void
	{
		let index = (this.currentIndex as number) + 1;
		if (this.allowToUseCycleMode() && index >= this.items.length)
		{
			index = 0;
		}

		this.show(index);
	}

	showPrev(): void
	{
		let index = (this.currentIndex as number) - 1;
		if (this.allowToUseCycleMode() && index === -1)
		{
			index = this.items.length - 1;
		}

		this.show(index);
	}

	close(): void
	{
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-pseudo-private -- legacy public field
		this._isOpen = false;
		this.showGeneration++;
		this.hideCopyResultHints();
		this.unbindImageGestures();
		this.unbindPageZoomGuard();

		onCustomEvent('BX.UI.Viewer.Controller:onClose', [this]);

		Dom.addClass(this.layout.container, 'ui-viewer-hide');
		this.restoreViewport();
		this.hideCurrentItem();

		// transitionend may never fire, so the page state is restored right away
		if (this.shouldLockPageScroll())
		{
			this.unLockScroll();
		}

		if (this.isBodyPaddingAdded)
		{
			this.removeBodyPadding();
		}

		this.cancelCloseCleanup();
		this.closeCleanupHandler = () => {
			this.closeCleanupHandler = null;
			ZIndexManager.unregister(this.layout.container as ViewerElement);
			Dom.remove(this.layout.container);
			Dom.removeClass(this.layout.container, 'ui-viewer-hide');
			Event.unbindAll(this.layout.container);

			this.unbindEvents();
			this.disableReadingMode();
		};

		if (this.layout.container)
		{
			Event.bind(this.layout.container, 'transitionend', this.closeCleanupHandler);
		}

		// this.items = null;
		// this.currentIndex = null;
		// this.layout.container = null;
		// this.layout.close = null;
	}

	cancelCloseCleanup(): void
	{
		if (this.closeCleanupHandler)
		{
			if (this.layout.container)
			{
				Event.unbind(this.layout.container, 'transitionend', this.closeCleanupHandler);
			}

			this.closeCleanupHandler = null;
		}
	}

	async copyLink(): Promise<void>
	{
		const url = this.getCopyLinkButton().dataset.url;

		if (!Type.isStringFilled(url))
		{
			return;
		}

		const generation = this.showGeneration;
		let isSuccess = false;

		if (navigator.clipboard && window.isSecureContext)
		{
			try
			{
				await navigator.clipboard.writeText(url);

				isSuccess = true;
			}
			catch
			{
				// fall back to the legacy clipboard copy below
			}
		}

		if (!isSuccess)
		{
			// Outside a secure context only the legacy copy works, and the pages with the viewer may not have it loaded
			if (!BX.clipboard)
			{
				await Runtime.loadExtension('clipboard').catch(() => null);
			}

			isSuccess = Boolean(BX.clipboard?.copy(url));
		}

		const hintText = isSuccess
			? Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_COPY_LINK_SUCCESS') as string
			: Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_COPY_LINK_ERROR') as string
		;

		await this.showCopyResultHint('copyLinkHint', this.getCopyLinkIcon(), hintText, generation);
	}

	async copyText(): Promise<void>
	{
		const text = this.getCopyableText(this.getCurrentItem());
		if (text === null)
		{
			return;
		}

		const generation = this.showGeneration;
		const isSuccess = await this.writeTextToClipboard(text);

		const hintText = isSuccess
			? Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_COPY_TEXT_SUCCESS') as string
			: Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_COPY_TEXT_ERROR') as string
		;

		await this.showCopyResultHint('copyTextHint', this.getCopyTextIcon(), hintText, generation);
	}

	async writeTextToClipboard(text: string): Promise<boolean>
	{
		if (navigator.clipboard && window.isSecureContext)
		{
			try
			{
				await navigator.clipboard.writeText(text);

				return true;
			}
			catch
			{
				// Fall back to the textarea copy below. Safari allows it only within the click,
				// which is over after the await, so there the fallback fails as well and the error hint is shown
			}
		}

		return this.copyWithTextarea(text);
	}

	/**
	 * BX.clipboard copies a rendered selection, which collapses spaces and tabs,
	 * while a textarea keeps the indentation of code. A textarea turns CR and CRLF into LF,
	 * so the copy event puts the original text into the clipboard where the browser allows it.
	 */
	copyWithTextarea(text: string): boolean
	{
		const activeElement = document.activeElement;
		const selection = window.getSelection();
		const ranges: Range[] = [];
		for (let index = 0; index < (selection?.rangeCount ?? 0); index++)
		{
			ranges.push((selection as Selection).getRangeAt(index));
		}

		const textarea = Dom.create('textarea', {
			attrs: { readonly: 'readonly', 'aria-hidden': 'true' },
			// iOS zooms the page into a focused field with a font smaller than 16px
			style: { position: 'fixed', top: '-1000px', left: '-1000px', opacity: '0', fontSize: '16px' },
		}) as HTMLTextAreaElement;
		textarea.value = text;
		const putOriginalText = (event: ClipboardEvent): void => {
			if (event.clipboardData)
			{
				event.clipboardData.setData('text/plain', text);
				event.preventDefault();
			}
		};
		Event.bind(textarea, 'copy', putOriginalText);
		Dom.append(textarea, document.body);
		textarea.select();
		// iOS Safari does not select the text of a readonly textarea by select() alone
		textarea.setSelectionRange(0, textarea.value.length);

		let isSuccess = false;
		try
		{
			isSuccess = document.execCommand('copy');
		}
		catch
		{
			isSuccess = false;
		}

		Event.unbind(textarea, 'copy', putOriginalText);
		Dom.remove(textarea);
		if (activeElement instanceof HTMLElement)
		{
			activeElement.focus({ preventScroll: true });
		}

		if (selection)
		{
			selection.removeAllRanges();
			ranges.forEach((range) => selection.addRange(range));
		}

		return isSuccess;
	}

	/**
	 * @param generation The value of showGeneration at the click: the hint is shown only for the same item.
	 */
	async showCopyResultHint(
		hintKey: CopyHintKey,
		target: ViewerElement,
		text: string,
		generation: number,
	): Promise<void>
	{
		LiveAnnouncer.announce(text, 'polite');

		// ui.hint is needed only here, so the pages with the viewer do not load it upfront.
		// The value is already copied, so a failed load only leaves the result without a hint
		const hintExports = await (Runtime.loadExtension('ui.hint') as unknown as Promise<HintExports>)
			.catch(() => null);
		if (!hintExports)
		{
			return;
		}

		const { Hint } = hintExports;
		if (!this.layout[hintKey])
		{
			this.layout[hintKey] = Hint.createInstance();
		}

		// The viewer may be closed or switched to another item while the value was copied or ui.hint was loading.
		// The button is shared by all items, so the hint would belong to the other item,
		// and a hint for a hidden target would show up in the corner of the page
		if (generation !== this.showGeneration || target.getClientRects().length === 0)
		{
			return;
		}

		const hint = this.layout[hintKey] as ViewerHint;
		hint.show(target, text);

		// A repeated click shows the hint again, the timer of the previous click must not hide it early
		clearTimeout(this.copyHintTimers[hintKey]);
		this.copyHintTimers[hintKey] = setTimeout(() => hint.hide(target), 500);
	}

	hideCopyResultHints(): void
	{
		const targets: Record<CopyHintKey, ViewerElement | null> = {
			copyLinkHint: this.layout.copyLinkIcon,
			copyTextHint: this.layout.copyTextIcon,
		};

		Object.entries(targets).forEach(([hintKey, target]) => {
			const key = hintKey as CopyHintKey;
			const hint = this.layout[key];
			if (!hint || !target)
			{
				return;
			}

			clearTimeout(this.copyHintTimers[key]);
			delete this.copyHintTimers[key];
			hint.hide(target);
		});
	}

	showLoading(rawOptions?: ShowOptions): void
	{
		const options = rawOptions || {};
		options.zIndex = Type.isNumber(options.zIndex) ? options.zIndex : -1;

		Dom.append(this.getLoader(), this.layout.inner);
		this.setTextOnLoading(options.text || '');
		Dom.style(this.layout.loader, 'zIndex', options.zIndex);
	}

	setTextOnLoading(text: string | null): void
	{
		(this.layout.loaderText as ViewerElement).textContent = text;
	}

	hideLoading(): void
	{
		Dom.remove(this.layout.loader);
	}

	lockScroll(): void
	{
		if (this.isScrollLocked)
		{
			return;
		}

		const bodyStyle = document.body.style;
		// Inline !important wins over page template rules like body.im-chat-embedded { overflow-y: auto }
		this.bodyOverflowBeforeLock = ['overflow-x', 'overflow-y'].map((property) => ({
			property,
			value: bodyStyle.getPropertyValue(property),
			priority: bodyStyle.getPropertyPriority(property),
		}));

		Dom.addClass(document.body, 'ui-viewer-lock-body');
		bodyStyle.setProperty('overflow', 'hidden', 'important');

		this.isScrollLocked = true;
	}

	unLockScroll(): void
	{
		Dom.removeClass(document.body, 'ui-viewer-lock-body');

		if (!this.isScrollLocked)
		{
			return;
		}

		const bodyStyle = document.body.style;
		bodyStyle.removeProperty('overflow');
		(this.bodyOverflowBeforeLock || []).forEach(({ property, value, priority }) => {
			if (value !== '')
			{
				bodyStyle.setProperty(property, value, priority);
			}
		});

		this.bodyOverflowBeforeLock = null;
		this.isScrollLocked = false;
	}

	renderExtraActions(item: Item): HTMLElement | void
	{
		this.cleanExtraActions();
		Dom.append(item.renderExtraActions() as HTMLElement | undefined, this.getExtraActions());
	}

	cleanExtraActions(): void
	{
		Dom.clean(this.getExtraActions());
	}

	lockExtraActions(): void
	{
		Dom.addClass(this.getExtraActions(), '--locked');
	}

	unlockExtraActions(): void
	{
		Dom.removeClass(this.getExtraActions(), '--locked');
	}

	handleWindowResize(): void
	{
		this.adjustViewerHeight();
		const item = this.getCurrentItem();
		if (item)
		{
			item.handleResize();
		}
	}

	adjustViewerHeight(): void
	{
		if (!this.layout.container || Browser.isMobile())
		{
			return;
		}

		Dom.style(this.layout.container, 'height', `${document.documentElement.clientHeight}px`);
	}

	getViewerContainer(): ViewerElement
	{
		if (!this.layout.container)
		{
			this.layout.container = Dom.create('div', {
				props: {
					className: 'ui-viewer',
					tabIndex: 22_081_990,
				},
				attrs: {
					'data-testid': 'ui-viewer',
				},
				style: {
					height: `${window.clientHeight}px`,
				},
				children: [
					Tag.render`
						<div class="ui-viewer-header">
							<div class="ui-viewer-author"></div>
							<div class="ui-viewer-title">
								${this.getTitleContainer()}
							</div>
							<div class="ui-viewer-actions">
								${this.getExtraActions()}
								${this.getDefaultActions()}
								${this.getCloseButton()}
							</div>
						</div>
					`,
					this.layout.inner = Dom.create('div', {
						props: {
							className: 'ui-viewer-inner',
						},
						children: [
							this.getItemContainer(),
						],
					}),
					this.getPrevButton(),
					this.getNextButton(),
				],
			});
		}

		return this.layout.container;
	}

	getItemContainer(): ViewerElement
	{
		if (!this.layout.itemContainer)
		{
			this.layout.itemContainer = Dom.create('div', {
				props: {
					className: 'ui-viewer-inner-content',
				},
			});
		}

		return this.layout.itemContainer;
	}

	handleTouchStart(event: TouchEvent): void
	{
		const touchObject = event.changedTouches[0];
		this.swipeDirection = null;
		this.startX = touchObject.pageX;
		this.startY = touchObject.pageY;
		this.startTime = Date.now();
		this.isSwipeTaken = this.getCurrentItem()?.isSwipeTakenByTarget(event.target) === true;
		// event.preventDefault();
	}

	handleTouchEnd(event: TouchEvent): void
	{
		const touchObject = event.changedTouches[0];
		const allowedTime = 300;
		const threshold = 80;
		const restraint = 100;
		const distanceX = touchObject.pageX - (this.startX as number);
		const distanceY = touchObject.pageY - (this.startY as number);
		const elapsedTime = Date.now() - (this.startTime as number);

		if (
			!this.isSwipeTaken
			&& elapsedTime <= allowedTime
			&& Math.abs(distanceX) >= threshold
			&& Math.abs(distanceY) <= restraint
		)
		{
			this.swipeDirection = (distanceX < 0) ? 'left' : 'right';
		}
		// else if (Math.abs(distanceY) >= threshold && Math.abs(distanceX) <= restraint)
		// {
		// 	this.swipeDirection = (distanceY < 0) ? 'up' : 'down';
		// }

		switch (this.swipeDirection)
		{
			case 'left':
				this.showPrev();
				break;
			case 'right':
				this.showNext();
				break;

			default:
				break;
		}

		// event.preventDefault();
	}

	isOnTop(): boolean
	{
		if (!this.isOpen())
		{
			return false;
		}

		if (Reflection.getClass('BXIM.messenger') && BXIM.messenger.popupMessenger)
		{
			return true;
		}

		// main.sidepanel is not a dependency of the viewer, it is used only if the page has loaded it
		const sidePanel = Reflection.getClass('BX.SidePanel.Instance') as SidePanelManager | null;
		const topSlider = sidePanel?.getTopSlider();
		if (!topSlider)
		{
			return true;
		}

		return this.getZindex() > topSlider.getZindex();
	}

	handleKeyPress(event: KeyboardEvent): boolean | void
	{
		if (!this.isOnTop())
		{
			return;
		}

		if (event.metaKey)
		{
			return;
		}

		const handled = (this.getCurrentItem() as Item).handleKeyPress(event);
		if (handled === true)
		{
			return;
		}

		// Space presses a focused button of the viewer, as everywhere else, instead of moving to the next item.
		// The focus may stay on a button of the page that opened the viewer, Space still moves to the next item there
		if (
			event.code === 'Space'
			&& event.target instanceof Element
			&& this.layout.container?.contains(event.target)
			&& event.target.closest('button, [role="button"]')
		)
		{
			return;
		}

		switch (event.code)
		{
			case 'Space':
			case 'ArrowRight':
				this.showNext();
				event.preventDefault();
				event.stopPropagation();

				break;
			case 'ArrowLeft':
				this.showPrev();
				event.preventDefault();
				event.stopPropagation();

				break;
			case 'Escape':
				this.close();
				event.preventDefault();
				event.stopPropagation();

				break;

			default:
				break;
		}
	}

	setOptionsByGroup(groupBy: string, options: GroupOptions): Controller
	{
		this.optionsByGroup[groupBy as string] = options;

		return this;
	}

	getCachedData(id: string | Uri | undefined): CachedItemData | null | undefined
	{
		return this.cachedData[String(id)];
	}

	setCachedData(id: string | Uri | undefined, data: CachedItemData): void
	{
		this.cachedData[String(id)] = data;
	}

	unsetCachedData(id: string | Uri | undefined): void
	{
		this.cachedData[String(id)] = null;
	}

	/**
	 * @param {String} type
	 * @param {String} className
	 */
	addType(type: string, className: string): void
	{
		// Taken from the namespace at the call time, so that an override by a module is used, as before
		BX.UI.Viewer.addType(type, className);
	}
}

let instance: Controller | null = null;

export function getInstance(): Controller
{
	const rootWindow = Page.getRootWindow() as ViewerWindow;
	if (rootWindow !== window && rootWindow.BX?.UI?.Viewer?.Instance)
	{
		return rootWindow.BX.UI.Viewer.Instance;
	}

	if (instance === null)
	{
		instance = new Controller({});
	}

	return instance;
}

/**
 * @param type
 * @param {HTMLElement} node
 * @return {BX.UI.Viewer.Item}
 */
export const buildItemByTypeAndNode = function(ItemType: typeof Item, node: HTMLElement): Item
{
	const item = new ItemType();

	if (!(item instanceof Item))
	{
		throw new TypeError("BX.UI.Viewer.buildItemByTypeAndNode: 'item' has to be instance of BX.UI.Viewer.Item.");
	}

	item.bindSourceNode(node);
	item.setPropertiesByNode(node);
	item.setActions(getInstance().refineItemActions(item));

	return item;
};

/**
 * @param {HTMLElement} node
 * @returns {BX.UI.Viewer.Item}
 */
export const buildItemByNode = function(node: HTMLElement): Item
{
	if (!Type.isDomNode(node))
	{
		throw new Error("BX.UI.Viewer.buildItemByNode: 'node' has to be DomNode.");
	}

	let typeCode = node.dataset.viewerType;
	if (!typeCode && node.tagName.toLowerCase() === 'img')
	{
		typeCode = 'image';
	}

	// The namespace functions are taken at the call time, so that their overrides by modules work
	BX.UI.Viewer.triggerEventToFindTypeClass(typeCode);

	// A markdown node that opens its page in a separate tab keeps the class it names;
	// a separate node without the class is built by the built-in item
	const isSeparateMarkdown = typeCode === 'markdown'
		&& Boolean(node.dataset.viewerSeparateItem)
		&& Boolean(node.dataset.viewerTypeClass)
	;

	const className = isSeparateMarkdown ? undefined : types[typeCode as string];
	if (className)
	{
		return BX.UI.Viewer.buildItemByTypeAndNode(Reflection.getClass(className) as typeof Item, node);
	}

	if (node.dataset.viewerTypeClass)
	{
		if (!Reflection.getClass(node.dataset.viewerTypeClass))
		{
			throw new Error(`BX.UI.Viewer.buildItemByNode: could not find class ${node.dataset.viewerTypeClass}`);
		}

		const typeClass = Reflection.getClass(node.dataset.viewerTypeClass) as typeof Item;

		return BX.UI.Viewer.buildItemByTypeAndNode(typeClass, node);
	}

	console.warn(`BX.UI.Viewer.buildItemByNode: could not find class to build type {${typeCode}}`);

	return BX.UI.Viewer.buildItemByTypeAndNode(Reflection.getClass(types.unknown) as typeof Item, node);
};

const types: Record<string, string> = {
	image: 'BX.UI.Viewer.Image',
	plainText: 'BX.UI.Viewer.PlainText',
	unknown: 'BX.UI.Viewer.Unknown',
	video: 'BX.UI.Viewer.Video',
	audio: 'BX.UI.Viewer.Audio',
	document: 'BX.UI.Viewer.Document',
	code: 'BX.UI.Viewer.HightlightCode',
	markdown: 'BX.UI.Viewer.Markdown',
};

/**
 * @param {String} type
 * @param {String} className
 */
export const addType = function(type: string, className: string): void
{
	types[type] = className;
};

export const triggerEventToFindTypeClass = function(type: string | undefined): void
{
	onCustomEvent('BX.UI.Viewer.Controller:onFindType', [getInstance(), type]);
};

/**
 * @param {HTMLElement} container
 * @param filter
 */
export const bind = function(container: HTMLElement, rawFilter?: DelegateFilter): void
{
	let filter = rawFilter;

	if (!Type.isDomNode(container))
	{
		throw new Error("BX.UI.Viewer.bind: 'container' has to be DomNode.");
	}

	if (!Type.isPlainObject(filter) && !Type.isFunction(filter))
	{
		filter = function(node: HTMLElement) {
			return Type.isElementNode(node) && Object.prototype.hasOwnProperty.call(node.dataset, 'viewer');
		};
	}

	bindDelegate(container, 'click', filter, (event: MouseEvent) => {
		const nodes = findChildren(container, filter, true);
		let indexToShow = 0;
		const targetNode = getEventTarget(event);
		if (targetNode.tagName !== 'A' && targetNode.closest('a[target="_blank"]'))
		{
			return false;
		}

		const rootWindow = Page.getRootWindow() as ViewerWindow;
		const openViewer = () => {
			const items = nodes.map((node: HTMLElement, index: number) => {
				if (node === targetNode)
				{
					indexToShow = index;
				}

				return rootWindow.BX.UI.Viewer.buildItemByNode(node);
			});

			rootWindow.BX.UI.Viewer.Instance.setItems(items)
				.then(() => {
					rootWindow.BX.UI.Viewer.Instance.open(indexToShow);
				})
				.catch(() => {
					// Fail silently
				});
		};

		if (rootWindow !== window && !rootWindow.BX?.UI?.Viewer?.Instance)
		{
			rootWindow.BX.loadExt('ui.viewer')
				.then(() => {
					openViewer();
				})
				.catch(() => {
					// Fail Silently
				});
		}
		else
		{
			openViewer();
		}

		return event.preventDefault();
	});
};

const shouldLoadExtensions = function(extension: string): boolean {
	if (extension === 'disk.viewer.actions' && Reflection.getClass('BX.Disk.Viewer.Actions'))
	{
		return false;
	}

	return !(extension === 'disk.viewer.document-item' && Reflection.getClass('BX.Disk.Viewer.DocumentItem'));
};

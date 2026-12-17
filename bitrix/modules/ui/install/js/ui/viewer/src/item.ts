import {
	Loc,
	Page,
	Text,
	Type,
	Uri,
	ajax,
} from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { type MenuItem, type MenuItemOptions } from 'main.popup';

import { type Controller } from './controller';
import { type ViewerGlobal, type ViewerWindow } from './register-viewer';

export type ViewerNode = HTMLElement & { src?: string, alt?: string };
export type Timer = ReturnType<typeof window.setTimeout>;
export type ActionParams = Record<string, unknown>;
export type ActionHandler = (this: Controller, item: Item, additionalParams?: ActionParams) => unknown;
export type ViewerAction = Omit<MenuItemOptions, 'onclick' | 'items' | 'text' | 'id'> & {
	id?: string,
	type?: string,
	text?: string | null,
	href?: string,
	action?: string | ActionHandler,
	params?: ActionParams,
	extension?: string | string[],
	buttonIconClass?: string,
	disableBeforeLoaded?: boolean,
	onclick?: string | ((event: Event, item: MenuItem) => void),
	items?: ViewerAction[],
};
export type ItemOptions = {
	title?: string,
	src?: string,
	nakedActions?: ViewerAction[],
	actions?: ViewerAction[],
	contentType?: string,
	downloadDisabled?: boolean,
	transformationTimeout?: number,
	resizedSrc?: string,
	width?: number | string,
	height?: number | string,
	content?: string,
};
export type ReloadOptions = { forceTransformation?: boolean };
export type ShowOptions = { asFirstToShow?: boolean, zIndex?: number, text?: string };
export type CachedItemData = { resizedSrc?: string, content?: string };
export type ItemLoadError = {
	item?: Item,
	type?: string,
	status?: string,
	errors?: { code: number | string, message?: string }[],
	message?: string,
	description?: string,
};
export type ItemResponse = {
	data?: { transformation?: boolean,
		pullTag?: string,
		data?: {
			src?: string,
			contentType?: string,
			width?: number,
			height?: number,
			sources?: VideoSource[],
		} },
	errors?: ItemLoadError['errors'],
};
export type VideoSource = { src?: string, type?: string };
export type ItemLayout = { container: HTMLElement | null, actions?: HTMLElement | null };

declare const BX: ViewerGlobal;

export class Item
{
	declare controller: Controller | null;
	declare title: string | undefined;
	declare src: string | Uri | undefined;
	declare nakedActions: ViewerAction[];
	declare actions: ViewerAction[];
	declare contentType: string | undefined;
	declare isLoaded: boolean;
	declare isLoading: boolean;
	declare isTransforming: boolean;
	declare isTransformationError: boolean;
	declare sourceNode: ViewerNode | null;
	declare transformationTimeoutId: Timer | null;
	declare longPollingTimeoutId: Timer | null;
	declare viewerGroupBy: string | null | undefined;
	declare previewUrl: string | null;
	declare linkUrl: string | null;
	declare downloadUrl: string | null;
	declare downloadDisabled: boolean;
	declare isSeparate: string | false;
	declare transformationTimeout: number;
	declare layout: ItemLayout;
	declare onTransformationComplete: (event: BaseEvent) => void;
	declare options: ItemOptions;
	// eslint-disable-next-line @bitrix24/bitrix24-rules/no-pseudo-private -- legacy public field
	declare _loadPromise?: Promise<Item>;
	declare rejectLoading?: (reason: ItemLoadError) => void;

	constructor(rawOptions?: ItemOptions)
	{
		const options = rawOptions || {};

		/**
		 * @type {BX.UI.Viewer.Controller}
		 */
		this.controller = null;
		this.title = options.title;
		this.src = options.src;
		this.nakedActions = Type.isArrayFilled(options.nakedActions) ? options.nakedActions : [];
		this.actions = Type.isArrayFilled(options.actions) ? options.actions : [];
		this.contentType = options.contentType;
		this.isLoaded = false;
		this.isLoading = false;
		this.isTransforming = false;
		this.isTransformationError = false;
		this.sourceNode = null;
		this.transformationTimeoutId = null;
		this.longPollingTimeoutId = null;
		this.viewerGroupBy = null;
		this.previewUrl = null;
		this.linkUrl = null;
		this.downloadUrl = null;
		this.downloadDisabled = options.downloadDisabled === true;
		this.isSeparate = false;
		this.transformationTimeout = options.transformationTimeout || 22000;
		this.layout = {
			container: null,
		};

		this.onTransformationComplete = this.handleTransformationComplete.bind(this);
		this.options = options;

		this.init();
	}

	setController(controller: Controller): void
	{
		// The controller module imports this one, so the class is taken from the namespace
		if (!(controller instanceof BX.UI.Viewer.Controller))
		{
			throw new TypeError("BX.UI.Viewer.Item: 'controller' has to be instance of BX.UI.Viewer.Controller.");
		}

		this.controller = controller;
	}

	/**
	 * @param {HTMLElement} node
	 */
	setPropertiesByNode(node: ViewerNode): void
	{
		this.title = node.dataset.title || node.title || node.alt;
		this.src = node.dataset.src;
		this.viewerGroupBy = node.dataset.viewerGroupBy;
		this.isSeparate = node.dataset.viewerSeparateItem || false;
		this.nakedActions = node.dataset.actions ? JSON.parse(node.dataset.actions) : [];

		let previewUrl = null;
		if (Type.isStringFilled(node.dataset.viewerPreview))
		{
			previewUrl = node.dataset.viewerPreview;
		}
		else if (Type.isStringFilled(node.dataset.bxPreview))
		{
			previewUrl = node.dataset.bxPreview;
		}
		else if (Type.isStringFilled(node.dataset.thumbSrc))
		{
			previewUrl = node.dataset.thumbSrc;
		}
		else
		{
			previewUrl = this.getSourcePreviewUrl(node);
		}

		this.previewUrl = previewUrl === null || previewUrl.startsWith('data:image') ? null : previewUrl;
		this.linkUrl = node.dataset.unifiedLink ?? null;
		this.downloadDisabled = node.dataset.viewerDownloadDisabled === 'true';
	}

	/**
	 * The preview of an item whose node has no preview data
	 */
	getSourcePreviewUrl(node: ViewerNode): string | null
	{
		return null;
	}

	/**
	 * @param {HTMLElement} node
	 */
	bindSourceNode(node: ViewerNode): void
	{
		this.sourceNode = node;
	}

	applyReloadOptions(options?: ReloadOptions): void
	{}

	isSeparateItem(): string | boolean
	{
		return this.isSeparate;
	}

	isPullConnected(): boolean
	{
		const pull = (Page.getRootWindow() as ViewerWindow).BX?.PULL;
		if (pull)
		{
			// pull_v2
			if (Type.isFunction(pull.isConnected))
			{
				return pull.isConnected();
			}

			const debugInfo = pull.getDebugInfoArray();

			return debugInfo.connected;
		}

		return false;
	}

	registerTransformationHandler(pullTag?: string): void
	{
		if (this.isLoaded)
		{
			return;
		}

		if ((this.controller as Controller).getCurrentItem() === this)
		{
			(this.controller as Controller).setTextOnLoading(
				Loc.getMessage('JS_UI_VIEWER_ITEM_TRANSFORMATION_IN_PROGRESS') as string,
			);
		}

		if (this.isPullConnected())
		{
			EventEmitter.subscribe('onPullEvent-main', this.onTransformationComplete);
			BX.PULL.extendWatch(pullTag);
		}
		else
		{
			this.resetLongPollingTimeout();
			this.longPollingTimeoutId = setTimeout(() => {
				void ajax.promise({
					url: Uri.addParam(String(this.src), { ts: 'bxviewer' }),
					method: 'GET',
					dataType: 'json',
					headers: [{
						name: 'BX-Viewer-check-transformation',
						value: null,
					}],
				}).then((response: ItemResponse) => {
					if (!response.data || !response.data.transformation)
					{
						this.registerTransformationHandler();
					}
					else
					{
						(this.controller as Controller).reload(this, {
							forceTransformation: true,
						});
					}
				});
			}, 5000);
		}

		if (this.transformationTimeoutId === null && this.isTransformationError === false)
		{
			this.transformationTimeoutId = setTimeout(() => {
				if (this.isLoading && this.rejectLoading)
				{
					this.rejectLoading({
						status: 'timeout',
						message: Loc.getMessage('JS_UI_VIEWER_ITEM_TRANSFORMATION_ERROR_1', {
							'#DOWNLOAD_LINK#': Text.encode(String(this.getSrc())),
						}) as string,
						item: this,
					});

					this.isLoading = false;
					this.isTransformationError = true;
				}
			}, this.transformationTimeout);
		}
	}

	handleTransformationComplete(event: BaseEvent): void
	{
		const [command] = event.getCompatData() as [string];
		if (command === 'transformationComplete' && this.isTransforming)
		{
			(this.controller as Controller).reload(this, {
				forceTransformation: true,
			});
		}
	}

	resetTransformationTimeout(): void
	{
		if (this.transformationTimeoutId)
		{
			clearTimeout(this.transformationTimeoutId);
		}

		this.transformationTimeoutId = null;
	}

	resetLongPollingTimeout(): void
	{
		if (this.longPollingTimeoutId)
		{
			clearTimeout(this.longPollingTimeoutId);
		}

		this.longPollingTimeoutId = null;
	}

	init(): void
	{}

	load(): Promise<Item>
	{
		if (this.isLoaded)
		{
			return Promise.resolve(this);
		}

		if (this.isTransformationError)
		{
			// eslint-disable-next-line prefer-promise-reject-errors -- the controller reads reason.item
			return Promise.reject({
				item: this,
			});
		}

		if (this.isLoading)
		{
			if (this.isTransforming && (this.controller as Controller).getCurrentItem() === this)
			{
				(this.controller as Controller).setTextOnLoading(
					Loc.getMessage('JS_UI_VIEWER_ITEM_TRANSFORMATION_IN_PROGRESS') as string,
				);
			}

			return this._loadPromise as Promise<Item>;
		}

		this.isLoading = true;
		// A loadData() that throws synchronously rejects the loading instead of leaving the item loading forever
		const loading = new Promise<Item>((resolve) => {
			resolve(this.loadData());
		}).then((item) => {
			this.isLoaded = true;
			this.isLoading = false;
			this.isTransforming = false;

			return item;
		}).catch((inputReason) => {
			// A legacy loadData() may reject without a reason object, but the controller shows the error by reason.item
			const reason: ItemLoadError = Type.isObject(inputReason) ? inputReason : { type: 'error' };

			this.isLoaded = false;
			this.isLoading = false;
			this.isTransforming = false;

			if (!reason.item)
			{
				reason.item = this;
			}

			throw reason;
		});

		// The transformation timeout rejects the loading before the data arrives
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-pseudo-private -- legacy public field
		this._loadPromise = new Promise((resolve, reject) => {
			this.rejectLoading = reject;
			loading.then(resolve).catch(reject);
		});

		return this._loadPromise;
	}

	/**
	 * Returns list of classes which will be added to viewer container before showing
	 * and will be deleted after hiding.
	 * @return {Array}
	 */
	listContainerModifiers(): string[]
	{
		return [];
	}

	getSrc(): string | Uri | undefined
	{
		return this.src;
	}

	hashCode(source: string | Uri): number
	{
		const string = source as { length?: number, [index: number]: string };
		let h = 0;
		const l = Number(string.length);
		let i = 0;
		if (l > 0)
		{
			while (i < l)
			{
				// Keep signed 32-bit wrapping and hash UTF-16 code units, including lone surrogates.
				h = Math.imul((h << 5) - h + (string[i++].codePointAt(0) as number), 1);
			}
		}

		return h;
	}

	generateUniqueId(): number
	{
		return this.hashCode(this.getSrc() || '') + (Math.floor(Math.random() * Math.floor(10000)));
	}

	getTitle(): string | undefined
	{
		return this.title;
	}

	getPreviewUrl(): string | null
	{
		return this.previewUrl;
	}

	getLinkUrl(): string | null
	{
		return this.linkUrl;
	}

	getCopyableText(): string | null
	{
		return null;
	}

	getDownloadUrl(): string | Uri | undefined
	{
		return this.downloadUrl === null ? this.src : this.downloadUrl;
	}

	isDownloadDisabled(): boolean
	{
		return this.downloadDisabled;
	}

	setDownloadUrl(url: string | null): void
	{
		if (Type.isStringFilled(url) || url === null)
		{
			this.downloadUrl = url;
		}
	}

	getGroupBy(): string | null | undefined
	{
		return this.viewerGroupBy;
	}

	getNakedActions(): ViewerAction[]
	{
		return this.nakedActions;
	}

	setActions(actions: ViewerAction[]): void
	{
		this.actions = actions;
	}

	getActions(): ViewerAction[]
	{
		return this.actions;
	}

	loadData(): PromiseLike<Item>
	{
		return Promise.resolve(this);
	}

	/**
	 * Runs after load() and before render() while the viewer shows its loader.
	 * Preloading of neighbouring items does not call it.
	 */
	prepareToShow(): Promise<void>
	{
		return Promise.resolve();
	}

	render(options?: ShowOptions): Node | null | void
	{}

	renderExtraActions(): HTMLElement | null | undefined | void
	{}

	getMoreMenuItems(): ViewerAction[]
	{
		return [];
	}

	getContentWidth(): PromiseLike<number> | void
	{}

	handleKeyPress(event: KeyboardEvent): boolean | void
	{}

	/**
	 * Whether a horizontal swipe started at the target is the item's own gesture rather than a move to another file.
	 */
	isSwipeTakenByTarget(target: EventTarget | null): boolean
	{
		return false;
	}

	handleClickOnItemContainer(event: MouseEvent): void
	{}

	handleResize(): void
	{}

	asFirstToShow(): void
	{}

	afterRender(): void
	{}

	beforeHide(): void
	{}

	destroy(): void
	{
		this.resetTransformationTimeout();
		this.resetLongPollingTimeout();
		EventEmitter.unsubscribe('onPullEvent-main', this.onTransformationComplete);
	}

	abort(): boolean
	{
		// Implement this method if an item loading can be aborted
		return false;
	}
}

import {
	Dom,
	Event,
	Loc,
	Reflection,
	Text,
	Type,
} from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { type Popup, type PopupOptions } from 'main.popup';
import { type SpotLightOptions, type SpotLightEvents, type SpotLightRect } from './types';
import '../css/spotlight.css';

// Internal members are TypeScript private rather than native #: consumers keep instances
// in Vue reactive data, and # members throw when a method is called through a proxy.
export class SpotLight
{
	container: HTMLElement | null;
	popup: Popup | null;
	id: string;
	options: SpotLightOptions;
	targetElement: HTMLElement | null;
	declare renderTo: HTMLElement;
	targetElementRect: SpotLightRect | null;
	private targetElementFixed: boolean;
	private targetElementVisible: boolean;
	targetVertex: string;
	content: string | HTMLElement | null;
	title: string | null;
	top: number;
	left: number;
	lightMode: boolean;
	autoSave: boolean;
	zIndex: number | null;
	color: string | null | undefined;
	observerTimeoutId: ReturnType<typeof setInterval> | null;
	observerTimeout: number;
	private closing: boolean;
	private closed: boolean;
	// Identifies the instance through a proxy, which is not equal to the instance itself.
	private readonly instanceKey: symbol = Symbol('SpotLight');

	constructor(options: SpotLightOptions)
	{
		this.container = null;
		this.popup = null;
		this.id = `spotlight-${Text.getRandom()}`;
		this.options = {};

		this.targetElement = null;
		this.targetElementRect = null;
		this.targetElementFixed = false;
		this.targetElementVisible = false;
		this.targetVertex = 'top-left';
		this.content = null;
		this.title = null;
		this.top = 0;
		this.left = 0;
		this.lightMode = false;
		this.autoSave = false;
		this.zIndex = null;
		this.color = null;

		this.observerTimeoutId = null;
		this.observerTimeout = 1000;
		this.closing = false;
		this.closed = false;

		this.setOptions(options);

		if (!this.targetElement)
		{
			throw new Error("BX.SpotLight: 'targetElement' is not a DOMNode.");
		}

		this.handlePageResize = this.handlePageResize.bind(this);
	}

	setOptions(inputOptions: SpotLightOptions): void
	{
		const options = Type.isPlainObject(inputOptions) ? inputOptions : {};

		this.options = options;

		this.setTargetElement(options.renderTo); // compatibility
		this.setTargetElement(options.targetElement);
		this.setTargetVertex(options.targetVertex);
		this.setZindex(options.zIndex);
		this.setLightMode(options.lightMode);
		this.setContent(options.content);
		this.setTitle(options.title);
		this.setColor(options.color);
		this.setOffsetLeft(options.left);
		this.setOffsetTop(options.top);
		this.setAutoSave(options.autoSave);
		this.setObserverTimeout(options.observerTimeout);
		this.setId(options.id);
	}

	bindEvents(events?: SpotLightEvents): void
	{
		this.forEachHandler(events, (eventName, handler) => {
			EventEmitter.subscribe(this, eventName, handler, { compatMode: true, useGlobalNaming: true });
		});
	}

	unbindEvents(events?: SpotLightEvents): void
	{
		this.forEachHandler(events, (eventName, handler) => {
			EventEmitter.unsubscribe(this, eventName, handler, { useGlobalNaming: true });
		});
	}

	private forEachHandler(
		events: SpotLightEvents | undefined,
		callback: (eventName: string, handler: (...args: any[]) => void) => void,
	): void
	{
		if (!Type.isPlainObject(events))
		{
			return;
		}

		for (const [eventName, handler] of Object.entries(events))
		{
			const cb = Type.isFunction(handler) ? handler : Reflection.getClass(handler);
			if (cb)
			{
				callback(this.getFullEventName(eventName), cb as (...args: any[]) => void);
			}
		}
	}

	getOptions(): SpotLightOptions
	{
		return this.options;
	}

	getId(): string
	{
		return this.id;
	}

	setId(id?: string): void
	{
		if (Type.isStringFilled(id))
		{
			this.id = id;
		}
	}

	getZindex(): number
	{
		if (!Type.isNull(this.zIndex))
		{
			return this.zIndex;
		}

		return this.getGlobalIndex(this.getTargetElement()) + 1;
	}

	getGlobalIndex(target: HTMLElement): number
	{
		let element: HTMLElement | null = target;
		let index = 0;

		do
		{
			const propertyValue = Dom.style(element, 'z-index');
			if (propertyValue !== 'auto')
			{
				index = Text.toInteger(propertyValue);
			}

			element = this.getAncestor(element);
		}
		while (
			element && element.tagName !== 'BODY'
		);

		return index;
	}

	setZindex(zIndex?: number | null): void
	{
		if (Type.isNumber(zIndex) || Type.isNull(zIndex))
		{
			this.zIndex = zIndex;
		}
	}

	// Crosses shadow roots and stops at other non-element parents, which getComputedStyle rejects.
	private getAncestor(element: HTMLElement): HTMLElement | null
	{
		if (element.parentElement)
		{
			return element.parentElement;
		}

		const root = element.parentNode;

		return root instanceof ShadowRoot ? root.host as HTMLElement : null;
	}

	isFixedPosition(element: HTMLElement): boolean
	{
		let currentElement: HTMLElement | null = element;
		while (currentElement && currentElement.tagName !== 'BODY')
		{
			const position = window.getComputedStyle(currentElement).getPropertyValue('position');
			if (position === 'fixed')
			{
				return true;
			}

			currentElement = this.getAncestor(currentElement);
		}

		return false;
	}

	getContent(): string | HTMLElement | null
	{
		return this.content;
	}

	setContent(content?: string | HTMLElement | null): void
	{
		if (Type.isStringFilled(content) || Type.isDomNode(content) || Type.isNull(content))
		{
			this.content = content;
		}
	}

	getTitle(): string | null
	{
		return this.title;
	}

	setTitle(title?: string | null): void
	{
		if (Type.isStringFilled(title) || Type.isNull(title))
		{
			this.title = title;
		}
	}

	getTargetElement(): HTMLElement
	{
		return this.targetElement!;
	}

	setTargetElement(target?: HTMLElement | string | null): void
	{
		let targetElement = target;
		if (Type.isStringFilled(targetElement))
		{
			targetElement = this.findBySelector(targetElement) || document.getElementById(targetElement);
		}

		if (Type.isDomNode(targetElement))
		{
			this.targetElement = targetElement;
			this.renderTo = targetElement; // compatibility
		}
	}

	private findBySelector(selector: string): HTMLElement | null
	{
		try
		{
			return document.querySelector<HTMLElement>(selector);
		}
		catch
		{
			// Not a valid selector, e.g. an id starting with a digit: fall back to getElementById.
			return null;
		}
	}

	getOffsetLeft(): number
	{
		return this.left;
	}

	setOffsetLeft(offset?: number): void
	{
		if (Type.isNumber(offset))
		{
			this.left = offset;
		}
	}

	getOffsetTop(): number
	{
		return this.top;
	}

	setOffsetTop(offset?: number): void
	{
		if (Type.isNumber(offset))
		{
			this.top = offset;
		}
	}

	getLightMode(): boolean
	{
		return this.lightMode;
	}

	setLightMode(mode?: boolean): void
	{
		if (Type.isBoolean(mode))
		{
			this.lightMode = mode;
		}
	}

	getColor(): string | null | undefined
	{
		return this.color;
	}

	setColor(color?: string | null): void
	{
		this.color = color;

		// null resets the color; Dom.style() ignores a missing container.
		Dom.style(this.container, 'color', this.getColor() ?? null);
	}

	getAutoSave(): boolean
	{
		return this.autoSave;
	}

	setAutoSave(mode?: boolean): void
	{
		if (Type.isBoolean(mode))
		{
			this.autoSave = mode;
		}
	}

	getObserverTimeout(): number
	{
		return this.observerTimeout;
	}

	setObserverTimeout(timeout?: number): void
	{
		if (Type.isNumber(timeout) && timeout >= 0)
		{
			this.observerTimeout = timeout;
		}
	}

	getTargetVertex(): string
	{
		return this.targetVertex;
	}

	setTargetVertex(vertex?: string): void
	{
		if (Type.isStringFilled(vertex))
		{
			this.targetVertex = vertex;
		}
	}

	getPopup(): Popup
	{
		if (this.popup)
		{
			return this.popup;
		}

		const messageBox = MessageBox.create({
			message: this.getContent(),
			title: this.getTitle(),
			modal: true,
			okCaption: Loc.getMessage('MAIN_SPOTLIGHT_UNDERSTAND'),
			onOk: () => {
				// The marker closes even when a subscriber throws.
				try
				{
					this.fireEvent('onPopupAccept');
					this.emitCompat('spotLightOk', [this.getTargetElement(), this]); // compatibility
				}
				finally
				{
					this.close();
				}
			},
			buttons: MessageBoxButtons.OK,
			popupOptions: {
				// Without a marker the hint points at the target; show() rebinds it to the marker.
				bindElement: this.container ?? this.getTargetElement(),
				offsetTop: 10,
				angle: {
					position: 'top',
				} as PopupOptions['angle'],
				animation: { showClassName: 'main-spot-light-popup-animation', closeAnimationType: 'animation' },
				closeByEsc: true,
				// The marker is fixed exactly when the target is, so this also covers a popup created before show().
				fixed: this.isFixedPosition(this.getTargetElement()),
				events: {
					onPopupShow: () => {
						this.fireEvent('onPopupShow');
					},
					onPopupClose: () => {
						try
						{
							this.fireEvent('onPopupClose');
						}
						finally
						{
							this.close();
						}
					},
				},
			},
		});

		const popup = messageBox.getPopupWindow();
		if (this.closed)
		{
			// A closed hint must not reopen, e.g. from a delayed getPopup().show() of an older consumer.
			popup.destroy();

			return popup;
		}

		this.popup = popup;

		return this.popup;
	}

	getTargetContainer(): HTMLElement
	{
		if (this.container)
		{
			return this.container;
		}

		this.container = Dom.create('div', {
			dataset: { testid: 'main-spotlight' },
			attrs: {
				className: this.getLightMode() ? 'main-spot-light main-spot-light-white' : 'main-spot-light',
			},
			events: {
				mouseenter: this.handleTargetMouseEnter.bind(this),
				mouseleave: this.handleTargetMouseLeave.bind(this),
			},
		});

		if ('ontouchstart' in window)
		{
			Event.bind(this.container, 'touchstart', this.handleTargetMouseEnter.bind(this));
		}

		return this.container;
	}

	adjustPosition(): void
	{
		const container = this.container;
		if (!container)
		{
			// The marker may be closed by an event handler, e.g. onShow.
			return;
		}

		const targetElement = this.getTargetElement();
		const isFixed = this.isFixedPosition(targetElement);
		this.targetElementFixed = isFixed;
		const rect = this.getTargetElementRect(isFixed);
		this.targetElementRect = rect;
		this.targetElementVisible = this.isTargetElementVisible();

		if (!this.targetElementVisible)
		{
			container.hidden = true;

			return;
		}

		let left = 0;
		let top = 0;

		const vertex = this.getTargetVertex();
		switch (vertex)
		{
			case 'top-center':
				left = rect.left + rect.width / 2;
				top = rect.top;
				break;
			case 'top-right':
				left = rect.right;
				top = rect.top;
				break;
			case 'middle-left':
				left = rect.left;
				top = rect.top + rect.height / 2;
				break;
			case 'middle-center':
				left = rect.left + rect.width / 2;
				top = rect.top + rect.height / 2;
				break;
			case 'middle-right':
				left = rect.right;
				top = rect.top + rect.height / 2;
				break;
			case 'bottom-left':
				left = rect.left;
				top = rect.bottom;
				break;
			case 'bottom-center':
				left = rect.left + rect.width / 2;
				top = rect.bottom;
				break;
			case 'bottom-right':
				left = rect.right;
				top = rect.bottom;
				break;
			case 'top-left':
			default:
				left = rect.left;
				top = rect.top;
				break;
		}

		container.hidden = false;
		Dom.style(container, 'left', `${left + this.getOffsetLeft()}px`);
		Dom.style(container, 'top', `${top + this.getOffsetTop()}px`);
		Dom.style(container, 'zIndex', this.getZindex());
		Dom.style(container, 'color', this.getColor() ?? null);
		// null falls back to the absolute position from the CSS class.
		Dom.style(container, 'position', isFixed ? 'fixed' : null);

		if (this.popup && this.popup.isFixed() !== isFixed)
		{
			this.popup.setFixed(isFixed);
		}

		// An open hint follows the marker, including after show() rebinds a hint opened before it.
		if (this.popup?.isShown())
		{
			this.popup.adjustPosition();
		}
	}

	handlePageResize(): void
	{
		this.adjustPosition();
	}

	handleTargetMouseEnter(): void
	{
		this.fireEvent('onTargetEnter');

		// An onTargetEnter handler may close the marker: do not open the hint after that.
		if (this.getContent() && this.container)
		{
			this.getPopup().show();
		}

		if (this.getAutoSave())
		{
			this.save();
		}
	}

	handleTargetMouseLeave(): void
	{
		this.fireEvent('onTargetLeave');
	}

	private getTargetElementRect(isFixed: boolean): SpotLightRect
	{
		const targetElement = this.getTargetElement();

		return isFixed ? targetElement.getBoundingClientRect() : Dom.getPosition(targetElement);
	}

	private isTargetElementVisible(): boolean
	{
		const targetElement = this.getTargetElement();

		return (
			(
				targetElement.offsetWidth > 0
				|| targetElement.offsetHeight > 0
				|| targetElement.getClientRects().length > 0
			)
			&& Dom.style(targetElement, 'visibility') !== 'hidden'
		);
	}

	handleTargetElementResize(): void
	{
		const previousRect = this.targetElementRect;
		if (!previousRect)
		{
			// No rect yet: the first adjustPosition() has not completed.
			this.adjustPosition();

			return;
		}

		// Reuses the last positioning mode: walking the ancestors on every tick is costly.
		const currentRect = this.getTargetElementRect(this.targetElementFixed);
		if (
			// Compared with the last applied state, so a consumer may change container.hidden itself.
			this.isTargetElementVisible() !== this.targetElementVisible
			|| currentRect.left !== previousRect.left
			|| currentRect.right !== previousRect.right
			|| currentRect.top !== previousRect.top
			|| currentRect.bottom !== previousRect.bottom
		)
		{
			this.adjustPosition();
		}
	}

	show(): void
	{
		// close() removes the marker right after onClose, so a show() from its subscriber would not last.
		if (this.closing)
		{
			return;
		}

		this.closed = false;
		if (!this.getTargetContainer().parentNode)
		{
			Event.bind(window, 'resize', this.handlePageResize);
			Event.bind(window, 'load', this.handlePageResize);
			EventEmitter.unsubscribe(EventEmitter.GLOBAL_TARGET, 'onFrameDataProcessed', this.handlePageResize);
			EventEmitter.subscribe(
				EventEmitter.GLOBAL_TARGET,
				'onFrameDataProcessed',
				this.handlePageResize,
				{ compatMode: true },
			);

			// After a detach without close() the handlers are still subscribed,
			// and EventEmitter reports a duplicate subscription as an error.
			this.unbindEvents(this.getOptions().events);
			this.bindEvents(this.getOptions().events);

			Dom.append(this.getTargetContainer(), document.body);
			this.popup?.setBindElement(this.getTargetContainer());

			this.stopObserver();
			if (this.getObserverTimeout())
			{
				this.observerTimeoutId = setInterval(
					this.handleTargetElementResize.bind(this),
					this.getObserverTimeout(),
				);
			}
		}

		try
		{
			this.fireEvent('onShow');
		}
		finally
		{
			// The marker is already in the page and needs a position even when a subscriber throws.
			this.adjustPosition();
		}
	}

	close(): void
	{
		// Guards against re-entry from an onClose subscriber that calls close() again.
		if (this.closing || (!this.container && !this.popup))
		{
			return;
		}

		this.closing = true;
		this.closed = true;
		try
		{
			this.fireEvent('onClose');
		}
		finally
		{
			// Cleans up even when an onClose subscriber throws.
			try
			{
				this.removeMarker();
			}
			finally
			{
				this.closing = false;
			}
		}
	}

	private removeMarker(): void
	{
		this.stopObserver();

		Event.unbind(window, 'resize', this.handlePageResize);
		Event.unbind(window, 'load', this.handlePageResize);
		EventEmitter.unsubscribe(EventEmitter.GLOBAL_TARGET, 'onFrameDataProcessed', this.handlePageResize);

		this.unbindEvents(this.getOptions().events);

		Dom.remove(this.container);
		this.container = null;
		this.targetElementRect = null;

		// Destroyed last: its subscribers may throw, and the marker is already gone by then.
		const popup = this.popup;
		this.popup = null;
		popup?.destroy();
	}

	destroy(): void
	{
		try
		{
			this.close();
		}
		finally
		{
			// Looks the instance up by its key: the id may have changed since registration,
			// and another instance may be registered under it.
			for (const [id, spotlight] of Object.entries(SpotLight.Manager.spotlights))
			{
				if (spotlight.instanceKey === this.instanceKey)
				{
					SpotLight.Manager.remove(id);
				}
			}
		}
	}

	private stopObserver(): void
	{
		if (this.observerTimeoutId)
		{
			clearInterval(this.observerTimeoutId);
			this.observerTimeoutId = null;
		}
	}

	save(): void
	{
		const optionName = `view_date_${this.getId()}`;
		BX.userOptions.save('spotlight', optionName, null, Math.floor(Date.now() / 1000));
		BX.userOptions.send(null);
	}

	fireEvent(eventName: string): void
	{
		if (Type.isStringFilled(eventName))
		{
			this.emitCompat(this.getFullEventName(eventName), [this]);
		}
	}

	// Handlers subscribed with BX.addCustomEvent() receive the parameters as arguments.
	private emitCompat(eventName: string, params: unknown[]): void
	{
		const event = new BaseEvent({ data: params, compatData: params });
		EventEmitter.emit(this, eventName, event, { useGlobalNaming: true });
	}

	getFullEventName(shortName: string): string
	{
		return `BX.SpotLight:${shortName}`;
	}

	static Manager = {
		// No prototype: ids such as __proto__ or toString are ordinary keys.
		spotlights: Object.create(null) as Record<string, SpotLight>,

		create(inputOptions: SpotLightOptions): SpotLight
		{
			const options = Type.isPlainObject(inputOptions) ? inputOptions : {};

			const id = options.id;
			if (!Type.isStringFilled(id))
			{
				throw new Error("'id' parameter is required.");
			}

			if (this.get(id))
			{
				throw new Error("The spotlight instance with the same 'id' already exists.");
			}

			const spotlight = new SpotLight(options);
			this.spotlights[id] = spotlight;

			return spotlight;
		},

		get(id: string): SpotLight | null
		{
			return this.spotlights[id] ?? null;
		},

		remove(id: string): void
		{
			delete this.spotlights[id];
		},
	};
}

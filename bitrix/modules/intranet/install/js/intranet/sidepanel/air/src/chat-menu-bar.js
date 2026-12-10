import { Dom, Reflection, Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { type Slider, SidePanel } from 'main.sidepanel';

export class ChatMenuBar
{
	#slider: Slider = null;
	#container: HTMLElement = null;
	#loaded: boolean = false;
	#opened: boolean = false;
	#openComplete: boolean = false;
	#placement: Object | null = null;
	#chatMenu: Object | null = null;
	#handlers: Map<string, Function> = new Map();
	#onFrameDataProcessed: Function | null = null;
	static #owner: ChatMenuBar | null = null;

	#onZIndexChangeHandler: Function | null = null;
	#onOpeningSliderHandler: Function | null = null;
	#onClosingSliderHandler: Function | null = null;
	#onImLayoutChange: Function | null = null;

	constructor(slider: Slider)
	{
		this.#slider = slider;

		this.#container = document.getElementById('im-chat-menu');
		const handlers = {
			'SidePanel.Slider:onOpenStart': this.#handleSliderOpenStartOnce,
			'SidePanel.Slider:onOpening': this.#handleSliderOpening,
			'SidePanel.Slider:onOpenComplete': () => {
				this.#openComplete = true;
			},
			'SidePanel.Slider:onClosing': this.#handleSliderClosing,
			'SidePanel.Slider:onCloseComplete': this.#handleSliderCloseComplete,
			'SidePanel.Slider:onDestroy': this.#handleSliderDestroy,
			'SidePanel.Slider:onLayout': this.#handleSliderLayout,
		};
		for (const [name, handler] of Object.entries(handlers))
		{
			const bound = handler.bind(this);
			this.#handlers.set(name, bound);
			EventEmitter.subscribe(this.#slider, name, bound);
		}

		this.#onFrameDataProcessed = () => {
			if (this.#opened && ChatMenuBar.#owner === this)
			{
				this.#prepareMenu();
				if (this.#loaded)
				{
					this.#showMenu();
				}
			}
		};
		EventEmitter.subscribe('onFrameDataProcessed', this.#onFrameDataProcessed);

		this.#onOpeningSliderHandler = (event: BaseEvent) => {
			const [sliderEvent] = event.getData();
			if (this.#opened && sliderEvent?.getSlider?.() !== this.#slider)
			{
				Dom.style(this.getContainer(), 'background', this.#slider.getOverlayBgColor());
				Dom.style(this.getContainer(), 'box-shadow', `-10px 0px 10px 3px ${this.#slider.getOverlayBgColor()}`);
				Dom.attr(this.getContainer(), 'inert', 'true');
			}
		};

		this.#onClosingSliderHandler = () => {
			if (this.#opened && this.#slider === SidePanel.Instance.getPreviousSlider())
			{
				Dom.style(this.getContainer(), 'background', null);
				Dom.style(this.getContainer(), 'box-shadow', null);
				Dom.attr(this.getContainer(), 'inert', null);
			}
		};

		this.#onImLayoutChange = (event: BaseEvent) => {
			const data = event.getData();
			if (!Type.isPlainObject(data) || ![data.from, data.to].every((layout) => {
				return Type.isPlainObject(layout) && Type.isStringFilled(layout.name)
					&& (Type.isNil(layout.entityId) || Type.isString(layout.entityId) || Type.isNumber(layout.entityId));
			}))
			{
				return;
			}

			if (this.#opened && this.#openComplete && !this.#loaded)
			{
				this.#loaded = true;
				Dom.addClass(this.getContainer(), '--loaded');
				this.#showMenu();
			}
		};

		EventEmitter.subscribe('SidePanel.Slider:onOpening', this.#onOpeningSliderHandler);
		EventEmitter.subscribe('SidePanel.Slider:onClosing', this.#onClosingSliderHandler);
		EventEmitter.subscribe('IM.Layout:onLayoutChange', this.#onImLayoutChange);
	}

	getContainer(): HTMLElement
	{
		return this.#container;
	}

	setZIndex(zIndex: number): void
	{
		Dom.style(this.getContainer(), 'z-index', zIndex);
	}

	reset(): void
	{
		this.getMenu()?.reset();
	}

	getMenu(): typeof(BX.Main.interfaceButtons) | null
	{
		const menuId = Dom.attr(this.getContainer(), 'data-menu-id') || 'chat-menu';
		const manager = Reflection.getClass('BX.Main.interfaceButtonsManager');
		const menu = Type.isFunction(manager?.getById) ? manager.getById(menuId) : null;

		return menu?.itemsContainer?.isConnected ? menu : null;
	}

	#prepareMenu(): boolean
	{
		const container = document.getElementById('im-chat-menu');
		if (!container)
		{
			this.#returnMenu();

			return false;
		}
		const previousContainer = this.#container;
		this.#container = container;
		const menu = this.getMenu();
		const widget = menu?.itemsContainer?.closest('.main-buttons');
		const Template = Reflection.getClass('BX.Intranet.Bitrix24.Template');
		const chatMenu = Template?.getChatMenu?.();
		if (!widget || !Type.isFunction(chatMenu?.prepareForSlider) || !Type.isFunction(chatMenu?.finishSlider))
		{
			this.#returnMenu();
			Dom.style(container, 'display', 'none');

			return false;
		}

		if (this.#placement?.menu !== menu)
		{
			this.#returnMenu();
			this.#placement = {
				menu,
				widget,
				parent: widget.parentNode,
				next: widget.nextSibling,
				pageOwned: !container.contains(widget),
				menuId: Dom.attr(container, 'data-menu-id') || 'chat-menu',
			};
		}
		Dom.append(container, document.body);
		Dom.append(widget, container);
		if (previousContainer && previousContainer !== container)
		{
			Dom.remove(previousContainer);
		}
		this.#chatMenu = chatMenu;
		chatMenu.prepareForSlider(this.#placement.menuId, Dom.attr(container, 'data-menu-mode') === 'collaboration');
		menu.reset?.();

		return true;
	}

	#returnMenu(): void
	{
		this.#chatMenu?.finishSlider();
		this.#chatMenu = null;
		const placement = this.#placement;
		this.#placement = null;
		if (!placement)
		{
			return;
		}
		const manager = Reflection.getClass('BX.Main.interfaceButtonsManager');
		if (manager?.getById?.(placement.menuId) !== placement.menu)
		{
			Dom.remove(placement.widget);

			return;
		}

		if (!placement.pageOwned)
		{
			return;
		}

		if (!placement.parent.isConnected)
		{
			Dom.remove(placement.widget);

			return;
		}

		if (placement.next?.parentNode === placement.parent)
		{
			Dom.insertBefore(placement.widget, placement.next);
		}
		else
		{
			Dom.append(placement.widget, placement.parent);
		}
		placement.menu.reset?.();
	}

	#handleSliderOpenStartOnce(): void
	{
		const zIndexComponent = this.#slider.getZIndexComponent();
		if (zIndexComponent && this.#onZIndexChangeHandler === null)
		{
			this.#onZIndexChangeHandler = this.#handleZIndexChange.bind(this);
			EventEmitter.subscribe(zIndexComponent, 'onZIndexChange', this.#onZIndexChangeHandler);
		}
	}

	#handleSliderOpening(): void
	{
		if (ChatMenuBar.#owner && ChatMenuBar.#owner !== this)
		{
			return;
		}
		ChatMenuBar.#owner = this;
		this.#opened = true;
		this.#openComplete = false;
		this.#loaded = false;
		if (!this.#prepareMenu())
		{
			return;
		}
		Dom.style(this.getContainer(), 'background', null);
		Dom.style(this.getContainer(), 'box-shadow', null);
		Dom.attr(this.getContainer(), 'inert', null);

		const LayoutManager = Reflection.getClass('BX.Messenger.v2.Lib.LayoutManager');
		if (!Type.isFunction(LayoutManager?.getInstance))
		{
			this.#showMenu();
		}
	}

	#showMenu(): void
	{
		if (ChatMenuBar.#owner !== this || !this.#opened)
		{
			return;
		}

		if ((!this.#placement || this.getMenu() !== this.#placement.menu) && !this.#prepareMenu())
		{
			return;
		}

		const zIndexComponent = this.#slider.getZIndexComponent();
		if (zIndexComponent)
		{
			this.setZIndex(zIndexComponent.getZIndex() + 1);
		}

		Dom.style(this.getContainer(), 'display', 'block');

		requestAnimationFrame(() => {
			if (this.#opened && ChatMenuBar.#owner === this)
			{
				Dom.addClass(this.getContainer(), '--open');
			}
		});
	}

	#handleSliderClosing(): void
	{
		if (ChatMenuBar.#owner === this)
		{
			this.#opened = false;
			this.reset();
			Dom.removeClass(this.getContainer(), '--open');
		}
	}

	#handleSliderCloseComplete(): void
	{
		if (ChatMenuBar.#owner !== this)
		{
			return;
		}
		this.#returnMenu();
		ChatMenuBar.#owner = null;
		this.#opened = false;
		Dom.style(this.getContainer(), 'display', 'none');
		Dom.style(this.getContainer(), 'background', null);
		Dom.style(this.getContainer(), 'box-shadow', null);
		Dom.attr(this.getContainer(), 'inert', null);
	}

	#handleSliderDestroy(): void
	{
		this.#handleSliderCloseComplete();
		this.#opened = false;
		this.#returnMenu();
		for (const [name, handler] of this.#handlers)
		{
			EventEmitter.unsubscribe(this.#slider, name, handler);
		}
		this.#handlers.clear();
		EventEmitter.unsubscribe('onFrameDataProcessed', this.#onFrameDataProcessed);

		EventEmitter.unsubscribe('SidePanel.Slider:onOpening', this.#onOpeningSliderHandler);
		EventEmitter.unsubscribe('SidePanel.Slider:onClosing', this.#onClosingSliderHandler);
		EventEmitter.unsubscribe('IM.Layout:onLayoutChange', this.#onImLayoutChange);

		const zIndexComponent = this.#slider.getZIndexComponent();
		if (zIndexComponent)
		{
			EventEmitter.unsubscribe(zIndexComponent, 'onZIndexChange', this.#onZIndexChangeHandler);
		}

		this.#onZIndexChangeHandler = null;
	}

	#handleZIndexChange(): void
	{
		const zIndexComponent = this.#slider.getZIndexComponent();
		if (zIndexComponent)
		{
			this.setZIndex(zIndexComponent.getZIndex() + 1);
		}
	}

	#handleSliderLayout(): void
	{
		if (!this.#opened || ChatMenuBar.#owner !== this)
		{
			return;
		}
		Dom.style(this.getContainer(), 'width', `${this.#slider.getOverlay().offsetWidth}px`);
	}
}

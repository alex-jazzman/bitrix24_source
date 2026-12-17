import { Dom, Tag, Type, BaseError, Event, Page, Runtime } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import 'sidepanel';
import {
	CloseButton,
	CancelButton,
	BaseButton,
	type AirButtonStyle,
	type ButtonColor,
	type ButtonIcon,
	type ButtonSize,
	type ButtonState,
} from 'ui.buttons';
import 'ui.fonts.opensans';
import { Menu, type MenuOptions, type Item as MenuItem } from 'ui.sidepanel.menu';

import { applyAirDesign, getAirPresets, type ButtonPresets } from './air-presets';

import './css/style.css';

const UI = BX.UI;
const SidePanel = BX.SidePanel;

export type LayoutDesignOptions = {
	margin?: boolean | string | null;
	section?: boolean | null;
	alignButtonsLeft?: boolean | null;
	// The footer buttons use the air design unless this is false.
	airButtons?: boolean | null;
	// true renders the header even without a title (for a toolbar of its own), false hides it.
	header?: boolean | null;
};

export type LayoutMenuOptions = MenuOptions & {
	contentAttribute?: string | null;
};

export type LayoutContent = string | Element;

// Native promises, BX.Promise or any other object with then(): render() waits for it.
type Thenable<T> = {
	then(onFulfilled: (value: T) => unknown, onRejected?: (reason: unknown) => unknown): unknown;
};

type ButtonItem = BaseButton | HTMLElement;

// BX.UI as is: ui.buttons and whatever other UI extensions the page has loaded.
type UiContext = Record<string, unknown> & ButtonPresets & {
	AirButtonStyle: typeof AirButtonStyle;
	ButtonColor: typeof ButtonColor;
	ButtonIcon: typeof ButtonIcon;
	ButtonSize: typeof ButtonSize;
	ButtonState: typeof ButtonState;
};

export type LayoutButtonsContext = UiContext & {
	cancelButton: CancelButton;
	closeButton: CloseButton;
};

export type LayoutOptions = {
	extensions?: Array<string> | null;
	title?: string | null;
	hint?: string | null;
	// Kept wide: callers build lists of loosely typed buttons, render() checks every item at runtime.
	toolbar?: ((ui: UiContext) => Array<ButtonItem | object>) | null;
	content?: (() => LayoutContent | Thenable<LayoutContent>) | null;
	buttons?: ((defaults: LayoutButtonsContext) => Array<ButtonItem | object>) | null;
	design?: LayoutDesignOptions | null;
	menu?: LayoutMenuOptions | null;
	// Options to render instead when content() throws or its promise is rejected; nothing keeps the error.
	fallback?: ((error: unknown) => LayoutOptions | null | undefined) | null;
};

type PreparedLayoutOptions = LayoutOptions & {
	extensions: Array<string>;
	design: LayoutDesignOptions;
};

type RootWindow = Window & {
	BX: { Runtime: typeof Runtime };
};

// The top window of the portal: top may belong to another site that frames the portal.
function getRootRuntime(): typeof Runtime
{
	return (Page.getRootWindow() as RootWindow).BX.Runtime;
}

function prepareOptions(sourceOptions: LayoutOptions = {}): PreparedLayoutOptions
{
	const options: PreparedLayoutOptions = {
		...sourceOptions,
		extensions: [...(sourceOptions.extensions || []), 'ui.sidepanel.layout', 'ui.buttons'],
		design: {
			margin: true,
			section: true,
			...sourceOptions.design,
		},
	};

	if (options.toolbar)
	{
		options.extensions.push('ui.buttons.icons');
	}

	if (options.design.section)
	{
		options.extensions.push('ui.sidepanel-content');
	}

	if (options.menu)
	{
		options.extensions.push('ui.sidepanel.menu');
	}

	if (options.hint)
	{
		options.extensions.push('ui.hint');
	}

	return options;
}

export class Layout
{
	static createContent(options: LayoutOptions = {}): Promise<HTMLElement>
	{
		const preparedOptions = prepareOptions(options);

		return getRootRuntime()
			.loadExtension(preparedOptions.extensions)
			.then(() => (new Layout(preparedOptions)).render())
		;
	}

	static createLayout(options: LayoutOptions = {}): Promise<Layout>
	{
		const preparedOptions = prepareOptions(options);

		return getRootRuntime()
			.loadExtension(preparedOptions.extensions)
			.then(() => new Layout(preparedOptions))
		;
	}

	#container: HTMLElement | undefined;
	#containerFooter: HTMLElement | undefined;
	#footerAnchor: HTMLElement | null = null;
	#footerVisible: boolean = true;
	#rendered: boolean = false;
	#resizeHandler: (() => void) | null = null;
	#resizeSlider: object | null = null;
	#footerHidden: boolean = false;
	#options!: PreparedLayoutOptions;
	#menu: Menu | undefined;

	constructor(options: LayoutOptions = {})
	{
		this.#setOptions(prepareOptions(options));
	}

	#setOptions(options: PreparedLayoutOptions): void
	{
		this.#options = options;
		this.#menu = undefined;
		const menuOptions = options.menu;
		if (menuOptions)
		{
			const menu = new Menu(menuOptions);
			this.#menu = menu;
			if (Type.isUndefined(menuOptions.contentAttribute))
			{
				menuOptions.contentAttribute = 'data-menu-item-id';
			}

			if (menuOptions.contentAttribute)
			{
				menu.subscribe('click', (event: BaseEvent) => {
					this.#onMenuItemClick((event.getData() || {}).item);
				});
			}
		}
	}

	getContainer(): HTMLElement
	{
		const container = this.#container ?? Tag.render<HTMLElement>`<div class="ui-sidepanel-layout"></div>`;
		this.#container = container;

		return container;
	}

	getMenu(): Menu | undefined
	{
		return this.#menu;
	}

	getFooterContainer(): HTMLElement
	{
		const containerFooter = (
			this.#containerFooter ?? Tag.render<HTMLElement>`<div class="ui-sidepanel-layout-footer"></div>`
		);
		this.#containerFooter = containerFooter;

		return containerFooter;
	}

	isFooterVisible(): boolean
	{
		return this.#footerVisible;
	}

	setFooterVisible(visible: boolean): void
	{
		this.#footerVisible = visible;
		// An explicit call also shows a footer the caller hid by hand.
		this.#applyFooterVisibility(true);
	}

	setButtons(buttons: LayoutOptions['buttons']): void
	{
		const previousButtons = this.#options.buttons;
		this.#options.buttons = buttons;
		if (!this.#rendered)
		{
			return;
		}

		// The new list is built and checked first: a failing buttons() leaves the footer as it was.
		let buttonList: Array<ButtonItem | object> | null = null;
		try
		{
			buttonList = this.#createButtonList();
		}
		catch (error)
		{
			this.#options.buttons = previousButtons;

			throw error;
		}

		if (this.#footerAnchor)
		{
			Dom.remove(this.#footerAnchor);
		}
		Dom.remove(this.getFooterContainer());
		this.#renderFooter(this.getContainer(), buttonList);
		// What afterRender() does for the footer of a render.
		this.#adjustFooter();
		if (BX.UI.Hint)
		{
			BX.UI.Hint.init(this.getFooterContainer());
		}
	}

	render(content: LayoutContent = '', promised: boolean = false): HTMLElement | PromiseLike<HTMLElement>
	{
		let currentContent = content;
		if (this.#options.content && !promised)
		{
			const hasFallback = Type.isFunction(this.#options.fallback);
			let result: LayoutContent | Thenable<LayoutContent> = '';
			try
			{
				result = this.#options.content();
			}
			catch (error)
			{
				if (!hasFallback)
				{
					throw error;
				}

				return this.#renderFallback(error);
			}

			if (Type.isFunction((result as Partial<Thenable<LayoutContent>> | null)?.then))
			{
				const promise = result as PromiseLike<LayoutContent>;
				const onFulfilled = (value: LayoutContent) => this.render(value, true);
				if (!hasFallback)
				{
					// Promise and BX.Promise chain as in the JS version,
					// then() of another thenable may return nothing.
					return this.#isKnownPromise(promise)
						? promise.then(onFulfilled)
						: Promise.resolve(promise).then(onFulfilled)
					;
				}

				// A native chain: BX.Promise would pass the pending fallback render on as the resolved value.
				return Promise.resolve(promise).then(onFulfilled, (error: unknown) => this.#renderFallback(error));
			}

			currentContent = result as LayoutContent;
		}

		// Built and checked before the container is cleaned: a failing render keeps what is shown.
		const toolbarList = this.#createToolbarList();
		const buttonList = this.#createButtonList();

		const container = this.getContainer();
		container.innerHTML = '';

		this.#renderHeader(container, toolbarList);
		this.#renderContent(container, currentContent);
		this.#renderFooter(container, buttonList);
		this.#rendered = true;

		setTimeout(() => {
			this.afterRender();
		});

		return container;
	}

	#isKnownPromise(promise: PromiseLike<LayoutContent>): boolean
	{
		return promise instanceof Promise || String(promise) === '[object BX.Promise]';
	}

	#renderFallback(error: unknown): Promise<HTMLElement>
	{
		let fallbackOptions: LayoutOptions | null | undefined = null;
		try
		{
			// A method call, like content() and buttons().
			fallbackOptions = this.#options.fallback?.(error);
		}
		catch (fallbackError)
		{
			return Promise.reject(fallbackError);
		}

		if (!Type.isPlainObject(fallbackOptions))
		{
			return Promise.reject(error);
		}

		const options = prepareOptions(fallbackOptions);

		return getRootRuntime()
			.loadExtension(options.extensions)
			.then(() => {
				this.#setOptions(options);
				// The fallback is a screen of its own: its footer shows whatever the failed one asked for.
				this.#footerVisible = true;

				return this.render();
			})
		;
	}

	#createToolbarList(): Array<ButtonItem | object> | null
	{
		if (!Type.isFunction(this.#options.toolbar))
		{
			return null;
		}

		const toolbarList = this.#options.toolbar({ ...UI } as UiContext);
		if (!Type.isArray(toolbarList))
		{
			return null;
		}

		this.#assertButtons(toolbarList);

		return toolbarList;
	}

	#renderHeader(container: HTMLElement, toolbarList: Array<ButtonItem | object> | null): void
	{
		const headerOption = this.#options.design.header;
		if (headerOption === false || (headerOption !== true && !this.#options.title))
		{
			return;
		}

		const header = Tag.render`<div class="ui-sidepanel-layout-header"></div>`;
		if (this.#options.title)
		{
			Dom.append(this.#renderTitle(this.#options.title), header);
		}
		else if (this.#options.hint)
		{
			Dom.append(this.#renderHint(this.#options.hint), header);
		}

		if (toolbarList)
		{
			const toolbar = Tag.render`<div class="ui-sidepanel-layout-toolbar"></div>`;
			this.#appendButtons(toolbarList, toolbar);
			Dom.append(toolbar, header);
		}

		Dom.append(header, container);
	}

	#renderTitle(text: string): HTMLElement
	{
		const title = Tag.safe`${text}`;
		const hint = this.#options.hint ? this.#renderHint(this.#options.hint) : '';

		return Tag.render<HTMLElement>`
			<div class="ui-sidepanel-layout-title">
				<span>${title}</span>
				${hint}
			</div>
		`;
	}

	#renderHint(text: string): HTMLElement
	{
		return Tag.render<HTMLElement>`
			<span class="ui-hint" data-hint="${text}">
				<span class="ui-hint-icon"/>
			</span>
		`;
	}

	#renderContent(container: HTMLElement, content: LayoutContent): void
	{
		const design = this.#options.design;
		const classes = ['ui-sidepanel-layout-content'];
		const styles = [];
		if (design.margin)
		{
			if (design.margin === true)
			{
				classes.push('ui-sidepanel-layout-content-margin');
			}
			else
			{
				styles.push(`margin: ${design.margin}`);
			}
		}
		let contentElement = Tag.render`<div class="${classes.join(' ')}" style="${styles.join('; ')}"></div>`;
		Dom.append(contentElement, container);

		if (this.#menu)
		{
			this.#menu.renderTo(contentElement);
		}
		Dom.append(Tag.render`<div class="ui-sidepanel-layout-content-inner"></div>`, contentElement);
		contentElement = contentElement.lastElementChild as HTMLElement;

		if (design.section)
		{
			Dom.append(
				Tag.render`<div class="ui-slider-section ui-sidepanel-layout-content-fill-height"></div>`,
				contentElement,
			);
			contentElement = contentElement.firstElementChild as HTMLElement;
		}

		if (Type.isString(content))
		{
			contentElement.innerHTML = content;
		}
		else if (content instanceof Element)
		{
			Dom.append(content as HTMLElement, contentElement);
		}

		if (this.#menu)
		{
			this.#onMenuItemClick(this.#menu.getActiveItem(), contentElement);
		}
	}

	#renderFooter(container: HTMLElement, buttonList: Array<ButtonItem | object> | null): void
	{
		const footer = this.getFooterContainer();
		Dom.clean(footer);

		if (!buttonList || buttonList.length === 0)
		{
			return;
		}

		// Reused like the footer itself, so a display a caller set on either of them survives a render.
		const anchor = (
			this.#footerAnchor ?? Tag.render<HTMLElement>`<div class="ui-sidepanel-layout-footer-anchor"></div>`
		);
		this.#footerAnchor = anchor;
		Dom.append(anchor, container);

		const classes = ['ui-sidepanel-layout-buttons'];
		if (this.#options.design.alignButtonsLeft)
		{
			classes.push('ui-sidepanel-layout-buttons-align-left');
		}

		if (this.#options.design.airButtons !== false)
		{
			buttonList.forEach((button) => {
				if (button instanceof BaseButton)
				{
					applyAirDesign(button);
				}
			});
		}

		const buttons = Tag.render`<div class="${classes.join(' ')}"></div>`;
		Dom.append(buttons, footer);
		this.#appendButtons(buttonList, buttons);
		Dom.append(footer, container);
		this.#applyFooterVisibility();
	}

	// Builds and checks the footer buttons, null when there is no footer.
	#createButtonList(): Array<ButtonItem | object> | null
	{
		const isButtonsUndefined = Type.isUndefined(this.#options.buttons);
		if (!Type.isFunction(this.#options.buttons) && !isButtonsUndefined)
		{
			return null;
		}

		const presets: Partial<ButtonPresets> = this.#options.design.airButtons === false ? {} : getAirPresets();
		const Cancel = presets.CancelButton ?? CancelButton;
		const Close = presets.CloseButton ?? CloseButton;
		const defaults = { ...UI, ...presets } as LayoutButtonsContext;
		// Made on the first read: most footers take one of the two buttons or none of them.
		let cancelButton: CancelButton | null = null;
		let closeButton: CloseButton | null = null;
		// Writable as the plain properties of the JS version were: buttons() may put a button of its own there.
		Object.defineProperties(defaults, {
			cancelButton: {
				enumerable: true,
				configurable: true,
				get: () => {
					cancelButton ??= new Cancel({ onclick: () => SidePanel.Instance.close() });

					return cancelButton;
				},
				set: (button: CancelButton) => {
					cancelButton = button;
				},
			},
			closeButton: {
				enumerable: true,
				configurable: true,
				get: () => {
					closeButton ??= new Close({ onclick: () => SidePanel.Instance.close() });

					return closeButton;
				},
				set: (button: CloseButton) => {
					closeButton = button;
				},
			},
		});

		// A method call, as in the JS version: buttons() of the method syntax may read the options via this.
		const buttonList = this.#options.buttons ? this.#options.buttons(defaults) : [defaults.closeButton];
		// As in the JS version, buttons() that returns no list (nothing, false, a single button) means no footer.
		if (!Type.isArray(buttonList))
		{
			return null;
		}

		this.#assertButtons(buttonList);

		return buttonList;
	}

	#applyFooterVisibility(force: boolean = false): void
	{
		const footer = this.getFooterContainer();
		const anchor = this.#footerAnchor;
		if (!this.#footerVisible)
		{
			this.#footerHidden = true;
			Dom.style(footer, 'display', 'none');
			if (anchor)
			{
				Dom.style(anchor, 'display', 'none');
			}

			return;
		}

		if (this.#footerHidden || force)
		{
			this.#footerHidden = false;
			Dom.style(footer, 'display', null);
			if (anchor)
			{
				Dom.style(anchor, 'display', null);
			}
		}
	}

	#assertButtons(buttonList: Array<ButtonItem | object>): void
	{
		buttonList.forEach((button) => {
			if (!(button instanceof BaseButton) && !Type.isDomNode(button))
			{
				throw new BaseError(`Wrong button type ${button}`);
			}
		});
	}

	#appendButtons(buttonList: Array<ButtonItem | object>, target: HTMLElement): void
	{
		buttonList.forEach((button) => {
			if (button instanceof BaseButton)
			{
				button.renderTo(target);
			}
			else
			{
				Dom.append(button as HTMLElement, target);
			}
		});
	}

	afterRender()
	{
		this.#adjustFooter();
		this.#bindResize();

		if (BX.UI.Hint)
		{
			BX.UI.Hint.init(this.getContainer());
		}
	}

	// One handler per layout: render() may run many times, each one ends with afterRender().
	#bindResize(): void
	{
		const resizeHandler = this.#resizeHandler ?? Runtime.throttle(this.#adjustFooter, 300, this);
		if (!this.#resizeHandler)
		{
			this.#resizeHandler = resizeHandler;
			Event.bind(window, 'resize', resizeHandler);
		}

		// A layout rendered before it got into its slider gets the slider on a later render.
		const slider = this.#resizeSlider ? null : this.#findSlider();
		if (slider)
		{
			this.#resizeSlider = slider;
			EventEmitter.subscribeOnce(slider, 'SidePanel.Slider:onDestroy', () => {
				Event.unbind(window, 'resize', resizeHandler);
				this.#resizeHandler = null;
				this.#resizeSlider = null;
			});
		}
	}

	// The slider that holds the layout, not just the top one: another slider may be open over it.
	#findSlider(): object | null
	{
		const container = this.getContainer();
		const openSliders: Array<{ getOverlay(): HTMLElement | null }> = SidePanel.Instance.getOpenSliders();
		const slider = openSliders.find((openSlider) => openSlider.getOverlay()?.contains(container));

		// A layout in the frame of a slider lives in another document.
		return slider ?? (window === Page.getRootWindow() ? null : SidePanel.Instance.getSliderByWindow(window));
	}

	#getScrollWidth(): number
	{
		const style = [
			'overflow-y: scroll',
			'width: 50px',
			'height: 50px',
			'opacity: 0',
			'pointer-events: none',
			'position: absolute',
		].join('; ');
		const div = Tag.render`<div style="${style}"></div>`;
		Dom.append(div, document.body);
		const scrollWidth = div.offsetWidth - div.clientWidth;
		Dom.remove(div);

		return scrollWidth;
	}

	#adjustFooter()
	{
		const parentSet = this.getContainer().parentNode as HTMLElement | null;

		if (parentSet !== null && parentSet.scrollWidth > parentSet.offsetWidth)
		{
			Dom.style(this.getFooterContainer(), 'bottom', `${this.#getScrollWidth()}px`);
		}
		else
		{
			Dom.style(this.getFooterContainer(), 'bottom', 0);
		}
	}

	#onMenuItemClick(item: MenuItem | null | undefined, container: HTMLElement | null = null)
	{
		if (!item)
		{
			return;
		}

		const id = item.getId();
		const attr = this.#options.menu?.contentAttribute;
		if (!attr)
		{
			return;
		}

		const root = (container || this.#container) as HTMLElement;
		for (const node of root.querySelectorAll<HTMLElement>(`[${attr}]`))
		{
			node.hidden = node.getAttribute(attr) !== id;
		}
	}
}

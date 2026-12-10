import { Type, Tag, Dom, Event } from 'main.core';
import 'ui.design-tokens.air';

import { ButtonCounter, type ButtonCounterOptions } from './button-counter';
import { getRegisteredCounter, registerCounterContainer } from './helpers/counter-registry';
import { getCounterSize } from './helpers/counter-size';
import { ButtonCounterSize } from './index';
import ButtonTag, { type ButtonTagValue } from './button/button-tag';
import {
	type BaseButtonOptions,
	type ButtonProps,
	type ButtonDataset,
	type ButtonEventHandler,
} from './base-button-options';
import type IButton from './ibutton';

import './ui.buttons.css';
import './ui.air-buttons.css';

type DomButtonEventHandler = (event: globalThis.Event) => void;
// setCounter() and setLink() return the button itself unless a subclass delegates them (SplitButton).
type ChainResult<TSelf, TResult> = [TResult] extends [never] ? TSelf : TResult;
type ContainerRenderers = Partial<Record<ButtonTagValue, () => HTMLElement>>;

const buttonEventHandlers: WeakMap<HTMLElement, Map<string, Set<DomButtonEventHandler>>> = new WeakMap();

export const bindButtonEvent = (node: HTMLElement, eventName: string, handler: DomButtonEventHandler): void => {
	let events = buttonEventHandlers.get(node);
	if (!events)
	{
		events = new Map();
		buttonEventHandlers.set(node, events);
	}

	let handlers = events.get(eventName);
	if (!handlers)
	{
		handlers = new Set();
		events.set(eventName, handlers);
	}

	handlers.add(handler);
	Event.bind(node, eventName, handler);
};

export const unbindButtonEvent = (
	node: HTMLElement,
	eventName: string,
	handler: DomButtonEventHandler | null = null,
): void => {
	const events = buttonEventHandlers.get(node);
	const handlers = events?.get(eventName);
	if (!handlers)
	{
		return;
	}

	for (const listener of handler ? [handler] : handlers)
	{
		if (handlers.delete(listener))
		{
			Event.unbind(node, eventName, listener);
		}
	}

	if (handlers.size === 0)
	{
		events!.delete(eventName);
	}

	if (events!.size === 0)
	{
		buttonEventHandlers.delete(node);
	}
};

export default class BaseButton<
	TOptions extends BaseButtonOptions<never> = BaseButtonOptions,
	TResult = never
> implements IButton
{
	declare options: TOptions;
	declare button: HTMLElement | null;
	declare textNode: HTMLElement | null;
	declare counterNode: HTMLElement | null;
	declare text: string;
	declare counter: number | string | null;
	declare events: Record<string, ButtonEventHandler<this>>;
	declare link: string;
	declare maxWidth: number | null;
	declare tag: ButtonTagValue;
	declare baseClass: string;
	declare disabled: boolean;

	#useAirDesign: boolean = false;
	#leftCounter: ButtonCounter | null | undefined;
	#rightCounter: ButtonCounter | null | undefined;
	#leftCounterContainer: HTMLElement | null | undefined;
	#rightCounterContainer: HTMLElement | null | undefined;
	#tabIndexPending: boolean = true;

	constructor(options?: TOptions)
	{
		this.options = Object.assign(this.getDefaultOptions(), Type.isPlainObject(options) ? options : {}) as TOptions;

		/**
		 * 'buttonNode', 'textNode' and counterNode options use only in ButtonManager.createFromNode
		 */
		this.button = Type.isDomNode(this.options.buttonNode) ? this.options.buttonNode : null;
		this.textNode = Type.isDomNode(this.options.textNode) ? this.options.textNode : null;
		this.counterNode = Type.isDomNode(this.options.counterNode) ? this.options.counterNode : null;

		this.text = '';
		this.counter = null;
		this.events = {};
		this.link = '';
		this.maxWidth = null;

		this.tag = this.isEnumValue(this.options.tag, ButtonTag)
			? this.options.tag as ButtonTagValue
			: ButtonTag.BUTTON
		;
		if (Type.isStringFilled(this.options.link))
		{
			this.tag = ButtonTag.LINK;
		}

		this.baseClass = Type.isStringFilled(this.options.baseClass) ? this.options.baseClass : '';
		this.disabled = false;

		this.init(); // needs to initialize private properties in derived classes.

		if (this.options.disabled === true)
		{
			this.setDisabled();
		}

		this.setAirDesign(this.options.useAirDesign === true);
		this.setText(this.options.text);
		this.setCounter(this.options.counter);
		this.setProps(this.options.props);
		this.setDataSet(this.options.dataset);
		this.addClass(this.options.className);
		this.setLink(this.options.link);
		this.setMaxWidth(this.options.maxWidth);

		if (this.hasAirDesign())
		{
			this.#adoptRegisteredCounters();

			if (this.options.leftCounter)
			{
				this.setLeftCounter({
					...this.options.leftCounter,
					size: getCounterSize(this.options.size),
				});
			}

			if (this.options.rightCounter)
			{
				this.setRightCounter({
					...this.options.rightCounter,
					size: getCounterSize(this.options.size),
				});
			}
		}

		this.bindEvent('click', this.options.onclick);
		this.bindEvents(this.options.events);
	}

	/**
	 * @protected
	 */
	init(): void
	{
		// needs to initialize private properties in derived classes.
	}

	setAirDesign(use: boolean): void
	{
		this.#useAirDesign = use === true;

		Dom.toggleClass(this.getContainer(), '--air', this.#useAirDesign);
	}

	hasAirDesign(): boolean
	{
		return this.#useAirDesign;
	}

	/**
	 * @protected
	 */
	getDefaultOptions(): Partial<TOptions>
	{
		return {};
	}

	render(): HTMLElement
	{
		return this.getContainer();
	}

	renderTo(node: HTMLElement): HTMLElement
	{
		Dom.append(this.getContainer(), node);

		return this.getContainer();
	}

	getContainer(): HTMLElement
	{
		this.button ??= ({
			[ButtonTag.LINK]: () => Tag.render`<a class="${this.getBaseClass()}" href=""></a>`,
			[ButtonTag.INPUT]: () => Tag.render`<input class="${this.getBaseClass()}" type="button">`,
			[ButtonTag.SUBMIT]: () => Tag.render`<input class="${this.getBaseClass()}" type="submit">`,
			[ButtonTag.DIV]: () => Tag.render`<div class="${this.getBaseClass()}"></div>`,
		} as ContainerRenderers)[this.getTag()]?.() ?? Tag.render`<button class="${this.getBaseClass()}"></button>`;

		// The default tabindex is applied once, when the button is first seen enabled:
		// a wrapped node's own tabindex and values set by the caller later are kept.
		if (this.#tabIndexPending && this.isDisabled() === false)
		{
			this.#tabIndexPending = false;
			if (!this.button!.hasAttribute('tabindex'))
			{
				Dom.attr(this.button, 'tabindex', '0');
			}
		}

		return this.button!;
	}

	/**
	 * @protected
	 */
	getBaseClass(): string
	{
		return this.baseClass;
	}

	setText(text?: string | null): this
	{
		if (!Type.isString(text) && !this.hasAirDesign())
		{
			return this;
		}

		this.text = text || '';

		if (this.isInputType())
		{
			(this.getContainer() as HTMLInputElement).value = this.text;
		}
		else if (this.text.length > 0 || this.hasAirDesign())
		{
			if (this.textNode === null)
			{
				this.textNode = Tag.render`<span class="ui-btn-text"><span class="ui-btn-text-inner"></span></span>`;
			}

			if (!this.textNode!.parentNode)
			{
				Dom.prepend(this.textNode, this.getContainer());
			}

			const textContentNode = this.textNode!.querySelector('.ui-btn-text-inner') ?? this.textNode!;
			textContentNode.textContent = text as string;
		}
		else if (this.textNode !== null)
		{
			Dom.remove(this.textNode);
		}

		return this;
	}

	getTextContainer(): HTMLElement | null
	{
		return this.textNode;
	}

	getText(): string
	{
		return this.text;
	}

	/**
	 * Use for buttons with air option
	 * Use only to create or delete a counter. Update counter value via getLeftCounter() method.
	 *
	 * @param options Object | null Object for creating. null for deleting.
	 */
	setLeftCounter(options: ButtonCounterOptions | null): this
	{
		if (this.hasAirDesign() === false)
		{
			console.warn('Left counter works only with air buttons. Use setLeftCounter or useAirDesign option in constructor.');

			return this;
		}

		if (!options)
		{
			this.#removeLeftCounter();

			return this;
		}

		if (this.#leftCounter)
		{
			return this;
		}

		this.#removeLeftCounter();
		this.#leftCounter = new ButtonCounter({
			...options,
			size: Type.isString(options.size) ? options.size : ButtonCounterSize.MEDIUM,
		});

		if (this.textNode)
		{
			this.#leftCounterContainer = Tag.render`
				<div class="ui-btn-left-counter">
					${this.#leftCounter.render()}
				</div>
			`;

			Dom.prepend(this.#leftCounterContainer, this.textNode);
			Dom.addClass(this.getContainer(), '--with-left-counter');
			registerCounterContainer(this.#leftCounterContainer!, this.#leftCounter);
		}

		return this;
	}

	/**
	 * Use for buttons with air option
	 * Use only to create or delete a counter. Update counter value via getRightCounter() method.
	 *
	 * @param options Object | null Object for creating. null for deleting.
	 */
	setRightCounter(options: ButtonCounterOptions | null): this
	{
		if (this.hasAirDesign() === false)
		{
			console.warn('Right counter works only with air buttons. Use setRightCounter or useAirDesign option in constructor.');

			return this;
		}

		if (!options)
		{
			this.#removeRightCounter();

			return this;
		}

		this.#removeRightCounter();

		this.#rightCounter = new ButtonCounter({
			...options,
			size: Type.isString(options.size) ? options.size : ButtonCounterSize.MEDIUM,
		});

		if (this.textNode)
		{
			this.#rightCounterContainer = Tag.render`
				<div class="ui-btn-right-counter">${this.#rightCounter.render()}</div>
			`;

			Dom.append(this.#rightCounterContainer, this.textNode);
			Dom.addClass(this.getContainer(), '--with-right-counter');
			registerCounterContainer(this.#rightCounterContainer!, this.#rightCounter);
		}

		return this;
	}

	getLeftCounter(): ButtonCounter | null | undefined
	{
		return this.#leftCounter;
	}

	getRightCounter(): ButtonCounter | null | undefined
	{
		return this.#rightCounter;
	}

	#adoptRegisteredCounters(): void
	{
		const leftContainer = this.textNode?.querySelector<HTMLElement>(':scope > .ui-btn-left-counter');
		const leftCounter = getRegisteredCounter(leftContainer);
		if (leftContainer && leftCounter)
		{
			this.#leftCounter = leftCounter;
			this.#leftCounterContainer = leftContainer;
			Dom.addClass(this.getContainer(), '--with-left-counter');
		}

		const rightContainer = this.textNode?.querySelector<HTMLElement>(':scope > .ui-btn-right-counter');
		const rightCounter = getRegisteredCounter(rightContainer);
		if (rightContainer && rightCounter)
		{
			this.#rightCounter = rightCounter;
			this.#rightCounterContainer = rightContainer;
			Dom.addClass(this.getContainer(), '--with-right-counter');
		}
	}

	#removeLeftCounter(): void
	{
		Dom.remove(this.#leftCounterContainer);
		Dom.removeClass(this.getContainer(), '--with-left-counter');
		this.#leftCounterContainer = null;
		this.#leftCounter = null;
	}

	#removeRightCounter(): void
	{
		Dom.remove(this.#rightCounterContainer);
		Dom.removeClass(this.getContainer(), '--with-right-counter');
		this.#rightCounterContainer = null;
		this.#rightCounter = null;
	}

	/**
	 * use for old buttons (without useAirTheme option)
	 */
	setCounter(counter?: number | string | null): ChainResult<this, TResult>
	{
		if (([0, '0', '', null, false] as unknown[]).includes(counter))
		{
			Dom.remove(this.counterNode);
			this.counterNode = null;
			this.counter = null;
		}
		else if ((Type.isNumber(counter) && counter > 0) || Type.isStringFilled(counter))
		{
			if (this.hasAirDesign())
			{
				console.warn('Use setCounter or counter option only for not air buttons. For fir buttons use setLeftCounter or setRightCounter methods or leftCounter or rightCounter options.');

				return this as ChainResult<this, TResult>;
			}

			if (this.isInputType())
			{
				throw new Error('BX.UI.Button: an input button cannot have a counter.');
			}

			if (this.counterNode === null)
			{
				this.counterNode = Tag.render`<span class="ui-btn-counter"></span>`;
				Dom.append(this.counterNode, this.getContainer());
			}

			this.counter = counter;
			this.counterNode!.textContent = counter as string;
		}

		return this as ChainResult<this, TResult>;
	}

	getCounter(): number | string | null
	{
		return this.counter;
	}

	setLink(link?: string): ChainResult<this, TResult>
	{
		if (Type.isStringFilled(link))
		{
			if (this.getTag() !== ButtonTag.LINK)
			{
				throw new Error('BX.UI.Button: only an anchor button tag supports a link.');
			}

			(this.getContainer() as HTMLAnchorElement).href = link;
		}

		return this as ChainResult<this, TResult>;
	}

	getLink(): string
	{
		return (this.getContainer() as HTMLAnchorElement).href;
	}

	setMaxWidth(maxWidth?: number | null): this
	{
		this.maxWidth = (maxWidth as number) > 0 ? maxWidth as number : null;
		Dom.style(this.getContainer(), 'max-width', (maxWidth as number) > 0 ? `${maxWidth}px` : null);

		return this;
	}

	getMaxWidth(): number | null
	{
		return this.maxWidth;
	}

	getTag(): ButtonTagValue
	{
		return this.tag;
	}

	setProps(props?: ButtonProps): this
	{
		if (Type.isPlainObject(props))
		{
			Dom.attr(this.getContainer(), props);
		}

		return this;
	}

	getProps(): { [property: string]: string }
	{
		const reserved = this.isInputType() ? ['class', 'type'] : ['class'];

		return Object.fromEntries([...this.getContainer().attributes]
			.filter(({ name }) => !reserved.includes(name) && !name.startsWith('data-'))
			.map(({ name, value }) => [name, value]))
		;
	}

	setDataSet(props?: ButtonDataset): this
	{
		if (!Type.isPlainObject(props))
		{
			return this;
		}

		Object.entries(props).forEach(([property, value]) => {
			this.getDataSet()[property] = value as string;
			if (value === null)
			{
				delete this.getDataSet()[property];
			}
		});

		return this;
	}

	getDataSet(): DOMStringMap
	{
		return this.getContainer().dataset;
	}

	addClass(className?: string): this
	{
		Dom.addClass(this.getContainer(), className as string);

		return this;
	}

	removeClass(className: string): this
	{
		Dom.removeClass(this.getContainer(), className);

		return this;
	}

	setDisabled(disabled: boolean = true): this
	{
		this.disabled = disabled;
		// Disabling drops tabindex, so it is pending until enabled again; enabling sets it right here.
		this.#tabIndexPending = disabled;

		this.setProps({
			disabled: disabled ? true : null,
			tabindex: disabled ? null : '0',
		});

		return this;
	}

	isDisabled(): boolean
	{
		return this.disabled;
	}

	isInputType(): boolean
	{
		return ([ButtonTag.SUBMIT, ButtonTag.INPUT] as ButtonTagValue[]).includes(this.getTag());
	}

	bindEvents(events?: Record<string, ButtonEventHandler<this> | null>): this
	{
		if (Type.isPlainObject(events))
		{
			Object.entries(events).forEach(([name, handler]) => this.bindEvent(name, handler));
		}

		return this;
	}

	unbindEvents(events: string[]): this
	{
		if (Type.isArray(events))
		{
			events.forEach((eventName) => this.unbindEvent(eventName));
		}

		return this;
	}

	bindEvent(eventName: string, fn?: ButtonEventHandler<this> | null): this
	{
		if (Type.isStringFilled(eventName) && Type.isFunction(fn))
		{
			this.unbindEvent(eventName);
			this.events[eventName] = fn;
			bindButtonEvent(this.getContainer(), eventName, this.#handleEvent);
		}

		return this;
	}

	unbindEvent(eventName: string): this
	{
		unbindButtonEvent(this.getContainer(), eventName);
		if (this.events[eventName])
		{
			delete this.events[eventName];
		}

		return this;
	}

	#handleEvent = (event: globalThis.Event): void => {
		this.events[event.type]?.call(this, this, event);
	};

	/**
	 * @protected
	 */
	isEnumValue(value: unknown, enumeration: object): boolean
	{
		return Object.values(enumeration).includes(value);
	}
}

import { Type, Reflection, Dom, Runtime, Tag } from 'main.core';
import { EventEmitter, BaseEvent } from 'main.core.events';
import { MenuItem } from 'main.popup';
import { Switcher } from 'ui.switcher';
import { Counter, CounterStyle } from 'ui.cnt';

import BaseButton from './base-button';
import { type SerializedHandler } from './base-button-options';
import Button from './button/button';
import { hasMenuItems } from './menu/menu-controller';
import SplitButton from './split-button/split-button';
import ButtonTag, { type ButtonTagValue } from './button/button-tag';
import ButtonColor from './button/button-color';
import ButtonSize from './button/button-size';
import ButtonState, { type ButtonStateValue } from './button/button-state';
import ButtonStyle from './button/button-style';
import ButtonIcon from './button/button-icon';
import SplitButtonState, { type SplitButtonStateValue } from './split-button/split-button-state';

import { type SplitButtonOptions, type NormalizedSplitButtonOptions } from './split-button/split-button-options';
import {
	type ButtonOptions,
	type ButtonOptionsBase,
	type SystemMenuOptions,
	type SystemMenuItem,
	type LegacyMenuItemOptions,
} from './button/button-options';
import { getRegisteredCounter } from './helpers/counter-registry';
import { type SplitSubButtonOptions } from './split-button/split-sub-button-options';
import SplitSubButtonType from './split-button/split-sub-button-type';
import { AirButtonStyle } from './index';

type Callback = (this: unknown, ...args: unknown[]) => unknown;
type ToolbarManagerClass = {
	getDefaultToolbar(): { getButton(id: string): Button | SplitButton | null } | null;
};
const isSerializedHandler = (handler: unknown): handler is SerializedHandler => Type.isObject(handler);
export type SerializedMenuOptions = SystemMenuOptions<SerializedHandler>;
// createFromNode puts the DOM tag of a part, an input one included, into the payload as is.
type SerializedSplitSlotOptions = Omit<SplitSubButtonOptions<SerializedHandler>, 'baseClass'>;
export type SerializedButtonOptions = ButtonOptionsBase<
	ButtonStateValue | SplitButtonStateValue, never, SerializedHandler
> & Pick<SplitButtonOptions, 'menuTarget' | 'switcher'> & {
	mainButton?: SerializedSplitSlotOptions;
	menuButton?: SerializedSplitSlotOptions;
};

export default class ButtonManager
{
	/**
	 * @public
	 * @param {HTMLButtonElement | HTMLAnchorElement | HTMLInputElement} node
	 * @return {Button | SplitButton}
	 */
	// Keep the legacy DOM reconstruction sequence together to preserve its initialization order.
	// eslint-disable-next-line max-lines-per-function
	static createFromNode(
		node: HTMLElement,
	): Button | SplitButton
	{
		if (!Type.isDomNode(node))
		{
			throw new Error('BX.UI.ButtonManager.createFromNode: "node" must be a DOM node.');
		}

		if (!Dom.hasClass(node, Button.BASE_CLASS) && !Dom.hasClass(node, SplitButton.BASE_CLASS))
		{
			throw new Error('BX.UI.ButtonManager.createFromNode: "node" is not a button.');
		}

		const isSplitButton = Dom.hasClass(node, SplitButton.BASE_CLASS);
		let tag = null;
		let text = null;
		let textNode = null;
		let counterNode = null;
		let switcherNode = null;
		let disabled = false;
		let mainButtonOptions: SerializedSplitSlotOptions = {};
		let menuButtonOptions: SerializedSplitSlotOptions = {};

		if (isSplitButton)
		{
			const mainButton = node.querySelector<HTMLElement>(`.${SplitSubButtonType.MAIN}`);
			const menuButton = node.querySelector<HTMLElement>(`.${SplitSubButtonType.MENU}`);
			if (!mainButton)
			{
				throw new Error('BX.UI.ButtonManager.createFromNode: a split button doesn\'t have a main button.');
			}

			if (!menuButton)
			{
				throw new Error('BX.UI.ButtonManager.createFromNode: a split button doesn\'t have a menu button.');
			}

			const mainButtonTag = this.#getTag(mainButton);
			if (mainButtonTag === ButtonTag.INPUT || mainButtonTag === ButtonTag.SUBMIT)
			{
				text = (mainButton as HTMLInputElement).value;
			}
			else
			{
				[textNode, counterNode] = this.#getTextNode(mainButton);
				text = textNode ? this.#getTextNodeValue(textNode) : '';
			}

			disabled = Dom.hasClass(node, SplitButtonState.DISABLED);

			mainButtonOptions = {
				tag: mainButtonTag,
				textNode,
				counterNode,
				buttonNode: mainButton,
				disabled: Dom.hasClass(node, SplitButtonState.MAIN_DISABLED),
			};

			menuButtonOptions = {
				tag: this.#getTag(menuButton),
				buttonNode: menuButton,
				textNode: null,
				counterNode: null,
				disabled: Dom.hasClass(node, SplitButtonState.MENU_DISABLED),
			};

			switcherNode = menuButton.querySelector<HTMLElement>(`.${Switcher.className}`) || null;
		}
		else
		{
			tag = this.#getTag(node);
			if (tag === null)
			{
				throw new Error('BX.UI.ButtonManager.createFromNode: "node" must be a button, link or input.');
			}

			disabled = Dom.hasClass(node, ButtonState.DISABLED);

			if (tag === ButtonTag.INPUT || tag === ButtonTag.SUBMIT)
			{
				text = (node as HTMLInputElement).value;
			}
			else
			{
				[textNode, counterNode] = this.#getTextNode(node);
				text = textNode ? this.#getTextNodeValue(textNode) : '';
			}
		}

		const useAirDesign = Dom.hasClass(node, '--air');

		const options: SerializedButtonOptions = {
			useAirDesign,
			id: node.dataset.btnUniqid,
			buttonNode: node,
			textNode: isSplitButton ? null : textNode,
			counterNode: isSplitButton ? null : counterNode,
			counter: this.#getCounter(counterNode),
			tag,
			text,
			disabled,
			mainButton: mainButtonOptions,
			menuButton: menuButtonOptions,
			size: this.#getEnumProp(node, ButtonSize),
			color: this.#getEnumProp(node, ButtonColor),
			state: this.#getEnumProp(node, isSplitButton ? SplitButtonState : ButtonState),
			noCaps: Dom.hasClass(node, ButtonStyle.NO_CAPS),
			round: Dom.hasClass(node, ButtonStyle.ROUND),
			dependOnTheme: Dom.hasClass(node, ButtonStyle.DEPEND_ON_THEME),
			style: this.#getEnumProp(node, AirButtonStyle) as ButtonOptions['style'],
			switcher: isSplitButton && switcherNode ? { node: switcherNode } : null,
		};

		if (Dom.hasClass(node, '--with-collapsed-icon') && this.#getEnumProp(node, ButtonIcon))
		{
			options.collapsedIcon = this.#getEnumProp(node, ButtonIcon)!;
		}
		else if (this.#getEnumProp(node, ButtonIcon))
		{
			options.icon = this.#getEnumProp(node, ButtonIcon)!;
		}

		if (useAirDesign)
		{
			options.counterNode = undefined;
			options.counter = undefined;

			if (isSplitButton)
			{
				// The legacy counter API of the main part must not reach an Air counter shared with its owner.
				mainButtonOptions.counterNode = null;
			}

			const counterHost = (isSplitButton ? mainButtonOptions.buttonNode : node) ?? node;
			Object.assign(options, this.#takeAirCounters(counterHost));
		}

		const nodeOptions = (Dom.attr(node, 'data-json-options') || {}) as SerializedButtonOptions;

		if (Dom.hasClass(node, ButtonStyle.DROPDOWN))
		{
			options.dropdown = true;
		}
		else if (nodeOptions.dropdown === false)
		{
			options.dropdown = false;
		}

		if (nodeOptions.onclick)
		{
			options.onclick = this.#convertEventHandler(nodeOptions.onclick);
		}

		if (Type.isPlainObject(nodeOptions.events))
		{
			options.events = nodeOptions.events;
			this.#convertEvents(options.events);
		}

		if (hasMenuItems(nodeOptions.systemMenu))
		{
			if (Type.isPlainObject(nodeOptions.menu))
			{
				console.warn(
					'BX.UI.ButtonManager.createFromNode: the "menu" option is ignored, because "systemMenu" is set.',
				);
			}

			options.systemMenu = nodeOptions.systemMenu;
			this.#convertSystemMenuEvents(options.systemMenu);
		}
		else if (Type.isPlainObject(nodeOptions.menu))
		{
			options.menu = nodeOptions.menu;
			this.#convertMenuEvents(options.menu.items);
		}

		(['mainButton', 'menuButton'] as const).forEach((button) => {
			if (!Type.isPlainObject(nodeOptions[button]))
			{
				return;
			}

			options[button] = Runtime.merge(options[button], nodeOptions[button]);
			if (options[button]!.onclick)
			{
				options[button]!.onclick = this.#convertEventHandler(options[button]!.onclick);
			}

			this.#convertEvents(options[button]!.events);
		});

		if (Type.isStringFilled(nodeOptions.menuTarget))
		{
			options.menuTarget = nodeOptions.menuTarget;
		}

		return isSplitButton
			? new SplitButton(options as NormalizedSplitButtonOptions)
			: new Button<ButtonOptions, ButtonStateValue>(options as ButtonOptions)
		;
	}

	static createByUniqId(id: string): Button | SplitButton | null
	{
		if (!Type.isStringFilled(id))
		{
			return null;
		}

		const node = document.querySelector<HTMLElement>(`[data-btn-uniqid="${id}"]`);

		return node ? this.createFromNode(node) : null;
	}

	/**
	 * @private
	 * @param {HTMLElement} node
	 * @return {null|number}
	 */
	static #getTag(node: HTMLElement | HTMLInputElement): ButtonTagValue | null
	{
		if (node.nodeName === 'A')
		{
			return ButtonTag.LINK;
		}

		if (node.nodeName === 'BUTTON')
		{
			return ButtonTag.BUTTON;
		}

		if (node.nodeName === 'INPUT' && (node as HTMLInputElement).type === 'button')
		{
			return ButtonTag.INPUT;
		}

		if (node.nodeName === 'INPUT' && (node as HTMLInputElement).type === 'submit')
		{
			return ButtonTag.SUBMIT;
		}

		return null;
	}

	/**
	 * @private
	 * @param {HTMLElement} node
	 */
	static #getTextNode(node: HTMLElement): [HTMLElement | null, HTMLElement | null]
	{
		let textNode = node.querySelector<HTMLElement>('.ui-btn-text');
		const counterNode = node.querySelector<HTMLElement>('.ui-btn-counter')
			|| node.querySelector<HTMLElement>('.ui-counter')
		;
		const isAirButton = Dom.hasClass(node, '--air');

		if (!textNode)
		{
			if (counterNode)
			{
				Dom.remove(counterNode);
			}

			if (isAirButton)
			{
				textNode = Tag.render<HTMLElement>`<span class="ui-btn-text"></span>`;
				textNode.textContent = this.#getTextNodeValue(node);
			}
			else
			{
				textNode = Tag.render`<span class="ui-btn-text">${node.innerHTML.trim()}</span>`;
			}

			Dom.clean(node);
			Dom.append(textNode, node);

			if (counterNode)
			{
				Dom.append(counterNode, node);
			}
		}

		return [textNode, counterNode];
	}

	/**
	 * @private
	 * @param counterNode
	 * @return {null|any}
	 */
	static #getCounter(counterNode: HTMLElement | null): number | string | null
	{
		if (Type.isDomNode(counterNode) && Dom.hasClass(counterNode, Counter.BaseClassname))
		{
			const textContent = counterNode.querySelector<HTMLElement>('.ui-counter__value')?.innerText;
			const dataAttributeValue = Dom.attr(counterNode, 'data-value');

			const counter = Number(dataAttributeValue || textContent);

			return Type.isNumber(counter) ? counter : textContent as string;
		}

		if (Type.isDomNode(counterNode))
		{
			const textContent = counterNode.textContent;
			const counter = Number(textContent);

			return Type.isNumber(counter) ? counter : textContent;
		}

		return null;
	}

	/**
	 * A counter drawn by a button stays in place: the new button takes it over in its constructor.
	 * A counter without its object (server markup, a copy of a button) is rebuilt in its own slot.
	 */
	static #takeAirCounters(host: HTMLElement): Pick<SerializedButtonOptions, 'leftCounter' | 'rightCounter'>
	{
		const options: Pick<SerializedButtonOptions, 'leftCounter' | 'rightCounter'> = {};
		const slots = [['left', 'leftCounter'], ['right', 'rightCounter']] as const;
		for (const [slot, option] of slots)
		{
			const container = host.querySelector<HTMLElement>(`.ui-btn-${slot}-counter`);
			if (!container || this.#isReusableCounter(container))
			{
				continue;
			}

			const counterNode = container.querySelector<HTMLElement>(`.${Counter.BaseClassname}`);
			if (counterNode)
			{
				// Any value, zero included: a counter left without its object would be drawn twice later.
				options[option] = {
					value: this.#getCounter(counterNode) as number,
					style: this.#getCounterStyle(counterNode),
				};
			}
			else
			{
				Dom.removeClass(host, `--with-${slot}-counter`);
			}

			Dom.remove(container);
		}

		if (options.rightCounter || host.querySelector('.ui-btn-right-counter'))
		{
			return options;
		}

		const legacyCounterNode = host.querySelector<HTMLElement>('.ui-btn-counter')
			?? [...host.querySelectorAll<HTMLElement>(`.${Counter.BaseClassname}`)]
				.find((counter) => !counter.closest('.ui-btn-left-counter'))
			?? null
		;
		if (this.#getCounter(legacyCounterNode))
		{
			options.rightCounter = {
				value: this.#getCounter(legacyCounterNode) as number,
				style: this.#getCounterStyle(legacyCounterNode),
			};

			Dom.remove(legacyCounterNode);
		}

		return options;
	}

	/**
	 * The new button keeps a counter only in a caption with a separate text node:
	 * setText() rewrites a caption without it together with the counter.
	 */
	static #isReusableCounter(container: HTMLElement): boolean
	{
		const caption = container.parentElement;

		return Boolean(getRegisteredCounter(container))
			&& Dom.hasClass(caption, 'ui-btn-text')
			&& caption?.querySelector(':scope > .ui-btn-text-inner') !== null
		;
	}

	/**
	 * @private
	 * @param {HTMLElement} counterNode
	 * @return {string | null}
	 */
	static #getCounterStyle(counterNode: HTMLElement | null): string | null
	{
		if (!Type.isDomNode(counterNode))
		{
			return null;
		}

		return this.#getEnumProp(counterNode, CounterStyle);
	}

	/**
	 * @private
	 * @param {HTMLElement} node
	 * @param {object} enumeration
	 * @return {null|*}
	 */
	static #getEnumProp<T extends object>(node: HTMLElement, enumeration: T): T[Exclude<keyof T, 'prototype'>] | null
	{
		// Preserve the legacy enumeration of own enumerable static fields.
		// eslint-disable-next-line no-restricted-syntax
		for (const key in enumeration)
		{
			// Preserve the legacy ownership check on the supplied enumeration.
			// eslint-disable-next-line no-prototype-builtins
			if (!enumeration.hasOwnProperty(key))
			{
				continue;
			}

			if (Dom.hasClass(node, enumeration[key] as string))
			{
				return enumeration[key as unknown as Exclude<keyof T, 'prototype'>];
			}
		}

		return null;
	}

	/**
	 * @private
	 * @param handler
	 * @return {Function}
	 */
	static #convertEventHandler(handler: unknown): Callback | null
	{
		if (Type.isFunction(handler))
		{
			return handler as Callback;
		}

		if (!isSerializedHandler(handler))
		{
			// Error, not TypeError: the thrown type is part of the public contract.
			throw new Error(
				'BX.UI.ButtonManager.createFromNode: Event handler must be described as object or function.',
			);
		}

		if (Type.isStringFilled(handler.code))
		{
			return function() { // handle code can use callback arguments
				// Serialized callbacks use the callback arguments and this lexical scope.
				// eslint-disable-next-line no-eval
				eval(handler.code as string);
			};
		}

		if (Type.isStringFilled(handler.event))
		{
			return function(this: unknown, ...args: unknown[]) {
				let event: BaseEvent | null = null;
				if (args[0] instanceof BaseEvent)
				{
					event = args[0];
				}
				else if (args[0] instanceof BaseButton)
				{
					event = new BaseEvent({ data: { button: args[0], event: args[1] } });
				}
				else if (args[1] instanceof MenuItem)
				{
					event = new BaseEvent({ data: { item: args[1], event: args[0] } });
				}
				else
				{
					event = new BaseEvent({ data: args });
				}

				EventEmitter.emit(handler.event as string, event);
			};
		}

		if (Type.isStringFilled(handler.handler))
		{
			return function(this: unknown, ...args: unknown[]) {
				const fn = Reflection.getClass(handler.handler as string);
				if (Type.isFunction(fn))
				{
					// A descriptor without an explicit context inherits the callback receiver.
					// eslint-disable-next-line unicorn/no-this-assignment
					let context = this;
					if (Type.isStringFilled(handler.context))
					{
						context = Reflection.getClass(handler.context);
					}

					return fn.apply(context, args);
				}

				console.warn(
					`BX.UI.ButtonManager.createFromNode: be aware, the handler ${handler.handler} is not a function.`,
				);

				return null;
			};
		}

		return null;
	}

	/**
	 * @private
	 * @param events
	 */
	static #convertEvents(events: Record<string, unknown> | undefined)
	{
		if (Type.isPlainObject(events))
		{
			for (const [eventName, eventFn] of Object.entries(events))
			{
				// eslint-disable-next-line no-param-reassign -- the serialized payload is converted in place
				events[eventName] = this.#convertEventHandler(eventFn);
			}
		}
	}

	/**
	 * @private
	 * @param items
	 */
	static #convertMenuEvents(items: LegacyMenuItemOptions<SerializedHandler>[] | undefined)
	{
		if (!Type.isArray(items))
		{
			return;
		}

		items.forEach((item) => {
			if (item.onclick)
			{
				// eslint-disable-next-line no-param-reassign -- the serialized payload is converted in place
				item.onclick = this.#convertEventHandler(item.onclick);
			}

			if (item.events)
			{
				this.#convertEvents(item.events);
			}

			if (Type.isArray(item.items))
			{
				this.#convertMenuEvents(item.items);
			}
		});
	}

	/**
	 * @private
	 * @param options ui.buttons options of a button rendered inside a menu
	 */
	static #convertButtonOptions(options: NonNullable<SystemMenuItem<SerializedHandler>['uiButtonOptions']>)
	{
		if (options.onclick)
		{
			// eslint-disable-next-line no-param-reassign -- the serialized payload is converted in place
			options.onclick = this.#convertEventHandler(options.onclick);
		}

		this.#convertEvents(options.events);

		if (hasMenuItems(options.systemMenu))
		{
			this.#convertSystemMenuEvents(options.systemMenu);
		}
		else if (Type.isPlainObject(options.menu))
		{
			this.#convertMenuEvents(options.menu.items);
		}
	}

	/**
	 * @private
	 * @param menu ui.system.menu options
	 */
	static #convertSystemMenuEvents(menu: SerializedMenuOptions)
	{
		this.#convertEvents(menu.events);

		if (menu.richHeader?.onClick)
		{
			// eslint-disable-next-line no-param-reassign -- the serialized payload is converted in place
			menu.richHeader.onClick = this.#convertEventHandler(menu.richHeader.onClick);
		}

		if (!Type.isArray(menu.items))
		{
			return;
		}

		menu.items.forEach((item) => {
			if (!Type.isPlainObject(item))
			{
				return;
			}

			if (item.onClick)
			{
				// eslint-disable-next-line no-param-reassign -- the serialized payload is converted in place
				item.onClick = this.#convertEventHandler(item.onClick);
			}

			if (item.extraIcon?.onClick)
			{
				// eslint-disable-next-line no-param-reassign -- the serialized payload is converted in place
				item.extraIcon.onClick = this.#convertEventHandler(item.extraIcon.onClick);
			}

			// a menu item may render a ui.buttons button, and its options keep the old handler format
			if (Type.isPlainObject(item.uiButtonOptions))
			{
				this.#convertButtonOptions(item.uiButtonOptions);
			}

			if (Type.isPlainObject(item.subMenu))
			{
				this.#convertSystemMenuEvents(item.subMenu);
			}
		});
	}

	/**
	 * @deprecated
	 * @param uniqId
	 * @return {null|*}
	 */
	static getByUniqid(uniqId: string): Button | SplitButton | null
	{
		const ToolbarManager = Reflection.getClass('BX.UI.ToolbarManager') as ToolbarManagerClass | null;
		const toolbar = ToolbarManager?.getDefaultToolbar();

		return toolbar ? toolbar.getButton(uniqId) : null;
	}

	static #getTextNodeValue(target: HTMLElement): string
	{
		if (target.querySelector('.ui-btn-text-inner'))
		{
			return target.querySelector('.ui-btn-text-inner')?.textContent || '';
		}

		const childNodes = target.childNodes;

		for (const node of childNodes)
		{
			if (node.nodeType === Node.TEXT_NODE && node.textContent!.trim() !== '')
			{
				return node.textContent!.trim();
			}
		}

		return '';
	}
}

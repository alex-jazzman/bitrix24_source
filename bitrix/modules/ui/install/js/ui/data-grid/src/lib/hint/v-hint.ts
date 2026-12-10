import { Event } from 'main.core';
import { Tooltip, TooltipTrigger } from 'ui.system.tooltip';
import { type Directive } from 'ui.vue3';

import { type HintValue } from './hint';
import { hasOpenGridMenu } from './menu-state';

class Hint
{
	#element: HTMLElement;
	#value: HintValue;
	#tooltip: Tooltip | null = null;

	constructor(element: HTMLElement, value: HintValue)
	{
		this.#element = element;
		this.#value = value;
	}

	update(value: HintValue): void
	{
		this.#value = value;
		if (!value)
		{
			this.#dropTooltip();

			return;
		}

		this.#tooltip?.setOptions({
			content: value.content,
			html: value.html === true,
			position: value.position,
			maxWidth: value.maxWidth,
		});
	}

	destroy(): void
	{
		this.#dropTooltip();
	}

	#dropTooltip(): void
	{
		this.#tooltip?.destroy();
		this.#tooltip = null;
	}

	// Built on the first gesture only: a grid has hundreds of hinted elements, most never pointed at.
	handleGesture(): void
	{
		const value = this.#value;
		if (!value || this.#tooltip)
		{
			return;
		}

		this.#tooltip = new Tooltip({
			target: this.#element,
			content: value.content,
			html: value.html === true,
			position: value.position,
			maxWidth: value.maxWidth,
			showDelay: value.showDelay,
			trigger: [TooltipTrigger.Hover, TooltipTrigger.Focus],
			events: {
				onShow: this.#handleShow,
			},
		});
	}

	show(): void
	{
		this.handleGesture();
		this.#tooltip?.show();
	}

	// A press opens what the hint names - a menu, an editor - and the hint gives way to it.
	hide(): void
	{
		this.#tooltip?.hide();
	}

	// Taken off in the same task it came up in, so it never reaches the screen.
	#handleShow = (): void => {
		if (hasOpenGridMenu())
		{
			this.#tooltip?.hide();
		}
	};
}

const hints: WeakMap<HTMLElement, Hint> = new WeakMap();
let isListening = false;

/** The hints of the element of an event and of the elements around it, as the event bubbling up would reach them. */
function forEachHint(target: EventTarget | null, callback: (hint: Hint) => void): void
{
	let node = target instanceof Element ? target : null;
	while (node)
	{
		const hint = hints.get(node as HTMLElement);
		if (hint)
		{
			callback(hint);
		}

		node = node.parentElement;
	}
}

const handleGesture = (event: PointerEvent | FocusEvent): void => {
	forEachHint(event.target, (hint: Hint): void => hint.handleGesture());
};

const handlePress = (event: PointerEvent): void => {
	forEachHint(event.target, (hint: Hint): void => hint.hide());
};

const handleKey = (event: KeyboardEvent): void => {
	if (event.key === 'Enter' || event.key === ' ')
	{
		forEachHint(event.target, (hint: Hint): void => hint.hide());
	}
};

/**
 * One set of listeners for the page rather than four on every hinted element. The tooltip is built on
 * pointerover, which comes before pointerenter: the tooltip takes the pointerenter itself. Firefox applies
 * :hover only after pointerover, so a tooltip built on pointerenter missed the first hover.
 */
function listen(): void
{
	if (!isListening)
	{
		isListening = true;
		Event.bind(document, 'pointerover', handleGesture, { capture: true, passive: true });
		Event.bind(document, 'focusin', handleGesture, { capture: true });
		Event.bind(document, 'pointerdown', handlePress, { capture: true, passive: true });
		Event.bind(document, 'keydown', handleKey, { capture: true });
	}
}

/**
 * Shows the hint of an element that takes no focus itself, for the focus of the control it stands in:
 * the sign of the hint of a column inside the button of its title.
 */
export function showHint(element: HTMLElement | null | undefined): void
{
	if (element)
	{
		hints.get(element)?.show();
	}
}

export function hideHint(element: HTMLElement | null | undefined): void
{
	if (element)
	{
		hints.get(element)?.hide();
	}
}

/**
 * A hint of the grid, the value of hint(). It waits out the pause of the grid and does not come up
 * while a menu of the grid is open: the menu the element has just opened would be covered by it.
 */
export const vHint: Directive<HTMLElement, HintValue> = {
	mounted(element: HTMLElement, binding: { value: HintValue }): void
	{
		listen();
		hints.set(element, new Hint(element, binding.value));
	},
	updated(element: HTMLElement, binding: { value: HintValue, oldValue: HintValue | null }): void
	{
		if (binding.value !== binding.oldValue)
		{
			hints.get(element)?.update(binding.value);
		}
	},
	beforeUnmount(element: HTMLElement): void
	{
		hints.get(element)?.destroy();
		hints.delete(element);
	},
};

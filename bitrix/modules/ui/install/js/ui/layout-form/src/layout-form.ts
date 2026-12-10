import { Event, Dom, Type } from 'main.core';
import 'ui.design-tokens';
import 'ui.forms';
import { EventEmitter } from 'main.core.events';
import './css/style.css';

export type LayoutOptions = {
	container?: HTMLElement;
};

// An animation under way: an opening waits for the end of its transition, a closing for its frame
// and remembers whether the block was fully open before it.
type OpeningAnimation = { phase: 'opening'; onEnd: (event: TransitionEvent) => void };
type ClosingAnimation = { phase: 'closing'; frame: number; wasOpen: boolean };
type BlockAnimation = OpeningAnimation | ClosingAnimation;

// Keyed by the block, not by the instance: a row can be seen by several forms.
const animations: WeakMap<HTMLElement, BlockAnimation> = new WeakMap();
// Rows bound by any form: a click inside a nested one or inside its block belongs to it.
const boundRows: WeakSet<Element> = new WeakSet();
// Whether a click or change already toggled the row, so the other forms bound to it only report the result.
const handledEvents: WeakMap<globalThis.Event, boolean> = new WeakMap();

function getCheckbox(node: HTMLElement): HTMLInputElement | null
{
	return node.querySelector<HTMLInputElement>(LayoutForm.CHECKBOX_SELECTOR);
}

// The block a row opens: its next sibling, if it has something to show.
function getToggleableBlock(node: HTMLElement): HTMLElement | null
{
	const block = node.nextElementSibling as HTMLElement | null;

	return block && block.scrollHeight > 0 ? block : null;
}

function isBlockOpen(block: HTMLElement): boolean
{
	const animation = animations.get(block);
	if (animation)
	{
		return animation.phase === 'opening';
	}

	return Dom.hasClass(block, LayoutForm.SHOW_CLASS);
}

// Whether the block is fully open, an animation under way aside.
function isBlockFullyOpen(block: HTMLElement): boolean
{
	const animation = animations.get(block);
	if (animation)
	{
		return animation.phase === 'closing' && animation.wasOpen;
	}

	return Dom.hasClass(block, LayoutForm.SHOW_CLASS);
}

function stopAnimation(block: HTMLElement): void
{
	const animation = animations.get(block);
	if (!animation)
	{
		return;
	}

	if (animation.phase === 'opening')
	{
		Event.unbind(block, 'transitionend', animation.onEnd);
		Event.unbind(block, 'transitioncancel', animation.onEnd);
	}
	else
	{
		cancelAnimationFrame(animation.frame);
	}

	animations.delete(block);
}

// Whether a CSS transition runs on the block: an opening without one gets no transitionend.
// getAnimations() applies pending styles first; a browser without it keeps waiting for the event.
function hasTransition(block: HTMLElement): boolean
{
	if (!Type.isFunction(block.getAnimations))
	{
		return true;
	}

	return block.getAnimations().some((animation: Animation) => 'transitionProperty' in animation);
}

// The value of the height style that keeps the block as tall as its content: scrollHeight counts the padding,
// which a content-box block adds to its height.
function getContentHeight(block: HTMLElement): number
{
	const style = getComputedStyle(block);
	if (style.boxSizing === 'border-box')
	{
		return block.scrollHeight;
	}

	return block.scrollHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
}

function finishOpening(block: HTMLElement): void
{
	stopAnimation(block);
	Dom.style(block, 'height', 'auto');
}

// rows may come from another window (an iframe slider), so no instanceof
function isInsideNestedRow(node: HTMLElement, target: EventTarget | null): boolean
{
	let element = Type.isElementNode(target) ? target : null;
	while (element && element !== node)
	{
		// the element is a nested row or the block such a row opens
		const previous = element.previousElementSibling;
		if (boundRows.has(element) || (previous !== null && boundRows.has(previous)))
		{
			return true;
		}

		element = element.parentElement;
	}

	return false;
}

// Sets the checkbox and brings the block to the given state; returns false if the row has no block to toggle.
// It needs no form, so toggleBLock() keeps working when called on the prototype.
function setOpen(node: HTMLElement, open: boolean): boolean
{
	const checkbox = getCheckbox(node);
	const block = getToggleableBlock(node);
	if (!checkbox || !block)
	{
		return false;
	}

	const height = getContentHeight(block);
	const wasFullyOpen = isBlockFullyOpen(block);
	const isClosed = !animations.has(block) && !Dom.hasClass(block, LayoutForm.SHOW_CLASS);
	stopAnimation(block);
	checkbox.checked = open;

	if (!open && isClosed)
	{
		// the checkbox was checked by code over a closed block: there is nothing to animate
		return true;
	}

	if (!open)
	{
		Dom.style(block, 'height', `${height}px`);
		// apply the px height now: a transition from auto to 0 does not animate
		block.getBoundingClientRect();
		const frame = requestAnimationFrame(() => {
			animations.delete(block);
			Dom.style(block, 'height', '0');
			Dom.removeClass(block, LayoutForm.SHOW_CLASS);
		});
		animations.set(block, { phase: 'closing', frame, wasOpen: wasFullyOpen });
	}
	else if (wasFullyOpen)
	{
		// the block is still open (its closing had not started, or the checkbox was unchecked by code):
		// there is no transition to wait for
		Dom.style(block, 'height', 'auto');
		Dom.addClass(block, LayoutForm.SHOW_CLASS);
	}
	else
	{
		Dom.style(block, 'height', `${height}px`);
		Dom.addClass(block, LayoutForm.SHOW_CLASS);
		const onEnd = (event: TransitionEvent) => {
			// transitionend bubbles from the fields inside the block; a block still shown gets
			// transitioncancel for the closing this opening cut short, not for the opening itself
			const isCutShortClosing = event.type === 'transitioncancel' && block.getClientRects().length > 0;
			if (event.target !== block || isCutShortClosing)
			{
				return;
			}

			finishOpening(block);
		};
		animations.set(block, { phase: 'opening', onEnd });
		Event.bind(block, 'transitionend', onEnd);
		// an opening cut short by hiding the block (a tab, a slider) ends with transitioncancel
		Event.bind(block, 'transitioncancel', onEnd);
		if (!hasTransition(block))
		{
			finishOpening(block);
		}
	}

	return true;
}

// Brings the block to the state the checkbox has after its activation; returns whether the row toggled.
// The activation is not a row click: the keyboard has never gone through toggleBLock.
function followCheckbox(node: HTMLElement): boolean
{
	const checkbox = getCheckbox(node);
	const block = getToggleableBlock(node);
	if (!checkbox || !block)
	{
		return false;
	}

	// a block already in that state (the checkbox was set by code) is left as is, the change is still reported
	return isBlockOpen(block) === checkbox.checked || setOpen(node, checkbox.checked);
}

// A checkbox unchecked by code leaves its block open; a disabled row can still close it.
// Returns whether the block closed.
function closeUncheckedBlock(node: HTMLElement): boolean
{
	const checkbox = getCheckbox(node);
	const block = node.nextElementSibling as HTMLElement | null;
	if (!checkbox || checkbox.checked || !block || !isBlockOpen(block))
	{
		return false;
	}

	return setOpen(node, false);
}

export class LayoutForm extends EventEmitter
{
	static HIDDEN_ATTRIBUTE: string = 'data-form-row-hidden';
	static SHOW_CLASS: string = 'ui-form-row-hidden-show';
	static CHECKBOX_SELECTOR: string = '.ui-ctl-element[type="checkbox"]';

	params: LayoutOptions;
	container: HTMLElement;
	nodes: HTMLElement[] | null;
	#boundNodes: WeakSet<HTMLElement> = new WeakSet();

	constructor(params?: LayoutOptions | null)
	{
		super();
		this.setEventNamespace('BX.UI.LayoutForm');

		this.params = params ?? {};
		this.container = this.params.container ?? document.documentElement;

		this.nodes = null;

		this.init();
	}

	init(): void
	{
		this.nodes = [...this.container.querySelectorAll<HTMLElement>(`[${LayoutForm.HIDDEN_ATTRIBUTE}]`)];
		this.nodes.forEach((node: HTMLElement) => {
			const checkbox = getCheckbox(node);
			if (!checkbox)
			{
				return;
			}

			// a checkbox rendered anew in a bound row ignores the pointer as well
			Dom.style(checkbox, 'pointerEvents', 'none');
			if (this.#boundNodes.has(node))
			{
				// a row checked by code opens as on the first init
				this.checkInitialBlockVisibility(node);

				return;
			}

			this.#boundNodes.add(node);
			boundRows.add(node);
			Event.bind(node, 'click', (event: MouseEvent) => this.#onClick(node, event));
			Event.bind(node, 'change', (event: globalThis.Event) => this.#onChange(node, event));
			this.checkInitialBlockVisibility(node);
		});
	}

	checkInitialBlockVisibility(node: HTMLElement): void
	{
		const checkbox = getCheckbox(node);
		if (checkbox && checkbox.checked)
		{
			const block = node.nextElementSibling as HTMLElement | null;
			// an opening under way is left to finish, unless its transition is gone (the form was taken out
			// of the page); a closing waiting for its frame would hide the block again
			if (block && (animations.get(block)?.phase !== 'opening' || !hasTransition(block)))
			{
				stopAnimation(block);
				Dom.style(block, 'height', 'auto');
				Dom.addClass(block, LayoutForm.SHOW_CLASS);
			}
		}
	}

	// Returns whether the row toggled.
	toggleBLock(node: HTMLElement): boolean
	{
		const checkbox = getCheckbox(node);

		return checkbox ? setOpen(node, !checkbox.checked) : false;
	}

	#onClick(node: HTMLElement, event: MouseEvent): void
	{
		// a click on a bound row nested in this one or on its block belongs to that row
		if (isInsideNestedRow(node, event.target))
		{
			return;
		}

		const checkbox = getCheckbox(node);
		if (checkbox?.matches(':disabled'))
		{
			event.preventDefault();
			this.#toggleOnce(event, checkbox, () => closeUncheckedBlock(node));

			return;
		}

		// The checkbox ignores the pointer, so a trusted click on it is its activation by the user
		// (keyboard, assistive technology). The activation is kept and the block follows the change
		// it ends with: change comes only if no handler, before or after this one, cancels it.
		// A click from code (checkbox.click()) keeps the old path: landing unchecks the checkbox
		// and clicks it to collapse the row.
		if (checkbox !== null && event.target === checkbox && event.isTrusted)
		{
			if (!getToggleableBlock(node))
			{
				event.preventDefault();
			}

			return;
		}

		event.preventDefault();
		// an override written for the former void toggleBLock returns nothing: it toggled the row
		this.#toggleOnce(event, checkbox, () => this.toggleBLock(node) !== false);
	}

	#onChange(node: HTMLElement, event: globalThis.Event): void
	{
		// a row with no checkbox of its own finds the checkbox of a row nested in it: the change belongs to that row
		if (isInsideNestedRow(node, event.target))
		{
			return;
		}

		// only the change of a user activation: code that dispatches change syncs the row itself
		const checkbox = getCheckbox(node);
		if (!checkbox || event.target !== checkbox || !event.isTrusted)
		{
			return;
		}

		this.#toggleOnce(event, checkbox, () => followCheckbox(node));
	}

	// The first form to get the event toggles the row; every form bound to it reports the result.
	#toggleOnce(event: globalThis.Event, checkbox: HTMLInputElement | null, toggle: () => boolean): void
	{
		if (!handledEvents.has(event))
		{
			handledEvents.set(event, toggle());
		}

		if (handledEvents.get(event))
		{
			this.emit('onToggle', { checkbox });
		}
	}
}

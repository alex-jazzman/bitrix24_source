import { Dom, Event } from 'main.core';
import { type Directive } from 'ui.vue3';

/** The parts that cut the text of a control inside it, with an ellipsis of their own: a chip, a button. */
const TEXT_PARTS = '.ui-chip-text, .ui-btn-text-inner';

class OverflowHint
{
	extra: string = '';
	/** Another hint of the element shows its whole text already, such as the hint of a filter. */
	isOff: boolean = false;
	#element: HTMLElement;

	constructor(element: HTMLElement, extra: string)
	{
		this.#element = element;
		this.extra = extra;
	}

	destroy(): void
	{
		Dom.attr(this.#element, 'title', null);
	}

	/**
	 * The title is put on the gesture itself: the browser takes the title of the element under the pointer as the
	 * gesture ends, and a title put a frame later shows only after the pointer moves again.
	 */
	update(): void
	{
		const text = this.#element.textContent?.trim() ?? '';
		const content = this.isOff ? '' : [this.#isTruncated() ? text : '', this.extra].filter(Boolean).join('\n');
		Dom.attr(this.#element, 'title', content || null);
	}

	/** The element is cut, or the part of a chip or a button that cuts the text inside it. */
	#isTruncated(): boolean
	{
		const element = this.#element.querySelector<HTMLElement>(TEXT_PARTS) ?? this.#element;

		return element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1;
	}
}

const hints: WeakMap<HTMLElement, OverflowHint> = new WeakMap();
let isListening = false;
/** The element with a hint last entered by the pointer: a move over its own children is no new gesture. */
let pointed: HTMLElement | null = null;

function findHinted(target: EventTarget | null): HTMLElement | null
{
	let node = target instanceof Element ? target : null;
	while (node)
	{
		if (hints.has(node as HTMLElement))
		{
			return node as HTMLElement;
		}

		node = node.parentElement;
	}

	return null;
}

const handlePointerOver = (event: PointerEvent): void => {
	const element = findHinted(event.target);
	if (element !== pointed)
	{
		pointed = element;
		if (element)
		{
			hints.get(element)?.update();
		}
	}
};

const handleFocusIn = (event: FocusEvent): void => {
	const element = findHinted(event.target);
	if (element)
	{
		hints.get(element)?.update();
	}
};

/** One pair of listeners for the page, rather than a pair on every text of every cell. */
function listen(): void
{
	if (!isListening)
	{
		isListening = true;
		Event.bind(document, 'pointerover', handlePointerOver, { capture: true, passive: true });
		Event.bind(document, 'focusin', handleFocusIn, { capture: true });
	}
}

/**
 * The whole text of an element cut by an ellipsis or by its lines, in the native title of the element. The title
 * is there only while the text is cut: a text that fits has none, and the check runs on the gesture itself, as
 * the pointer comes or the focus, since a column may be widened at any time.
 *
 * The value of the directive is an extra text the title always carries under the cut one, such as the description
 * of a name that has no line of its own; false takes the title off where another hint of the element shows the
 * whole text. A chip and a button cut their text inside them: the title measures that part.
 */
export const vOverflowHint: Directive<HTMLElement, string | false | undefined> = {
	mounted(element: HTMLElement, binding: { value?: string | false }): void
	{
		listen();
		const overflowHint = new OverflowHint(element, binding.value || '');
		overflowHint.isOff = binding.value === false;
		hints.set(element, overflowHint);
	},
	updated(element: HTMLElement, binding: { value?: string | false }): void
	{
		const overflowHint = hints.get(element);
		if (overflowHint)
		{
			overflowHint.extra = binding.value || '';
			overflowHint.isOff = binding.value === false;
			if (element.hasAttribute('title'))
			{
				overflowHint.update();
			}
		}
	},
	beforeUnmount(element: HTMLElement): void
	{
		hints.get(element)?.destroy();
		hints.delete(element);
		if (pointed === element)
		{
			pointed = null;
		}
	},
};

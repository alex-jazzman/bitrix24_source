import { Event, Text, Type } from 'main.core';
import { Hint } from 'ui.hint';

type HintManager = {
	init?: (context: HTMLElement) => void,
	show: (anchorNode: HTMLElement, html: string, centerPos: boolean, checkAttribute: boolean) => void,
	hide: (anchorNode?: HTMLElement) => void,
};

export type FocusHintOptions = {
	selector?: string,
	getText?: (node: HTMLElement) => string,
	getManager?: () => ?HintManager,
	popupParameters?: Object,
	canShow?: (node: HTMLElement) => boolean,
	focusVisibleOnly?: boolean,
	escapePreventsDefault?: boolean,
};

const instances: WeakMap<HTMLElement, FocusHint> = new WeakMap();

/**
 * The text of a hint as `ui.hint` renders it for the mouse.
 */
function getHintHtml(node: HTMLElement): string
{
	let text = node.getAttribute('data-hint') ?? '';
	if (!node.hasAttribute('data-hint-html'))
	{
		text = Text.encode(text);
	}

	return text.trim().replaceAll(/\r?\n/g, '<br>');
}

/**
 * Shows the `ui.hint` of a carrier by the focus and hides it when the focus leaves or by Esc.
 * A root has one helper: a grid that redraws its rows binds the same root again and keeps one manager.
 * The hint hides at once, without its anchor: for an interactive anchor the manager closes the hint a moment later,
 * and by then it would close the hint the next focused carrier has just shown.
 */
export class FocusHint
{
	#root: HTMLElement;
	#options: FocusHintOptions;
	#ownManager: ?HintManager = null;
	#shown: ?{ node: HTMLElement, manager: HintManager } = null;
	#handlers: Array<[string, (event: Event) => void]> = [];

	static bind(root: HTMLElement, options: FocusHintOptions = {}): ?FocusHint
	{
		if (!Type.isDomNode(root))
		{
			return null;
		}

		const existing = instances.get(root);
		if (existing)
		{
			existing.#initMouse();

			return existing;
		}

		const instance = new FocusHint(root, options);
		instances.set(root, instance);

		return instance;
	}

	constructor(root: HTMLElement, options: FocusHintOptions)
	{
		this.#root = root;
		this.#options = options;
		if (Type.isPlainObject(options.popupParameters))
		{
			this.#ownManager = Hint.createInstance({ popupParameters: options.popupParameters });
			this.#initMouse();
		}

		this.#listen('focusin', this.#onFocusIn);
		this.#listen('focusout', this.#onFocusOut);
		this.#listen('keydown', this.#onKeyDown);
	}

	getManager(): ?HintManager
	{
		if (Type.isFunction(this.#options.getManager))
		{
			return this.#options.getManager();
		}

		return this.#ownManager ?? Hint;
	}

	show(node: HTMLElement = this.#root): boolean
	{
		const manager = this.getManager();
		const getText = Type.isFunction(this.#options.getText) ? this.#options.getText : getHintHtml;
		const html = getText(node);
		if (!manager || !Type.isStringFilled(html))
		{
			return false;
		}

		if (this.#shown && (this.#shown.node !== node || this.#shown.manager !== manager))
		{
			this.hide();
		}

		manager.show(node, html, node.hasAttribute('data-hint-center'), false);
		this.#shown = { node, manager };

		return true;
	}

	hide(): boolean
	{
		if (!this.#shown)
		{
			return false;
		}

		const { manager } = this.#shown;
		this.#shown = null;
		manager.hide();

		return true;
	}

	isShown(): boolean
	{
		return this.#shown !== null;
	}

	/**
	 * A hint the caller showed another way, by the pointer, belongs to the node: blur and Esc hide it.
	 */
	adopt(node: HTMLElement): void
	{
		const manager = this.getManager();
		if (manager)
		{
			this.#shown = { node, manager };
		}
	}

	/**
	 * The hint is gone by other means, by the pointer leaving: there is nothing to hide.
	 */
	forget(): void
	{
		this.#shown = null;
	}

	destroy(): void
	{
		this.#handlers.forEach(([eventName, handler]) => Event.unbind(this.#root, eventName, handler));
		this.#handlers = [];
		this.hide();
		if (instances.get(this.#root) === this)
		{
			instances.delete(this.#root);
		}
	}

	#listen(eventName: string, handler: (event: Event) => void): void
	{
		const bound = handler.bind(this);
		this.#handlers.push([eventName, bound]);
		Event.bind(this.#root, eventName, bound);
	}

	#initMouse(): void
	{
		this.#ownManager?.init?.(this.#root);
	}

	#getCarrier(target: EventTarget): ?HTMLElement
	{
		if (!Type.isElementNode(target) || !this.#root.contains(target))
		{
			return null;
		}

		const { selector } = this.#options;
		if (!Type.isStringFilled(selector))
		{
			return this.#root;
		}

		const carrier = target.closest(selector);

		return carrier && this.#root.contains(carrier) ? carrier : null;
	}

	#onFocusIn(event: FocusEvent): void
	{
		const carrier = this.#getCarrier(event.target);
		if (!carrier)
		{
			return;
		}

		if (this.#options.focusVisibleOnly && !carrier.matches(':focus-visible'))
		{
			return;
		}

		if (Type.isFunction(this.#options.canShow) && !this.#options.canShow(carrier))
		{
			return;
		}

		this.show(carrier);
	}

	#onFocusOut(event: FocusEvent): void
	{
		if (this.#shown && this.#shown.node.contains(event.target))
		{
			this.hide();
		}
	}

	#onKeyDown(event: KeyboardEvent): void
	{
		if (event.key !== 'Escape' || !this.#shown || !this.#shown.node.contains(event.target))
		{
			return;
		}

		// Only a hidden hint takes Esc away: otherwise it belongs to the slider or the window around.
		if (this.hide())
		{
			if (this.#options.escapePreventsDefault)
			{
				event.preventDefault();
			}

			event.stopPropagation();
		}
	}
}

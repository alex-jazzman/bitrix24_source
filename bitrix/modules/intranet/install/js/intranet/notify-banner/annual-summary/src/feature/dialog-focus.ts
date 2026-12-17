import { Event } from 'main.core';
import { FocusNavigator, FocusTrap, InteractivityChecker } from 'ui.a11y';

export class DialogFocus
{
	#container: HTMLElement;
	#onEscape: () => void;
	#trap: FocusTrap | null = null;
	#initiator: HTMLElement | null = null;

	constructor(container: HTMLElement, onEscape: () => void)
	{
		this.#container = container;
		this.#onEscape = onEscape;
	}

	activate(initiator: HTMLElement | null = FocusNavigator.getActiveElement()): void
	{
		this.deactivate(false);
		this.#initiator = initiator;
		this.#trap = new FocusTrap(this.#container, {
			initialFocus: true,
			forceInitialFocus: true,
			restoreFocus: false,
			isolateOutside: true,
		});
		Event.bind(this.#container, 'keydown', this.#handleKeydown);
		this.#trap.activate();
	}

	deactivate(restore: boolean = true): void
	{
		if (!this.#trap)
		{
			return;
		}

		Event.unbind(this.#container, 'keydown', this.#handleKeydown);
		this.#trap.destroy();
		this.#trap = null;
		if (!restore)
		{
			return;
		}

		if (this.#initiator && InteractivityChecker.isFocusable(this.#initiator))
		{
			FocusNavigator.focusTarget(this.#initiator, { preventScroll: true });
		}
		else
		{
			const fallback = document.body;
			const tabIndex = fallback.getAttribute('tabindex');
			FocusNavigator.focusContainer(fallback, { preventScroll: true });
			if (tabIndex === null)
			{
				fallback.removeAttribute('tabindex');
			}
		}
	}

	#handleKeydown = (event: KeyboardEvent): void => {
		if (event.key === 'Escape')
		{
			event.preventDefault();
			event.stopPropagation();
			this.#onEscape();
		}
		else if (event.key === 'Tab')
		{
			event.preventDefault();
			if (event.shiftKey)
			{
				this.#trap?.focusPrevious({ wrap: true });
			}
			else
			{
				this.#trap?.focusNext({ wrap: true });
			}
		}
	};
}

import { Dom, Event, Loc, Type } from 'main.core';
import { FocusNavigator, InteractivityChecker } from 'ui.a11y';
import { type Balloon, Center, type NotifyOptions, State } from 'ui.notification';
import 'ui.design-tokens.air';

import './error-notification.css';

export class ErrorNotification
{
	readonly #balloon: Balloon;
	readonly #container: HTMLElement;
	readonly #closeButton: HTMLElement;
	readonly #gridContainer: HTMLElement;
	readonly #onClose: (notification: ErrorNotification) => void;
	#returnFocus: HTMLElement | null = null;
	#restoreFocus: boolean = false;
	#hovered: boolean = false;
	#closed: boolean = false;
	#restoringFocus: boolean = false;

	constructor(balloon: Balloon, gridContainer: HTMLElement, onClose: (notification: ErrorNotification) => void)
	{
		this.#balloon = balloon;
		this.#container = balloon.getContainer();
		this.#closeButton = balloon.getCloseButton();
		this.#gridContainer = gridContainer;
		this.#onClose = onClose;
		this.#hovered = this.#container.matches(':hover');
		Dom.attr(this.#closeButton, {
			role: 'button',
			tabindex: '0',
			'aria-label': Loc.getMessage('JS_CORE_WINDOW_CLOSE'),
			'data-testid': 'sign-safe-auto-update-error-close',
		});
		Dom.addClass(this.#closeButton, 'sign-safe-auto-update-error__close');
		Event.bind(this.#closeButton, 'keydown', this.#handleKeyDown);
		Event.bind(this.#closeButton, 'click', this.#handleCloseClick, true);
		Event.bind(this.#container, 'focusin', this.#handleFocusIn);
		Event.bind(this.#container, 'focusout', this.#handleFocusOut);
		Event.bind(this.#container, 'mouseenter', this.#handleMouseEnter);
		Event.bind(this.#container, 'mouseleave', this.#handleMouseLeave);
		balloon.addEvent('onClose', this.#handleClose);
		this.#updateAutoHide();
	}

	dispose(): void
	{
		if (this.#closed)
		{
			return;
		}

		this.#restoreFocus = false;
		// Closing a hidden iframe must not wait for a CSS transition.
		this.#balloon.setState(State.OPENING);
		this.#balloon.close();
	}

	repeat(options: NotifyOptions): void
	{
		const active = this.#container.ownerDocument.activeElement;
		const focused = Type.isElementNode(active) && this.#container.contains(active as HTMLElement);
		// Repeating a category re-renders the balloon in place: the timer has to keep the state of
		// this wrapper, and the close button, re-inserted as the same node, has to keep the focus.
		// The blink would defer that re-render behind a timer of its own: a focus reaching the close
		// button within that window is dropped by the re-insertion with nothing left to restore it,
		// and overlapping repeats leave several such re-renders pending at once. Re-rendering within
		// this call keeps the focus handling here, where the previous state is still known.
		Center.notify({
			...options,
			autoHide: !this.#hovered && !focused,
			blinkOnUpdate: false,
		});
		if (focused && this.#container.ownerDocument.activeElement !== active)
		{
			this.#restoringFocus = true;
			FocusNavigator.restoreFocus(active as HTMLElement, { preventScroll: true });
			this.#restoringFocus = false;
		}

		this.#updateAutoHide();
	}

	#updateAutoHide(): void
	{
		const autoHide = !this.#hovered && !this.#container.contains(this.#container.ownerDocument.activeElement);
		this.#balloon.setAutoHide(autoHide);
		this.#balloon.deactivateAutoHide();
		if (autoHide && this.#balloon.getState() === State.OPEN)
		{
			this.#balloon.activateAutoHide();
		}
	}

	#handleFocusIn = (event: FocusEvent): void => {
		const previous = event.relatedTarget;
		if (!this.#restoringFocus && Type.isElementNode(previous)
			&& !this.#container.contains(previous as HTMLElement))
		{
			this.#returnFocus = previous as HTMLElement;
		}

		this.#updateAutoHide();
	};

	#handleFocusOut = (event: FocusEvent): void => {
		if (!Type.isElementNode(event.relatedTarget) || !this.#container.contains(event.relatedTarget as HTMLElement))
		{
			this.#balloon.setAutoHide(!this.#hovered);
			this.#balloon.deactivateAutoHide();
			if (!this.#hovered && this.#balloon.getState() === State.OPEN)
			{
				this.#balloon.activateAutoHide();
			}
		}
	};

	#handleMouseEnter = (): void => {
		this.#hovered = true;
		this.#updateAutoHide();
	};

	#handleMouseLeave = (): void => {
		this.#hovered = false;
		this.#updateAutoHide();
	};

	#handleKeyDown = (event: KeyboardEvent): void => {
		if (event.key === 'Enter' || event.key === ' ')
		{
			event.preventDefault();
			if (!event.repeat)
			{
				this.#closeButton.click();
			}
		}
	};

	#handleCloseClick = (): void => {
		this.#restoreFocus = this.#container.contains(this.#container.ownerDocument.activeElement);
		Event.bind(this.#container.ownerDocument, 'focusin', this.#handleClosingFocus);
	};

	#handleClosingFocus = (event: FocusEvent): void => {
		if (!this.#container.contains(event.target as HTMLElement))
		{
			this.#restoreFocus = false;
		}
	};

	#handleClose = (): void => {
		this.#closed = true;
		Event.unbind(this.#closeButton, 'keydown', this.#handleKeyDown);
		Event.unbind(this.#closeButton, 'click', this.#handleCloseClick, true);
		Event.unbind(this.#container, 'focusin', this.#handleFocusIn);
		Event.unbind(this.#container, 'focusout', this.#handleFocusOut);
		Event.unbind(this.#container, 'mouseenter', this.#handleMouseEnter);
		Event.unbind(this.#container, 'mouseleave', this.#handleMouseLeave);
		Event.unbind(this.#container.ownerDocument, 'focusin', this.#handleClosingFocus);
		this.#balloon.removeEvent('onClose', this.#handleClose);
		this.#onClose(this);

		if (this.#restoreFocus && FocusNavigator.isFocusLost(this.#container))
		{
			if (this.#returnFocus && InteractivityChecker.isFocusable(this.#returnFocus)
				&& !InteractivityChecker.isDisabled(this.#returnFocus))
			{
				FocusNavigator.restoreFocus(this.#returnFocus, { preventScroll: true });
			}
			else if (InteractivityChecker.isVisible(this.#gridContainer))
			{
				FocusNavigator.focusFirst(this.#gridContainer, {
					preventScroll: true,
					accept: (element) => !InteractivityChecker.isDisabled(element),
				});
			}
		}

		this.#returnFocus = null;
	};
}

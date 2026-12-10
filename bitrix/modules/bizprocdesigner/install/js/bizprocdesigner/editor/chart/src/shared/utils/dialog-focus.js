import { Type } from 'main.core';
import { PopupManager } from 'main.popup';
import { FocusTrap, InteractivityChecker } from 'ui.a11y';

import { findDialogPopup } from './dialog-popup';

const POPUP_SELECTOR = '.popup-window';

export type DialogFocusHold = {
	release(): void,
};

/**
 * Remembers what a dialog is opened from, so the focus goes back there once the dialog is closed.
 * It has to run before the dialog is shown: from then on the focus belongs to the dialog.
 *
 * The focused element is not always worth going back to. A dialog opened from a menu item takes the
 * focus off the item of a menu that closes along with it, and a dialog opened by a shortcut may find
 * the focus nowhere at all. Then the button the dialog is reached by is the one to return to.
 *
 * Answers with the target as it stands at the moment of the call: the element remembered, if it is
 * still in the document and can take the focus, otherwise the first fallback that can, otherwise nothing.
 * Several fallbacks are tried in the order given: a list of selectors joined by a comma would answer
 * with whichever element comes first in the document, an ancestor before its descendant.
 */
export function captureDialogOpener(fallbackSelectors: ?(string | Array<string>)): () => ?HTMLElement
{
	const activeElement = document.activeElement;
	const opener = activeElement instanceof HTMLElement && isWorthReturningTo(activeElement) ? activeElement : null;
	const fallbacks = Type.isArray(fallbackSelectors) ? fallbackSelectors : [fallbackSelectors];

	return (): ?HTMLElement => {
		if (opener !== null && InteractivityChecker.isFocusable(opener))
		{
			return opener;
		}

		for (const selector of fallbacks)
		{
			const fallback = Type.isStringFilled(selector) ? document.querySelector(selector) : null;
			if (fallback instanceof HTMLElement && InteractivityChecker.isFocusable(fallback))
			{
				return fallback;
			}
		}

		return null;
	};
}

/**
 * Keeps Tab inside a dialog of the design system and returns the focus on close, whatever the portal
 * says about focus traps in dialogs.
 *
 * With the setting on, the popup of the dialog has a trap of its own, and it is only told where to
 * return the focus: the popup activates and releases it by itself. With the setting off, the dialog
 * gets a trap with the defaults of the popup, except for the isolation of the outside: the dialogs
 * of the header are not modal, and the scheme under them stays usable by the mouse.
 */
export function holdDialogFocus(content: ?HTMLElement, returnFocusTo: () => ?HTMLElement): DialogFocusHold
{
	const popup = findDialogPopup(content ?? null);
	if (popup === null)
	{
		return { release: () => {} };
	}

	const container = popup.getPopupContainer();
	const restoreFocus = keepFocusInWindowOnTop(container, returnFocusTo);

	const popupTrap = popup.getFocusTrap();
	if (popupTrap !== null)
	{
		popupTrap.setRestoreFocus(restoreFocus);

		return { release: () => {} };
	}

	const ownTrap = new FocusTrap(container, {
		initialFocus: ['[data-autofocus]', 'container'],
		restoreFocus,
	});
	ownTrap.activate();

	let released = false;

	return {
		release: (): void => {
			if (released)
			{
				return;
			}

			released = true;
			ownTrap.deactivate();
			ownTrap.destroy();
		},
	};
}

/**
 * A trap told where to return the focus does not look whether the focus has already left the window,
 * and would take it back from wherever the person has moved it. The focus is returned only when it is
 * still inside the closing window or lost; otherwise it stays where it is.
 *
 * The person may click a field of the scheme, and the dialog closes by the click outside, or may work
 * on the scheme with a non-modal dialog open and close it by Esc: the focus stays on the scheme.
 *
 * A dialog may also open another window just before it closes: "History" asks to confirm the restore
 * of a version and is gone right after. Then the window on top is told where to return the focus on
 * its own close: the element it was opened from belonged to the dialog that has closed.
 */
function keepFocusInWindowOnTop(ownContainer: HTMLElement, returnFocusTo: () => ?HTMLElement): () => ?HTMLElement
{
	return (): ?HTMLElement => {
		const activeElement = document.activeElement;
		if (!isFocusMovedOutside(activeElement, ownContainer))
		{
			return returnFocusTo();
		}

		const windowOnTop = activeElement.closest(POPUP_SELECTOR);
		const popupOnTop = windowOnTop instanceof HTMLElement && Type.isStringFilled(windowOnTop.id)
			? PopupManager.getPopupById(windowOnTop.id)
			: null
		;
		popupOnTop?.getFocusTrap()?.setRestoreFocus(returnFocusTo);

		// The trap focuses what it is given, and the element that has the focus simply keeps it.
		return activeElement;
	};
}

function isFocusMovedOutside(element: ?Element, ownContainer: HTMLElement): boolean
{
	return element instanceof HTMLElement
		&& element !== document.body
		&& element.isConnected
		&& !ownContainer.contains(element)
		&& InteractivityChecker.isFocusable(element)
	;
}

function isWorthReturningTo(element: HTMLElement): boolean
{
	return element !== document.body
		&& element.isConnected
		&& element.closest(POPUP_SELECTOR) === null
	;
}

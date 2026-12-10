import { InteractivityChecker } from 'ui.a11y';

const POPUP_SELECTOR = '.popup-window';

function isDocumentRoot(node: Element): boolean
{
	const doc = node.ownerDocument ?? document;

	return node === doc.body || node === doc.documentElement;
}

export function captureOpener(): HTMLElement | null
{
	const active = document.activeElement;
	if (!(active instanceof HTMLElement) || isDocumentRoot(active))
	{
		return null;
	}

	return active;
}

export function isFocusTarget(node: Element | null | undefined): boolean
{
	if (!(node instanceof HTMLElement) || !node.isConnected || isDocumentRoot(node))
	{
		return false;
	}

	if (node.hasAttribute('disabled') || node.closest('[inert], [aria-hidden="true"]') !== null)
	{
		return false;
	}

	return InteractivityChecker.isVisible(node);
}

function getFocusInOtherPopup(ownContainer: HTMLElement | null): HTMLElement | null
{
	const active = document.activeElement;
	if (!(active instanceof HTMLElement))
	{
		return null;
	}

	const popup = active.closest(POPUP_SELECTOR);
	if (popup === null || (ownContainer !== null && ownContainer.contains(popup)))
	{
		return null;
	}

	return isFocusTarget(active) ? active : null;
}

/**
 * Builds the restoreFocus callback for a focus trap: focus that already moved to another open popup stays
 * there, otherwise the opener, otherwise the fallback target. The body is never returned.
 */
export function makeRestoreFocus(
	opener: HTMLElement | null,
	fallback: () => HTMLElement | null,
	getOwnContainer: () => HTMLElement | null = () => null,
): () => HTMLElement | null
{
	return (): HTMLElement | null => {
		const inOtherPopup = getFocusInOtherPopup(getOwnContainer());
		if (inOtherPopup !== null)
		{
			return inOtherPopup;
		}

		if (isFocusTarget(opener))
		{
			return opener;
		}

		const target = fallback();

		return isFocusTarget(target) ? target : null;
	};
}

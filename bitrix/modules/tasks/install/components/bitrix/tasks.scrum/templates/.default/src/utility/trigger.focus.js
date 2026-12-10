import {Dom, Type} from 'main.core';

export function setTriggerExpanded(trigger: ?HTMLElement, expanded: boolean)
{
	if (!trigger || !trigger.isConnected)
	{
		return;
	}

	Dom.attr(trigger, 'aria-expanded', (expanded ? 'true' : 'false'));
}

export function hasFocusInsidePopups(popups: Array<Object>, doc: Document): boolean
{
	const activeElement = doc.activeElement;

	if (!Type.isElementNode(activeElement))
	{
		return false;
	}

	return popups.some((popup: Object) => popup.getPopupContainer().contains(activeElement));
}

export function restoreFocusToTrigger(trigger: ?HTMLElement, doc: Document, closingContainer: ?HTMLElement = null)
{
	if (!trigger || !trigger.isConnected)
	{
		return;
	}

	const activeElement = doc.activeElement;
	const isFocusLost = (
		!Type.isElementNode(activeElement)
		|| activeElement === doc.body
		|| !activeElement.isConnected
	);
	const isFocusInClosingWindow = (
		Boolean(closingContainer)
		&& Type.isElementNode(activeElement)
		&& closingContainer.contains(activeElement)
	);

	if (isFocusLost || isFocusInClosingWindow)
	{
		trigger.focus({preventScroll: true});
	}
}

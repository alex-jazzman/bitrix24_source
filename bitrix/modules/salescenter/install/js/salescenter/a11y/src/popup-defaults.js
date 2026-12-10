import { Dom, Type } from 'main.core';

function hasAccessibleName(options: Object): boolean
{
	return (
		!Type.isNil(options.titleBar)
		|| Type.isStringFilled(options.ariaLabel)
		|| Type.isStringFilled(options.ariaLabelledBy)
	);
}

function withAccessibleName(options: Object, accessibleName: string): Object
{
	const result = { ...options };

	if (!hasAccessibleName(result) && Type.isStringFilled(accessibleName))
	{
		result.ariaLabel = accessibleName;
	}

	return result;
}

export function withMenuDefaults(options: Object, accessibleName: string): Object
{
	const result = withAccessibleName(options, accessibleName);

	// Menu navigation moves focus into the menu on keyboard open only when the popup has a focus trap,
	// and Menu creates one by default only when the ui.a11y flag is on. Tab still closes the menu.
	if (Type.isNil(result.focusTrap))
	{
		result.focusTrap = { initialFocus: 'container' };
	}

	return result;
}

export function withDialogDefaults(options: Object, accessibleName: string): Object
{
	const result = withAccessibleName(options, accessibleName);

	if (Type.isNil(result.focusTrap))
	{
		result.focusTrap = true;
	}

	if (Type.isNil(result.closeByEsc))
	{
		result.closeByEsc = true;
	}

	return result;
}

function isFocusLostOrInside(container: ?HTMLElement): boolean
{
	const activeElement = document.activeElement;
	if (!activeElement || activeElement === document.body)
	{
		return true;
	}

	return Type.isDomNode(container) && container.contains(activeElement);
}

export function bindMenuButton(button: HTMLElement, menu: Object): void
{
	if (!Type.isElementNode(button) || !menu)
	{
		return;
	}

	Dom.attr(button, 'aria-haspopup', 'menu');
	Dom.attr(button, 'aria-expanded', 'false');

	menu.subscribe('onShow', () => {
		Dom.attr(button, 'aria-expanded', 'true');
	});

	menu.subscribe('onClose', () => {
		Dom.attr(button, 'aria-expanded', 'false');

		if (button.isConnected && isFocusLostOrInside(menu.getMenuContainer?.()))
		{
			button.focus();
		}
	});
}

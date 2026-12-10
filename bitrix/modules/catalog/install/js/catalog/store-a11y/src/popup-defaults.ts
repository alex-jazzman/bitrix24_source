import { Type } from 'main.core';

export type DialogOptions = {
	focusTrap?: unknown,
	closeByEsc?: boolean,
	titleBar?: unknown,
	ariaLabel?: string,
	ariaLabelledBy?: string,
	[key: string]: unknown,
};

export type MenuOptions = {
	ariaLabel?: string,
	ariaLabelledBy?: string,
	[key: string]: unknown,
};

function hasName(options: DialogOptions | MenuOptions): boolean
{
	return Type.isStringFilled(options.ariaLabel) || Type.isStringFilled(options.ariaLabelledBy);
}

/**
 * Accessibility defaults of a main.popup dialog: the focus trap and closing by Esc are explicit,
 * so the behaviour does not depend on the ui.a11y flags; a dialog without a title gets a name.
 */
export function withDialogDefaults<T extends DialogOptions>(options: T, accessibleName: string): T
{
	const result: DialogOptions = { ...options };
	if (Type.isUndefined(result.focusTrap))
	{
		result.focusTrap = true;
	}

	if (Type.isUndefined(result.closeByEsc))
	{
		result.closeByEsc = true;
	}

	if (!result.titleBar && !hasName(result) && Type.isStringFilled(accessibleName))
	{
		result.ariaLabel = accessibleName;
	}

	return result as T;
}

export function withMenuDefaults<T extends MenuOptions>(options: T, accessibleName: string): T
{
	const result: MenuOptions = { ...options };
	if (!hasName(result) && Type.isStringFilled(accessibleName))
	{
		result.ariaLabel = accessibleName;
	}

	return result as T;
}

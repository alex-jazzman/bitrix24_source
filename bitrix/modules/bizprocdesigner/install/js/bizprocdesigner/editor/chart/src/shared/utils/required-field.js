import { Dom, Type } from 'main.core';

export function isRequiredField(field: Object): boolean
{
	return Boolean(field?.property?.Required || field?.property?.RequiredMark);
}

export function hasVisibleFieldLabel(field: Object): boolean
{
	return !field?.property?.Hidden
		&& Type.isStringFilled(field?.property?.Name)
		&& field?.property?.ShowFieldLabel !== false
	;
}

/**
 * The error of a field put on its wrapper while the field waited for its type: once the field is drawn into
 * the wrapper, the invalid state and the link to the message go to the first displayed control inside it,
 * the one a screen reader reaches. The frame stays on the wrapper. Returns the node that holds them now;
 * a wrapper without such an error, or without a control yet, keeps everything.
 */
export function moveFieldErrorToDrawnControl(wrapper: HTMLElement): HTMLElement
{
	if (wrapper.getAttribute('aria-invalid') !== 'true')
	{
		return wrapper;
	}

	const control = [...wrapper.querySelectorAll('input:not([type="hidden"]), textarea, select, button')]
		.find((node: HTMLElement) => getComputedStyle(node).display !== 'none')
	;
	if (!control)
	{
		return wrapper;
	}

	Dom.attr(control, { 'aria-invalid': 'true', 'aria-describedby': wrapper.getAttribute('aria-describedby') });
	Dom.attr(wrapper, { 'aria-invalid': null, 'aria-describedby': null });

	return control;
}

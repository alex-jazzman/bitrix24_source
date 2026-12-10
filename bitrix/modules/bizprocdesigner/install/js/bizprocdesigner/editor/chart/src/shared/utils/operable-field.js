import { Dom, Type } from 'main.core';

/**
 * The public sign `bizproc.fields.select` puts on the control a person operates in a field drawn without
 * named controls of its own: the `combobox` toggle of the dropdown and the add button of the chips. Its value
 * is the name of the field without `[]`.
 */
export const OPERABLE_FIELD_ATTRIBUTE = 'data-bizproc-field-operable';

// Keeps the description the control had before it was tied to the text of an error.
const KEPT_DESCRIPTION_ATTRIBUTE = 'data-bizproc-designer-kept-describedby';

/**
 * The box of the dropdown or of the chips of a list field - the element the frame of an error goes on. Found
 * by the test id of the framework and not by the sign: the chips draw their box before the widget mounts the
 * button that carries the sign.
 */
export function locateFieldBox(scope: ?HTMLElement, fieldName: string): HTMLElement | null
{
	if (!scope || !Type.isStringFilled(fieldName))
	{
		return null;
	}

	const name = CSS.escape(fieldName);

	return scope.querySelector(`[data-testid="bizproc-field-dropdown-${name}"]`)
		?? scope.querySelector(`[data-testid="bizproc-field-chips-${name}"]`)
		?? null;
}

/**
 * The operated control of the field with the given name, or the first one in the scope without a name.
 */
export function locateOperableControl(scope: ?HTMLElement, fieldName: ?string = null): HTMLElement | null
{
	if (!scope)
	{
		return null;
	}

	const selector = Type.isStringFilled(fieldName)
		? `[${OPERABLE_FIELD_ATTRIBUTE}="${CSS.escape(fieldName)}"]`
		: `[${OPERABLE_FIELD_ATTRIBUTE}]`
	;

	return scope.querySelector(selector);
}

export function isOperableControl(element: ?Element): boolean
{
	return Type.isElementNode(element) && element.hasAttribute(OPERABLE_FIELD_ATTRIBUTE);
}

/**
 * Marks the control invalid and adds the id of the text of the error to its own description, as
 * `bizproc.a11y` does in the forms of `sign`.
 */
export function markOperableInvalid(control: HTMLElement, messageId: ?string): void
{
	Dom.attr(control, 'aria-invalid', 'true');
	if (!Type.isStringFilled(messageId))
	{
		return;
	}

	const current = control.getAttribute('aria-describedby');
	if (!control.hasAttribute(KEPT_DESCRIPTION_ATTRIBUTE))
	{
		Dom.attr(control, KEPT_DESCRIPTION_ATTRIBUTE, current ?? '');
	}

	const ids = (current ?? '').split(' ').filter((id) => id !== '');
	if (!ids.includes(messageId))
	{
		ids.push(messageId);
	}

	Dom.attr(control, 'aria-describedby', ids.join(' '));
}

export function clearOperableInvalid(control: HTMLElement): void
{
	Dom.attr(control, 'aria-invalid', null);
	if (!control.hasAttribute(KEPT_DESCRIPTION_ATTRIBUTE))
	{
		return;
	}

	const kept = control.getAttribute(KEPT_DESCRIPTION_ATTRIBUTE);
	Dom.attr(control, {
		'aria-describedby': kept === '' ? null : kept,
		[KEPT_DESCRIPTION_ATTRIBUTE]: null,
	});
}

/**
 * Whether the event is announced by the field: the dropdown raises it on its hidden input under the name of
 * the field, the chips on the root of the field around their box.
 */
export function isFieldEvent(event: Event, box: HTMLElement, fieldName: string): boolean
{
	const target = event.target;
	if (!Type.isElementNode(target))
	{
		return false;
	}

	return target.name === fieldName || target.name === `${fieldName}[]` || target.contains(box);
}

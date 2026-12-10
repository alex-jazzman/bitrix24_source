import { Dom, Tag, Text } from 'main.core';

/**
 * Locks the <select> of a ui.form-elements.view Selector shown as disabled (isFieldDisabled): Selector
 * only adds a class and cancels mousedown, so the keyboard could still focus the field and change
 * the value. The native disabled state takes the field out of the Tab order, blocks the keyboard
 * and is announced by screen readers.
 *
 * A disabled control is not submitted, while the save of the settings still reads the value,
 * so a hidden input with the same name carries the current one.
 */
export function lockSelectorKeepingValue(selector: Object): void
{
	const select = selector.getInputNode();
	if (!select || select.disabled)
	{
		return;
	}

	const hiddenInput = Tag.render`
		<input type="hidden" name="${Text.encode(select.name)}" value="${Text.encode(select.value)}">
	`;
	// The wrapper of the field is built once and reused by render().
	Dom.append(hiddenInput, selector.getSelector());
	select.disabled = true;
}

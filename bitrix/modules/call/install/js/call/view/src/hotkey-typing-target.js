import { Type } from 'main.core';

// an input of these types takes no text; any other type, a future one included, is a field
const NON_TEXT_INPUT_TYPES = new Set(['button', 'submit', 'reset', 'checkbox', 'radio', 'image', 'file']);

/**
 * Whether a key event was typed into a field, where the combinations of the call window belong to the
 * field: Ctrl+Shift+V pastes without formatting, a select picks an option by the letters typed into it.
 * The same rule as the text entry check of call.lib.push-to-talk, plus the select.
 */
export function isHotKeyTypingTarget(event: KeyboardEvent): boolean
{
	// an event that crossed a shadow boundary arrives retargeted to the host, whose tag says nothing
	// about the element the focus is actually on
	const target = event.composedPath()[0] ?? event.target;
	if (!Type.isElementNode(target))
	{
		return false;
	}

	if (target.isContentEditable || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
	{
		return true;
	}

	return target.tagName === 'INPUT' && !NON_TEXT_INPUT_TYPES.has(target.type);
}

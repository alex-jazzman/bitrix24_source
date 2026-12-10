import { Dom, Event, Text, Type } from 'main.core';
import { Hint } from 'ui.hint';

import './style.css';

export function renderFieldHint(field: Object): ?HTMLElement
{
	const hint = field.property?.Hint;
	if (!Type.isStringFilled(hint))
	{
		return null;
	}

	const node = Hint.createNode(hint);
	Dom.addClass(node, 'node-settings-edit-caption-hint');
	Dom.attr(node, {
		tabindex: 0,
		role: 'img',
		'aria-label': hint,
		'data-testid': 'bizproc-node-settings-field-hint',
	});
	Event.bind(node, 'focus', () => Hint.show(node, Text.encode(hint), false));
	Event.bind(node, 'blur', () => Hint.hide(node));

	return node;
}

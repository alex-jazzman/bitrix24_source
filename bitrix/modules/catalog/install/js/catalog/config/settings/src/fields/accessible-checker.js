import { Type } from 'main.core';

/**
 * Turns on the keyboard mode of the switcher that a Checker renders: role="switch", a tab stop,
 * aria-checked and toggling by Space and Enter. Checker creates its switcher without it.
 *
 * Switcher.init() on the node it already rendered keeps that node, its children and the hidden
 * input, but resets the handlers, the input name and the state to the options: they are passed
 * back unchanged, so the submitted value and the events of the field stay the same.
 */
export function makeCheckerAccessible<T: Object>(checker: T): T
{
	const switcher = checker.switcher;
	// The label of the field is its visible title: it names the switch.
	const name = checker.getLabel();
	if (!switcher || !Type.isStringFilled(name))
	{
		return checker;
	}

	switcher.init({
		node: switcher.getNode(),
		attributeName: switcher.getAttributeName(),
		handlers: switcher.handlers,
		inputName: switcher.getInputName(),
		checked: switcher.isChecked(),
		disabled: switcher.isDisabled(),
		accessible: true,
		ariaLabel: name,
	});

	return checker;
}

import { Runtime } from 'main.core';

/**
 * Clones an element for a visual copy (the dragged ghost or the drop preview).
 * A checked radio button unchecks the other buttons of its group once it is connected to the document,
 * so the copies of radio buttons are taken out of their groups to keep the original selection.
 */
export function cloneElement<T extends HTMLElement>(element: T): T
{
	const clone = Runtime.clone(element) as T;
	const radios = clone.matches('input[type="radio"][name]')
		? [clone]
		: [...clone.querySelectorAll('input[type="radio"][name]')];

	radios.forEach((radio: Element) => {
		radio.removeAttribute('name');
	});

	return clone;
}

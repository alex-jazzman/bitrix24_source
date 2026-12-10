import { type Directive } from 'ui.vue3';

export type ButtonAria = { [name: string]: string | boolean | null };

/**
 * ui.vue3.components.button renders its button itself and passes no attributes to it, so the state
 * of a button that toggles or opens a popup is written onto the button inside the element; null takes
 * an attribute away.
 */
function apply(element: HTMLElement, aria: ButtonAria): void
{
	const button = element.querySelector('.ui-btn');
	if (!button)
	{
		return;
	}

	for (const [name, value] of Object.entries(aria))
	{
		if (value === null)
		{
			button.removeAttribute(name);
		}
		else
		{
			button.setAttribute(name, String(value));
		}
	}
}

export const vButtonAria: Directive<HTMLElement, ButtonAria> = {
	mounted(element: HTMLElement, { value }): void
	{
		apply(element, value);
	},
	updated(element: HTMLElement, { value }): void
	{
		apply(element, value);
	},
};

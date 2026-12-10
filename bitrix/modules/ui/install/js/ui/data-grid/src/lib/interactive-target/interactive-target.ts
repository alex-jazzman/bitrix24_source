/**
 * What a user clicks to do something rather than to point at the row or the header: links, controls of a form,
 * widgets by their roles, and the editors and menus of the grid. A click on any of them is its own, it neither
 * selects the row nor toggles the group.
 */
const INTERACTIVE_SELECTOR = [
	'a[href]',
	'button',
	'input',
	'select',
	'textarea',
	'label',
	'summary',
	'[contenteditable="true"]',
	...['button', 'link', 'checkbox', 'switch', 'radio', 'menu', 'menuitem', 'menuitemcheckbox', 'menuitemradio',
		'option', 'tab', 'slider', 'spinbutton', 'combobox', 'textbox', 'listbox'].map((role: string): string => {
		return `[role="${role}"]`;
	}),
	'.ui-data-grid-cell-editor',
	'.ui-data-grid-row-menu',
].join(', ');

/**
 * The click went to something interactive in the boundary, the row or the header it came to, not to one the whole
 * grid stands in. The target may be gone from the page by the click, as an editor closed on the press: it counts.
 */
export function isInteractiveTarget(target: EventTarget | null, boundary: Element): boolean
{
	const element = target instanceof Element ? target.closest(INTERACTIVE_SELECTOR) : null;

	return element !== null && !element.contains(boundary);
}

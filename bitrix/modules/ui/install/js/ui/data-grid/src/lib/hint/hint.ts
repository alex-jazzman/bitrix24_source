/** Long enough for the cursor to cross the rows without raising a hint on every cell it passes. */
// A collapsed ui.buttons button raises a hint of its text at once unless an ancestor carries one of
// its own: the empty data-ui-tooltip beside v-b-tooltip says so and raises nothing by itself.
export const HINT_DELAY = 500;
const HINT_MAX_WIDTH = 280;
// The text of a hint of markup: the elements a word ends at and the ones with no text to read.
const TEXT_BREAKS = 'br, p, div, li';
const NO_TEXT = 'script, style, template';

/**
 * What vHint shows, or nothing; the same shape suits the v-b-tooltip directive of ui.system. With html the content
 * is markup and is shown as markup: only markup the code itself vouches for goes there.
 */
export type HintValue = {
	content: string,
	position: 'top' | 'bottom',
	showDelay: number,
	maxWidth: number,
	html?: boolean,
} | '';

/**
 * A hint of the grid: a short text shown after a pause. The full wording with the value
 * belongs to the aria-label of the element, the hint only names the action.
 */
export function hint(content: string, position: 'top' | 'bottom' = 'top'): HintValue
{
	if (!content)
	{
		return '';
	}

	return { content, position, showDelay: HINT_DELAY, maxWidth: HINT_MAX_WIDTH };
}

/**
 * The text of markup, as a screen reader is to read it: the markup is parsed in a template, whose content is inert,
 * so nothing of it is fetched or run.
 */
export function getMarkupText(markup: string): string
{
	const template = document.createElement('template');
	template.innerHTML = markup;
	template.content.querySelectorAll(NO_TEXT).forEach((element: Element): void => element.remove());
	template.content.querySelectorAll(TEXT_BREAKS).forEach((element: Element): void => element.after(' '));

	return (template.content.textContent ?? '').replaceAll(/\s+/g, ' ').trim();
}

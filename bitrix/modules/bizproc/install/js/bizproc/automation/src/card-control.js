import { Dom, Loc, Tag } from 'main.core';

const CARD_CONTROL_SELECTOR = 'button[data-role]';

const savedTabIndexes = new WeakMap();

/**
 * TPL-01: a control of a robot, trigger or external template card is a native button that carries
 * a stable role and an accessible name built from a localization phrase.
 *
 * `content` is markup — pass a localization phrase or already encoded text.
 * `ariaLabel` and `title` are written as attributes, so they need no encoding.
 *
 * `isDisabled` marks a control the user has no rights for: it stays focusable and still answers
 * with a hint telling why, which `disabled` would take away together with the tab stop.
 */
export function createCardControlButton(params: {
	role: string,
	className: string,
	ariaLabel: ?string,
	content?: string,
	title?: string,
	isDisabled?: boolean,
}): HTMLElement
{
	const button = Tag.render`
		<button
			type="button"
			class="${params.className}"
			data-role="${params.role}"
		>${params.content ?? ''}</button>
	`;

	if (params.ariaLabel)
	{
		Dom.attr(button, 'aria-label', params.ariaLabel);
	}

	if (params.title)
	{
		Dom.attr(button, 'title', params.title);
	}

	if (params.isDisabled)
	{
		Dom.attr(button, 'aria-disabled', 'true');
	}

	return button;
}

/**
 * The name of a card control always includes the card title, so it is never written
 * into the markup as text. Falls back to the bare title when the phrase is missing.
 */
export function getCardControlAriaLabel(messageId: string, title: string, replacements: ?Object): string
{
	return Loc.getMessage(messageId, { '#TITLE#': title, ...replacements }) || title;
}

/**
 * In manage mode a card control gives its click up to the card, which toggles the selection,
 * so for the keyboard it is a stop that repeats what the selection checkbox already does.
 * The own tabindex of a control is saved to be given back exactly as it was.
 */
export function removeCardControlsFromTabOrder(cardNode: ?HTMLElement): void
{
	getCardControls(cardNode).forEach((control) => {
		if (!savedTabIndexes.has(control))
		{
			savedTabIndexes.set(control, control.getAttribute('tabindex'));
		}

		Dom.attr(control, 'tabindex', '-1');
	});
}

export function restoreCardControlsTabOrder(cardNode: ?HTMLElement): void
{
	getCardControls(cardNode).forEach((control) => {
		if (savedTabIndexes.has(control))
		{
			Dom.attr(control, 'tabindex', savedTabIndexes.get(control));
			savedTabIndexes.delete(control);
		}
	});
}

function getCardControls(cardNode: ?HTMLElement): HTMLElement[]
{
	return cardNode ? [...cardNode.querySelectorAll(CARD_CONTROL_SELECTOR)] : [];
}

import { Dom } from 'main.core';
import { Icon, Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { Reaction } from 'ui.reaction.item';
import 'ui.icon-set.outline';

import './css/opponent-reaction.css';

const TITLE_SELECTOR = '.ui-popup-menu-item-title';
const TITLE_HEART_CLASS = 'bx-im-menu-message-audience-title-heart';

const REACTION_SIZE = 18;
const HEART_SIZE = 12;

export function buildOpponentReactionEmoji(reaction: string): HTMLElement
{
	return new Reaction({ name: reaction, size: REACTION_SIZE }).render();
}

// A menu item has no leading icon slot of its own, so the heart is put into the already rendered
// title - the same way the title skeleton is.
export function setOpponentReactionHeart(rowElement: HTMLElement, isVisible: boolean): void
{
	const titleElement = rowElement.querySelector(TITLE_SELECTOR);
	if (!titleElement)
	{
		return;
	}

	const heartElement = titleElement.querySelector(`.${TITLE_HEART_CLASS}`);
	if (!isVisible)
	{
		heartElement?.remove();

		return;
	}

	if (heartElement)
	{
		return;
	}

	const heart = new Icon({
		icon: OutlineIcons.HEART,
		size: HEART_SIZE,
		color: 'var(--ui-color-base-4)',
	}).render();
	Dom.addClass(heart, TITLE_HEART_CLASS);
	heart.setAttribute('aria-hidden', 'true');
	titleElement.prepend(heart);
}

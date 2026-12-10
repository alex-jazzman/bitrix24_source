import { Dom, Type } from 'main.core';
import { Line } from 'ui.system.skeleton';

import './css/audience-title-skeleton.css';

const TITLE_SELECTOR = '.ui-popup-menu-item-title';
const TITLE_SKELETON_CLASS = 'bx-im-menu-message-audience-title-skeleton';
const TITLE_SKELETON_LINE_CLASS = 'bx-im-menu-message-audience-title-skeleton__line';

const SKELETON_WIDTH = 72;
const SKELETON_HEIGHT = 10;
const SKELETON_RADIUS = 5;

export function setMessageAudienceTitleSkeleton(
	rowElement: HTMLElement,
	isPending: boolean,
	lineWidth: ?number = null,
): void
{
	const titleElement = rowElement.querySelector(TITLE_SELECTOR);
	if (!titleElement)
	{
		return;
	}

	const skeletonElement = titleElement.querySelector(`.${TITLE_SKELETON_LINE_CLASS}`);
	Dom.toggleClass(titleElement, TITLE_SKELETON_CLASS, isPending);

	if (!isPending)
	{
		skeletonElement?.remove();

		return;
	}

	if (skeletonElement)
	{
		return;
	}

	// The line stands in for the text that is on its way, so it is as wide as the reserved place.
	const width = Type.isNumber(lineWidth) && lineWidth > 0 ? lineWidth : SKELETON_WIDTH;
	const skeleton = Line(width, SKELETON_HEIGHT, SKELETON_RADIUS);
	Dom.addClass(skeleton, TITLE_SKELETON_LINE_CLASS);
	skeleton.setAttribute('aria-hidden', 'true');
	titleElement.append(skeleton);
}

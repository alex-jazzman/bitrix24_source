import { Dom, Tag } from 'main.core';

import './css/audience-title-reservation.css';

const TITLE_TEXT_SELECTOR = '.ui-popup-menu-item-title-text';
const MEASURE_CLASS = 'bx-im-menu-message-audience-title-measure';

const DIGITS = '0123456789';

// The row has to hold the width of its final text from its very first frame: the read date arrives
// a fraction of a second later, and a menu that resizes under the cursor is what gets misclicked.
// The reservation stays after the swap as well - the real date may turn out shorter than reserved.
export function reserveMessageAudienceTitleWidth(rowElement: HTMLElement, candidates: string[]): ?number
{
	const titleTextElement = rowElement.querySelector(TITLE_TEXT_SELECTOR);
	if (!titleTextElement || candidates.length === 0)
	{
		return null;
	}

	const measureElement = Tag.render`<span class="${MEASURE_CLASS}"></span>`;
	titleTextElement.append(measureElement);

	const measure = (text: string): number => {
		measureElement.textContent = text;

		return measureElement.getBoundingClientRect().width;
	};

	const widestDigit = getWidestDigit(measure);
	const measuredWidth = candidates.reduce((maxWidth: number, candidate: string) => {
		return Math.max(maxWidth, measure(candidate.replaceAll(/\d/g, widestDigit)));
	}, 0);

	measureElement.remove();

	if (measuredWidth <= 0)
	{
		return null;
	}

	const reservedWidth = Math.ceil(measuredWidth);
	Dom.style(titleTextElement, 'min-width', `${reservedWidth}px`);

	return reservedWidth;
}

// Digits of the interface font are not of equal width, and the exact read time is still unknown:
// a sample measured as 11:11 would reserve less than the 10:00 that actually arrives.
function getWidestDigit(measure: (text: string) => number): string
{
	return [...DIGITS]
		.map((digit: string) => ({ digit, width: measure(digit) }))
		.reduce((widest, current) => (current.width > widest.width ? current : widest))
		.digit;
}

import { Dom, Tag } from 'main.core';

import { resolveLabelColor } from './label-color';

import './css/color-indicator.css';

/**
 * The one indicator every surface showing a label draws next to its name. Decorative on purpose:
 * the name stays in place, so the color never becomes the only thing telling labels apart.
 */
export function renderColorIndicator(code: string): HTMLElement
{
	const indicator = Tag.render`<span class="mail-label-color-indicator" aria-hidden="true"></span>`;
	Dom.style(indicator, 'background-color', resolveLabelColor(code));

	return indicator;
}

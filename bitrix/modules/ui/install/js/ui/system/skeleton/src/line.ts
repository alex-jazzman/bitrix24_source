import { Tag } from 'main.core';

import './style.css';

export const Line = (width?: number | null, height?: number | null, radius?: number | null): HTMLElement => {
	const style = Object.entries({ width, height, radius })
		.map(([prop, value]) => (value ? `--${prop}: ${value}px;` : ''))
	;

	return Tag.render`<div class="ui-skeleton" style="${style.join('')}"></div>`;
};

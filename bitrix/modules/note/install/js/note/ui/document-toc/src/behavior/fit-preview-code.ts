import { Dom } from 'main.core';

import { type FitBlock } from './fit-preview-block';

/**
 * The code the editor drew; the returned function shows as many of its lines as fit into the room it is given, whole
 * lines only, or tells that not even one does.
 */
export function fitPreviewCode(holder: HTMLElement): FitBlock | null
{
	const code = holder.querySelector('pre > code');
	if (!(code instanceof HTMLElement))
	{
		return null;
	}

	// The frame of the code around its lines: what the lines leave of the room.
	const frame = holder.offsetHeight - code.offsetHeight;
	const lineHeight = Number.parseFloat(getComputedStyle(code).lineHeight);
	if (Number.isNaN(lineHeight) || lineHeight <= 0)
	{
		return null;
	}

	const lines = Math.round(code.offsetHeight / lineHeight);

	return (room: number): boolean => {
		const shown = Math.min(lines, Math.floor((room - frame) / lineHeight));
		if (shown < 1)
		{
			return false;
		}

		Dom.style(code, 'height', `${shown * lineHeight}px`);

		return true;
	};
}

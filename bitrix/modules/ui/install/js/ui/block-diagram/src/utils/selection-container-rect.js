import { Type } from 'main.core';

import { type SelectionBounds } from '../composables/group-selection-bounds';
import { type Rect } from '../types';

export type PaddingConfig = {
	top: number,
	right: number,
	bottom: number,
	left: number,
};

export type ContainerMinSize = {
	width: number,
	height: number,
};

export function normalizeSelectionPadding(padding: number | PaddingConfig): PaddingConfig
{
	if (Type.isNumber(padding))
	{
		return { top: padding, right: padding, bottom: padding, left: padding };
	}

	return {
		top: padding.top,
		right: padding.right,
		bottom: padding.bottom,
		left: padding.left,
	};
}

function toMinSide(value: number): number
{
	return Number.isFinite(value) && value > 0 ? value : 0;
}

// A side shorter than the minimum grows on both ends, so the selection stays in the middle.
function growAroundCenter(start: number, length: number, minLength: number): [number, number]
{
	if (length >= minLength)
	{
		return [start, length];
	}

	return [start - (minLength - length) / 2, minLength];
}

export function getSelectionContainerRect(
	bounds: SelectionBounds | null,
	padding: number | PaddingConfig,
	minSize: ContainerMinSize,
): Rect | null
{
	if (bounds === null)
	{
		return null;
	}

	const { top, right, bottom, left } = normalizeSelectionPadding(padding);
	const [x, width] = growAroundCenter(
		bounds.minX - left,
		bounds.maxX - bounds.minX + left + right,
		toMinSide(minSize?.width),
	);
	const [y, height] = growAroundCenter(
		bounds.minY - top,
		bounds.maxY - bounds.minY + top + bottom,
		toMinSide(minSize?.height),
	);

	return { x, y, width, height };
}

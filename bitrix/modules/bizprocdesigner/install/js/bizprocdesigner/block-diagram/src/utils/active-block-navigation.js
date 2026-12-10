import { Type } from 'main.core';
import { toValue } from 'ui.vue3';

import { getUsablePosition } from './block-geometry';
import { type DiagramBlock, type DiagramBlockId, type Point } from '../types';

export type ActiveBlockDirection = 'up' | 'down' | 'left' | 'right';
export type ActiveBlockEdge = 'first' | 'last';

const CROSS_OFFSET_WEIGHT = 2;

// An empty value is a missing size, not a zero one.
function toSize(value: any): number
{
	return Type.isNumber(value) || Type.isStringFilled(value) ? Number(value) : Number.NaN;
}

export function getBlockCenter(block: DiagramBlock): Point | null
{
	const position = getUsablePosition(block);
	const dimensions = toValue(block)?.dimensions;

	if (position === null || !Type.isObjectLike(dimensions))
	{
		return null;
	}

	const width = toSize(dimensions.width);
	const height = toSize(dimensions.height);

	if (!Number.isFinite(width) || !Number.isFinite(height))
	{
		return null;
	}

	return {
		x: position.x + width / 2,
		y: position.y + height / 2,
	};
}

function getOffsets(center: Point, origin: Point, direction: ActiveBlockDirection): { axis: number, cross: number }
{
	switch (direction)
	{
		case 'up':
			return { axis: origin.y - center.y, cross: Math.abs(center.x - origin.x) };
		case 'down':
			return { axis: center.y - origin.y, cross: Math.abs(center.x - origin.x) };
		case 'left':
			return { axis: origin.x - center.x, cross: Math.abs(center.y - origin.y) };
		case 'right':
			return { axis: center.x - origin.x, cross: Math.abs(center.y - origin.y) };
		default:
			return { axis: 0, cross: 0 };
	}
}

export function findNearestBlock(
	blocks: Array<DiagramBlock>,
	origin: Point,
	direction: ActiveBlockDirection,
	excludeId: DiagramBlockId | null,
): DiagramBlock | null
{
	let nearest = null;
	let nearestScore = Infinity;
	let nearestCross = Infinity;

	blocks.forEach((block) => {
		if (excludeId !== null && toValue(block)?.id === excludeId)
		{
			return;
		}

		const center = getBlockCenter(block);
		if (center === null)
		{
			return;
		}

		const { axis, cross } = getOffsets(center, origin, direction);
		if (axis <= 0)
		{
			return;
		}

		// Blocks are visited in model order, so a strict comparison keeps the earlier one on a full tie.
		const score = axis + CROSS_OFFSET_WEIGHT * cross;
		if (score < nearestScore || (score === nearestScore && cross < nearestCross))
		{
			nearest = block;
			nearestScore = score;
			nearestCross = cross;
		}
	});

	return nearest;
}

export function findEdgeBlock(blocks: Array<DiagramBlock>, edge: ActiveBlockEdge): DiagramBlock | null
{
	const sign = edge === 'last' ? -1 : 1;
	let found = null;
	let foundCenter = null;

	blocks.forEach((block) => {
		const center = getBlockCenter(block);
		if (center === null)
		{
			return;
		}

		const isBetter = (
			foundCenter === null
			|| sign * (center.y - foundCenter.y) < 0
			|| (center.y === foundCenter.y && sign * (center.x - foundCenter.x) < 0)
			// On a full tie the later index is the maximum, the earlier one stays the minimum.
			|| (edge === 'last' && center.y === foundCenter.y && center.x === foundCenter.x)
		);

		if (isBetter)
		{
			found = block;
			foundCenter = center;
		}
	});

	return found;
}

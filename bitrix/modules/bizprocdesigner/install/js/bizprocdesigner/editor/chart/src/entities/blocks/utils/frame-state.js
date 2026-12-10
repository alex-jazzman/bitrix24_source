import { Type } from 'main.core';

export const FRAME_DEFAULT_Z_ORDER = -1;
export const FRAME_Z_ORDER_LIMIT = 64;

export type FrameExpandedSize = {
	width: number,
	height: number,
};

export type FrameState = {
	collapsed: boolean,
	zOrder: number,
	expandedSize: FrameExpandedSize | null,
	collapsedMembers: string[],
};

// The same normalization as FrameData on the server: a node saved before these keys existed, or
// carrying garbage, reads as an expanded frame below the nodes.
export function readFrameState(node: ?{ [key: string]: any }): FrameState
{
	return {
		collapsed: node?.frameCollapsed === true,
		zOrder: normalizeZOrder(node?.frameZOrder),
		expandedSize: normalizeExpandedSize(node?.frameExpandedSize),
		collapsedMembers: normalizeCollapsedMembers(node?.frameCollapsedMembers),
	};
}

function normalizeZOrder(value: any): number
{
	if (!Number.isInteger(value) || value === 0 || Math.abs(value) > FRAME_Z_ORDER_LIMIT)
	{
		return FRAME_DEFAULT_Z_ORDER;
	}

	return value;
}

function normalizeExpandedSize(value: any): FrameExpandedSize | null
{
	if (!Type.isPlainObject(value))
	{
		return null;
	}

	const { width, height } = value;
	if (!isPositiveNumber(width) || !isPositiveNumber(height))
	{
		return null;
	}

	return { width, height };
}

function isPositiveNumber(value: any): boolean
{
	return Type.isNumber(value) && Number.isFinite(value) && value > 0;
}

function normalizeCollapsedMembers(value: any): string[]
{
	if (!Type.isArray(value))
	{
		return [];
	}

	return value.filter((member: any): boolean => Type.isStringFilled(member));
}

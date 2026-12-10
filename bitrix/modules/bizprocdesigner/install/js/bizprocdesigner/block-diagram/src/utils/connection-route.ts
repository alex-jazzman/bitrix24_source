import { Type } from 'main.core';
import { PORT_POSITION } from '../constants';
import {
	BEZIER_DIR,
	distance,
	getBeziePath,
	getSmoothStepPath,
} from './diagram';

const MIN_DISTANCE_DISPLAY_BEZIER_LINE = 100;
const PORT_POSITIONS = Object.values(PORT_POSITION);

function isFiniteNumber(value)
{
	return Number.isFinite(value);
}

function resolvePortPosition(options)
{
	const {
		connectionId,
		blockId,
		portId,
		portsRectMap,
		connectionsOffsetMap,
		bendOffset,
	} = options;
	const portRect = portsRectMap?.[blockId]?.[portId];

	if (portRect === null || typeof portRect !== 'object')
	{
		return null;
	}

	const {
		x,
		y,
		width,
		height,
		position,
		firstSegmentSize,
		secondSegmentSize,
		secondSegmentSizeWithoutOffset,
	} = portRect;

	if (
		!PORT_POSITIONS.includes(position)
		|| ![x, y, width, height].every(isFiniteNumber)
	)
	{
		return null;
	}

	const portOffsets = connectionsOffsetMap?.[blockId]?.[portId] ?? {};
	const hasManyConnections = Object.keys(portOffsets).length > 1;
	const {
		firstSegmentSize: connectionFirstSegmentSize = 0,
		secondSegmentOrder = 0,
	} = portOffsets?.[connectionId] ?? {};
	const resolvedFirstSegmentSize = hasManyConnections
		? connectionFirstSegmentSize
		: firstSegmentSize;
	const resolvedSecondSegmentSize = hasManyConnections
		? secondSegmentSizeWithoutOffset + (bendOffset * secondSegmentOrder)
		: secondSegmentSize;
	const centerX = x + (width / 2);
	const centerY = y + (height / 2);

	if (
		!isFiniteNumber(resolvedFirstSegmentSize)
		|| !isFiniteNumber(resolvedSecondSegmentSize)
		|| !isFiniteNumber(centerX)
		|| !isFiniteNumber(centerY)
	)
	{
		return null;
	}

	return {
		x: centerX,
		y: centerY,
		position,
		firstSegmentSize: resolvedFirstSegmentSize,
		secondSegmentSize: resolvedSecondSegmentSize,
	};
}

function isUsableProxyRect(rect)
{
	return Type.isObjectLike(rect)
		&& [rect.x, rect.y, rect.width, rect.height].every((value) => isFiniteNumber(value))
		&& rect.width >= 0
		&& rect.height >= 0;
}

function isUsableProxyEnd(hasProxy, rect)
{
	return !hasProxy || isUsableProxyRect(rect);
}

function isMissingEnd(hasProxy, port)
{
	return !hasProxy && port === null;
}

function getRectCenter(rect)
{
	return {
		x: rect.x + (rect.width / 2),
		y: rect.y + (rect.height / 2),
	};
}

const OPPOSITE_POSITION = {
	[PORT_POSITION.LEFT]: PORT_POSITION.RIGHT,
	[PORT_POSITION.RIGHT]: PORT_POSITION.LEFT,
	[PORT_POSITION.TOP]: PORT_POSITION.BOTTOM,
	[PORT_POSITION.BOTTOM]: PORT_POSITION.TOP,
};

// The side of a proxy the ray from its middle towards a point crosses, compared against the
// proportions of the rect.
function getFacingPosition(rect, towards)
{
	const center = getRectCenter(rect);
	const deltaX = towards.x - center.x;
	const deltaY = towards.y - center.y;

	if (Math.abs(deltaX) * rect.height >= Math.abs(deltaY) * rect.width)
	{
		return deltaX >= 0 ? PORT_POSITION.RIGHT : PORT_POSITION.LEFT;
	}

	return deltaY >= 0 ? PORT_POSITION.BOTTOM : PORT_POSITION.TOP;
}

// The side of a plate facing another plate. Plates standing apart face each other across the wider of
// the two gaps, so a plate beside another one is left through its side and not through its top; plates
// that touch or overlap fall back to the direction of the other plate's middle.
function getFacingPositionAcross(rect, otherRect)
{
	const gapX = Math.max(otherRect.x - (rect.x + rect.width), rect.x - (otherRect.x + otherRect.width));
	const gapY = Math.max(otherRect.y - (rect.y + rect.height), rect.y - (otherRect.y + otherRect.height));

	if (gapX <= 0 && gapY <= 0)
	{
		return getFacingPosition(rect, getRectCenter(otherRect));
	}

	if (gapX >= gapY)
	{
		return otherRect.x >= rect.x ? PORT_POSITION.RIGHT : PORT_POSITION.LEFT;
	}

	return otherRect.y >= rect.y ? PORT_POSITION.BOTTOM : PORT_POSITION.TOP;
}

// The end of a connection hidden behind a proxy stands in the middle of one proxy side and faces
// out of it, the way a port would. A proxy has no ports, so the first leg is the plain connection
// offset, and the line goes on to the other end without a detour of its own.
function resolveProxyPortPosition(rect, position, offset)
{
	const center = getRectCenter(rect);
	const firstSegmentSize = isFiniteNumber(offset) ? offset : 0;

	if (isHorizontalPosition(position))
	{
		return {
			x: position === PORT_POSITION.RIGHT ? rect.x + rect.width : rect.x,
			y: center.y,
			position,
			firstSegmentSize,
			secondSegmentSize: 0,
		};
	}

	return {
		x: center.x,
		y: position === PORT_POSITION.BOTTOM ? rect.y + rect.height : rect.y,
		position,
		firstSegmentSize,
		secondSegmentSize: 0,
	};
}

// How far the other end lies beyond the given side of a plate, along the axis of that side.
function getSideGap(rect, position, otherX, otherY)
{
	switch (position)
	{
		case PORT_POSITION.RIGHT:
			return otherX - (rect.x + rect.width);
		case PORT_POSITION.LEFT:
			return rect.x - otherX;
		case PORT_POSITION.BOTTOM:
			return otherY - (rect.y + rect.height);
		default:
			return rect.y - otherY;
	}
}

// The first leg may not be longer than a third of the gap left between two plates: two legs of the full
// offset in a narrow gap cross each other, and the line then sticks out of the plates it joins. Legs of
// exactly half of the gap meet in the middle, and the line turns back along itself. A port keeps its
// own bend, so only a connection between two plates is fitted.
function fitOffset(offset, gap)
{
	return isFiniteNumber(offset) && gap > 0 ? Math.min(offset, gap / 3) : offset;
}

// The route is built for ends facing each other along one axis only. So a proxy facing a real port
// takes the side opposite to that port - the side of the plate the connection arrives at - and two
// proxies face each other across the gap between the plates.
function resolveProxyEnds(sourcePort, targetPort, sourceProxyRect, targetProxyRect, offset)
{
	let sourcePosition = sourcePort?.position ?? null;
	let targetPosition = targetPort?.position ?? null;
	let sourceOffset = offset;
	let targetOffset = offset;

	if (sourceProxyRect !== null && targetProxyRect !== null)
	{
		sourcePosition = getFacingPositionAcross(sourceProxyRect, targetProxyRect);
		targetPosition = OPPOSITE_POSITION[sourcePosition];

		const sourceTouch = getSideGap(
			sourceProxyRect,
			sourcePosition,
			sourcePosition === PORT_POSITION.RIGHT ? targetProxyRect.x : targetProxyRect.x + targetProxyRect.width,
			sourcePosition === PORT_POSITION.BOTTOM ? targetProxyRect.y : targetProxyRect.y + targetProxyRect.height,
		);
		sourceOffset = fitOffset(offset, sourceTouch);
		targetOffset = sourceOffset;
	}
	else if (targetProxyRect === null)
	{
		sourcePosition = OPPOSITE_POSITION[targetPosition];
	}
	else
	{
		targetPosition = OPPOSITE_POSITION[sourcePosition];
	}

	return {
		sourcePort: sourceProxyRect === null
			? sourcePort
			: resolveProxyPortPosition(sourceProxyRect, sourcePosition, sourceOffset),
		targetPort: targetProxyRect === null
			? targetPort
			: resolveProxyPortPosition(targetProxyRect, targetPosition, targetOffset),
	};
}

function isVerticalPosition(position)
{
	return position === PORT_POSITION.TOP || position === PORT_POSITION.BOTTOM;
}

function isHorizontalPosition(position)
{
	return position === PORT_POSITION.LEFT || position === PORT_POSITION.RIGHT;
}

export function resolveConnectionPortsPosition(options)
{
	const {
		connection,
		portsRectMap,
		connectionsOffsetMap,
		bendOffset,
		offset,
		proxyRects = null,
	} = options;

	if (connection === null || typeof connection !== 'object')
	{
		return null;
	}

	const hasSourceProxy = proxyRects?.source !== undefined;
	const hasTargetProxy = proxyRects?.target !== undefined;
	const sourceProxyRect = hasSourceProxy ? proxyRects.source : null;
	const targetProxyRect = hasTargetProxy ? proxyRects.target : null;

	// A hidden end whose proxy cannot be placed has nowhere to go.
	if (!isUsableProxyEnd(hasSourceProxy, sourceProxyRect) || !isUsableProxyEnd(hasTargetProxy, targetProxyRect))
	{
		return null;
	}

	const {
		id: connectionId,
		sourceBlockId,
		sourcePortId,
		targetBlockId,
		targetPortId,
	} = connection;
	const sourcePort = hasSourceProxy ? null : resolvePortPosition({
		connectionId,
		blockId: sourceBlockId,
		portId: sourcePortId,
		portsRectMap,
		connectionsOffsetMap,
		bendOffset,
	});
	const targetPort = hasTargetProxy ? null : resolvePortPosition({
		connectionId,
		blockId: targetBlockId,
		portId: targetPortId,
		portsRectMap,
		connectionsOffsetMap,
		bendOffset,
	});

	if (isMissingEnd(hasSourceProxy, sourcePort) || isMissingEnd(hasTargetProxy, targetPort))
	{
		return null;
	}

	if (!hasSourceProxy && !hasTargetProxy)
	{
		return { sourcePort, targetPort };
	}

	return resolveProxyEnds(
		sourcePort,
		targetPort,
		hasSourceProxy ? sourceProxyRect : null,
		hasTargetProxy ? targetProxyRect : null,
		offset,
	);
}

export function resolveRenderedConnectionRoute(options)
{
	const {
		offset,
		borderRadius,
	} = options;

	if (!isFiniteNumber(offset) || !isFiniteNumber(borderRadius))
	{
		return null;
	}

	const portsPosition = resolveConnectionPortsPosition(options);

	if (portsPosition === null)
	{
		return null;
	}

	// Between two plates the fitted leg is also the offset of the whole route, or the route reaches
	// past the middle of a narrow gap and turns back along itself.
	const isBetweenPlates = options.proxyRects?.source !== undefined && options.proxyRects?.target !== undefined;

	return resolveConnectionRoute({
		...portsPosition,
		offset: isBetweenPlates ? Math.min(offset, portsPosition.sourcePort.firstSegmentSize) : offset,
		borderRadius,
	});
}

export function resolveConnectionRoute(options)
{
	const {
		sourcePort,
		targetPort,
		offset,
		borderRadius,
	} = options;
	const sourcePosition = sourcePort.position;
	const targetPosition = targetPort.position;
	const isVerticalDirection = sourcePosition !== targetPosition
		&& isVerticalPosition(sourcePosition)
		&& isVerticalPosition(targetPosition);
	const isHorizontalDirection = sourcePosition !== targetPosition
		&& isHorizontalPosition(sourcePosition)
		&& isHorizontalPosition(targetPosition);

	const initialPath = getSmoothStepPath({
		sourceX: sourcePort.x,
		sourceY: sourcePort.y,
		sourcePosition,
		targetX: targetPort.x,
		targetY: targetPort.y,
		targetPosition,
		borderRadius,
		offset,
	});
	const [p1, p2, p3, p4, p5, p6] = initialPath.points;
	const isDisplayBezierLineByDistance = distance(p1, p6) < MIN_DISTANCE_DISPLAY_BEZIER_LINE;
	const isXConsistOfThreeParts = p1.x === p2.x
		&& p1.x === p3.x
		&& p4.x === p5.x
		&& p4.x === p6.x;
	const isYConsistOfThreeParts = p1.y === p2.y
		&& p1.y === p3.y
		&& p4.y === p5.y
		&& p4.y === p6.y;

	if (
		isDisplayBezierLineByDistance
		|| (isXConsistOfThreeParts && isVerticalDirection)
		|| (isYConsistOfThreeParts && isHorizontalDirection)
	)
	{
		return getBeziePath(
			sourcePort,
			targetPort,
			isVerticalDirection ? BEZIER_DIR.VERTICAL : BEZIER_DIR.HORIZONTAL,
		);
	}

	const firstSegmentTargetX = isHorizontalDirection
		? (sourcePort.x + targetPort.x) / 2
		: sourcePort.x + sourcePort.secondSegmentSize;
	const firstSegmentTargetY = isHorizontalDirection
		? sourcePort.y + sourcePort.secondSegmentSize
		: (sourcePort.y + targetPort.y) / 2;
	const firstSegmentPath = getSmoothStepPath({
		sourceX: sourcePort.x,
		sourceY: sourcePort.y,
		targetX: firstSegmentTargetX,
		targetY: firstSegmentTargetY,
		sourcePosition,
		targetPosition: isHorizontalDirection ? PORT_POSITION.RIGHT : PORT_POSITION.BOTTOM,
		borderRadius,
		offset: sourcePort.firstSegmentSize,
	});
	const secondSegmentPath = getSmoothStepPath({
		sourceX: firstSegmentTargetX,
		sourceY: firstSegmentTargetY,
		targetX: targetPort.x,
		targetY: targetPort.y,
		sourcePosition: isHorizontalDirection ? PORT_POSITION.LEFT : PORT_POSITION.TOP,
		targetPosition,
		borderRadius,
		offset: targetPort.firstSegmentSize,
	});

	return {
		path: `${firstSegmentPath.path} ${secondSegmentPath.path}`,
		center: {
			x: firstSegmentTargetX,
			y: firstSegmentTargetY,
		},
		primitives: [
			...firstSegmentPath.primitives,
			...secondSegmentPath.primitives,
		],
	};
}

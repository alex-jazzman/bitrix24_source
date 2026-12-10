// Layout follows the header svg: 150 units high, bars 4 units wide on a 6-unit grid.
export const BASE_UNITS = 150;
export const BAR_STEP = 6;
export const BAR_WIDTH = 4;
export const VALUE_SCALE = 1.2;
export const MAX_DPR = 2;

const NEWEST_RIGHT_GAP = 10;
const NEWEST_GRID_OFFSET = 2;
const EXTRA_BARS = 4;

export type GeometryInput = {
	width: number;
	height: number;
	devicePixelRatio: number;
	textRight: number;
};

export type Geometry = {
	width: number;
	height: number;
	dpr: number;
	// css px per svg unit
	s: number;
	// device px per svg unit
	k: number;
	widthUnits: number;
	// left edge of the newest (open) bar, svg units
	xNewest: number;
	// bars that can be visible at once, including the open one
	capacity: number;
	textRight: number;
};

function positiveOr(value: number, fallback: number): number
{
	return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function computeGeometry(input: GeometryInput): Geometry
{
	const width = positiveOr(input.width, 0);
	const height = positiveOr(input.height, 0);
	const dpr = Math.min(positiveOr(input.devicePixelRatio, 1), MAX_DPR);
	const textRight = positiveOr(input.textRight, 0);

	const s = height / BASE_UNITS;
	const widthUnits = s > 0 ? width / s : 0;
	const xNewest = Math.floor((widthUnits - NEWEST_RIGHT_GAP) / BAR_STEP) * BAR_STEP + NEWEST_GRID_OFFSET;
	const hasRoom = width > 0 && height > 0 && xNewest >= 0;

	return {
		width,
		height,
		dpr,
		s,
		k: s * dpr,
		widthUnits,
		xNewest: hasRoom ? xNewest : 0,
		capacity: hasRoom ? Math.ceil(xNewest / BAR_STEP) + EXTRA_BARS : 0,
		textRight,
	};
}

/**
 * Left edge of a bar in svg units. shiftOffset (units, 0..BAR_STEP) moves the tape right
 * while the shift animation runs.
 */
export function barUnits(geometry: Geometry, indexFromNewest: number, shiftOffset: number): number
{
	return geometry.xNewest + shiftOffset - BAR_STEP * indexFromNewest;
}

/**
 * Left edge of a bar in css px.
 */
export function barX(geometry: Geometry, indexFromNewest: number, shiftOffset: number): number
{
	return barUnits(geometry, indexFromNewest, shiftOffset) * geometry.s;
}

export function valueUnits(value: number): number
{
	return value * VALUE_SCALE;
}

/**
 * Top of a value in css px, measured from the top of the canvas.
 */
export function valueY(geometry: Geometry, value: number): number
{
	return (BASE_UNITS - valueUnits(value)) * geometry.s;
}

import { Type } from 'main.core';

import { type SeriesView } from '../model/series-model';
import { openSma, DEFAULT_SMA_WINDOW } from '../model/stats';
import { type Geometry, BASE_UNITS, BAR_STEP, BAR_WIDTH, barUnits, valueUnits, valueY } from './geometry';
import { type Palette } from './palette';

export type PainterLabels = {
	caption(value: number): string;
	legendAverage: string;
	legendNorm: string;
};

export type PainterFrame = {
	// linear progress of the tape shift, 0 right after a close, 1 when it is over
	shiftProgress: number;
	// animated value of the open interval, null hides the open bar
	openValue: number | null;
};

type PlotPoint = {
	xu: number;
	x: number;
	value: number | null;
	sma: number | null;
	low: number | null;
	high: number | null;
	isOpen: boolean;
};

type NumericKey = 'sma' | 'low' | 'high';

const BAR_ALPHA = 0.8;
const BAR_OUT_ALPHA = 1;
const HIGHLIGHT_ALPHA = 0.35;
const OPEN_OVERLAY = 'rgba(255,255,255,0.3)';
const MIN_BAR_HEIGHT = 0.05;
const BAR_RADIUS = 2;
const HIDDEN_LEFT_UNITS = -2 * BAR_STEP;

const BAND_EDGE_WIDTH = 1;
const AVERAGE_WIDTH = 1.75;
const DOT_OUTER_RADIUS = 4.5;
const DOT_INNER_RADIUS = 3;
const DOT_OUTER_COLOR = '#fff';

const LEGEND_RIGHT_GAP = 10;
const LEGEND_Y = 14;
const LEGEND_TEXT_COLOR = '#6a7a83';
const LEGEND_NORM_SWATCH = 'rgba(52,213,202,0.35)';

const CAPTION_OFFSET_Y = 30;
const CAPTION_TOP = 26;
const CAPTION_BOTTOM_GAP = 24;
const CAPTION_PADDING = 8;
const CAPTION_HEIGHT = 20;
const CAPTION_EDGE_GAP = 6;
const CAPTION_BACKGROUND = 'rgba(255,255,255,0.94)';
const CAPTION_BORDER = 'rgba(27,206,123,0.55)';
const CAPTION_TEXT_COLOR = '#0f9f5e';

type CachedGradient = { from: string; to: string; gradient: CanvasGradient };

const gradientCache: WeakMap<CanvasRenderingContext2D, CachedGradient> = new WeakMap();

function clamp(value: number, min: number, max: number): number
{
	return Math.min(max, Math.max(min, value));
}

function easeOutCubic(progress: number): number
{
	return 1 - (1 - clamp(progress, 0, 1)) ** 3;
}

// Gradient in the bar's unit box, green at the top right, teal towards the bottom left.
function barGradient(ctx: CanvasRenderingContext2D, palette: Palette): CanvasGradient
{
	const cached = gradientCache.get(ctx);
	if (cached && cached.from === palette.fillFrom && cached.to === palette.fillTo)
	{
		return cached.gradient;
	}

	const gradient = ctx.createLinearGradient(1, 0, 1 - 0.2045, 0.83);
	gradient.addColorStop(0, palette.fillFrom);
	gradient.addColorStop(1, palette.fillTo);
	gradientCache.set(ctx, { from: palette.fillFrom, to: palette.fillTo, gradient });

	return gradient;
}

function clear(ctx: CanvasRenderingContext2D, geometry: Geometry): void
{
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.globalAlpha = 1;
	ctx.globalCompositeOperation = 'source-over';
	ctx.clearRect(0, 0, Math.ceil(geometry.width * geometry.dpr), Math.ceil(geometry.height * geometry.dpr));
}

function collectPoints(view: SeriesView, geometry: Geometry, shiftOffset: number, openValue: number | null): PlotPoint[]
{
	const { closed, stats } = view;
	const points: PlotPoint[] = [];

	for (let index = closed.length - 1; index >= 0; index--)
	{
		const xu = barUnits(geometry, closed.length - index, shiftOffset);
		if (xu < HIDDEN_LEFT_UNITS)
		{
			break;
		}

		points.push({
			xu,
			x: (xu + BAR_WIDTH / 2) * geometry.s,
			value: closed[index].value,
			sma: stats.sma[index] ?? null,
			low: stats.low[index] ?? null,
			high: stats.high[index] ?? null,
			isOpen: false,
		});
	}
	points.reverse();

	if (view.open !== null)
	{
		const last = closed.length - 1;
		const recent = closed.slice(-DEFAULT_SMA_WINDOW).map((item) => item.value);
		const xu = barUnits(geometry, 0, shiftOffset);
		points.push({
			xu,
			x: (xu + BAR_WIDTH / 2) * geometry.s,
			value: openValue,
			sma: openSma(recent, openValue),
			low: stats.low[last] ?? null,
			high: stats.high[last] ?? null,
			isOpen: true,
		});
	}

	return points;
}

function splitRuns(points: PlotPoint[], keys: NumericKey[]): PlotPoint[][]
{
	const runs: PlotPoint[][] = [];
	let run: PlotPoint[] = [];
	points.forEach((point) => {
		if (keys.every((key) => point[key] !== null))
		{
			run.push(point);
		}
		else if (run.length > 0)
		{
			runs.push(run);
			run = [];
		}
	});

	if (run.length > 0)
	{
		runs.push(run);
	}

	return runs;
}

// only for points of a run, where the key is known to be non-null
function runY(geometry: Geometry, point: PlotPoint, key: NumericKey): number
{
	return valueY(geometry, point[key] as number);
}

function useCssSpace(ctx: CanvasRenderingContext2D, geometry: Geometry): void
{
	ctx.setTransform(geometry.dpr, 0, 0, geometry.dpr, 0, 0);
	ctx.globalAlpha = 1;
	ctx.globalCompositeOperation = 'source-over';
}

function drawBand(ctx: CanvasRenderingContext2D, geometry: Geometry, points: PlotPoint[], palette: Palette): void
{
	ctx.beginPath();
	splitRuns(points, ['low', 'high']).forEach((run) => {
		run.forEach((point, index) => {
			const y = runY(geometry, point, 'high');
			if (index === 0)
			{
				ctx.moveTo(point.x, y);
			}
			else
			{
				ctx.lineTo(point.x, y);
			}
		});

		for (let index = run.length - 1; index >= 0; index--)
		{
			ctx.lineTo(run[index].x, runY(geometry, run[index], 'low'));
		}
		ctx.closePath();
	});
	ctx.fillStyle = palette.band;
	ctx.fill();
}

function drawBar(
	ctx: CanvasRenderingContext2D,
	geometry: Geometry,
	xu: number,
	height: number,
	style: string | CanvasGradient,
	alpha: number,
): void
{
	const { k } = geometry;
	const top = BASE_UNITS - height;
	const radius = height < 2 * BAR_RADIUS ? height / 2 : BAR_RADIUS;

	ctx.setTransform(k, 0, 0, k, xu * k, 0);
	ctx.globalAlpha = alpha;
	ctx.fillStyle = style;
	ctx.beginPath();
	ctx.roundRect(0, top, BAR_WIDTH, height, [radius, radius, 0, 0]);
	if (!Type.isString(style))
	{
		// map the unit-box gradient onto the bar box; the path is already in device space
		ctx.setTransform(BAR_WIDTH * k, 0, 0, height * k, xu * k, top * k);
	}
	ctx.fill();
}

function drawBars(ctx: CanvasRenderingContext2D, geometry: Geometry, points: PlotPoint[], palette: Palette): void
{
	const gradient = barGradient(ctx, palette);
	points.forEach((point) => {
		if (point.value === null)
		{
			return;
		}

		const height = valueUnits(point.value);
		if (height <= MIN_BAR_HEIGHT)
		{
			return;
		}

		const isOut = point.low !== null && point.high !== null && (point.value > point.high || point.value < point.low);
		drawBar(ctx, geometry, point.xu, height, gradient, isOut ? BAR_OUT_ALPHA : BAR_ALPHA);
		if (isOut)
		{
			drawBar(ctx, geometry, point.xu, height, palette.fillHi, HIGHLIGHT_ALPHA);
		}

		if (point.isOpen)
		{
			drawBar(ctx, geometry, point.xu, height, OPEN_OVERLAY, 1);
		}
	});
}

function drawBandEdges(ctx: CanvasRenderingContext2D, geometry: Geometry, points: PlotPoint[], palette: Palette): void
{
	useCssSpace(ctx, geometry);
	ctx.lineWidth = BAND_EDGE_WIDTH;
	ctx.strokeStyle = palette.bandEdge;

	(['high', 'low'] as NumericKey[]).forEach((key) => {
		ctx.beginPath();
		splitRuns(points, [key]).forEach((run) => {
			run.forEach((point, index) => {
				if (index === 0)
				{
					ctx.moveTo(point.x, runY(geometry, point, key));
				}
				else
				{
					ctx.lineTo(point.x, runY(geometry, point, key));
				}
			});
		});
		ctx.stroke();
	});
}

function drawAverage(ctx: CanvasRenderingContext2D, geometry: Geometry, points: PlotPoint[], palette: Palette): void
{
	ctx.lineWidth = AVERAGE_WIDTH;
	ctx.strokeStyle = palette.average;
	ctx.lineJoin = 'round';
	ctx.beginPath();
	splitRuns(points, ['sma']).forEach((run) => {
		run.forEach((point, index) => {
			const y = runY(geometry, point, 'sma');
			if (index === 0)
			{
				ctx.moveTo(point.x, y);

				return;
			}

			const previous = run[index - 1];
			const previousY = runY(geometry, previous, 'sma');
			ctx.quadraticCurveTo(previous.x, previousY, (previous.x + point.x) / 2, (previousY + y) / 2);
			if (index === run.length - 1)
			{
				ctx.lineTo(point.x, y);
			}
		});
	});
	ctx.stroke();
}

function drawEndDot(ctx: CanvasRenderingContext2D, x: number, y: number, palette: Palette): void
{
	ctx.fillStyle = DOT_OUTER_COLOR;
	ctx.beginPath();
	ctx.arc(x, y, DOT_OUTER_RADIUS, 0, Math.PI * 2);
	ctx.fill();

	ctx.fillStyle = palette.average;
	ctx.beginPath();
	ctx.arc(x, y, DOT_INNER_RADIUS, 0, Math.PI * 2);
	ctx.fill();
}

function drawLegend(ctx: CanvasRenderingContext2D, geometry: Geometry, labels: PainterLabels, palette: Palette): void
{
	const items: Array<[string, string]> = [
		[palette.average, labels.legendAverage],
		[LEGEND_NORM_SWATCH, labels.legendNorm],
	];

	ctx.font = `500 11px ${palette.font}`;
	ctx.textBaseline = 'middle';
	let x = geometry.width - LEGEND_RIGHT_GAP;
	for (let index = items.length - 1; index >= 0; index--)
	{
		const [color, text] = items[index];
		x -= ctx.measureText(text).width;
		ctx.fillStyle = LEGEND_TEXT_COLOR;
		ctx.fillText(text, x, LEGEND_Y + 0.5);

		x -= 13;
		ctx.fillStyle = color;
		ctx.beginPath();
		ctx.roundRect(x, LEGEND_Y - 4, 8, 8, 2);
		ctx.fill();
		x -= 14;
	}
}

function drawCaption(
	ctx: CanvasRenderingContext2D,
	geometry: Geometry,
	centerX: number,
	anchorY: number,
	text: string,
	palette: Palette,
): void
{
	ctx.font = `600 11px ${palette.font}`;
	const width = ctx.measureText(text).width + CAPTION_PADDING * 2;
	const top = clamp(anchorY - CAPTION_OFFSET_Y, CAPTION_TOP, geometry.height - CAPTION_BOTTOM_GAP);

	let left = centerX - width / 2;
	left = Math.min(left, geometry.width - CAPTION_EDGE_GAP - width);
	left = Math.max(left, geometry.textRight + CAPTION_EDGE_GAP);

	ctx.fillStyle = CAPTION_BACKGROUND;
	ctx.beginPath();
	ctx.roundRect(left, top, width, CAPTION_HEIGHT, CAPTION_HEIGHT / 2);
	ctx.fill();
	ctx.strokeStyle = CAPTION_BORDER;
	ctx.lineWidth = 1;
	ctx.stroke();

	ctx.fillStyle = CAPTION_TEXT_COLOR;
	ctx.textBaseline = 'middle';
	ctx.fillText(text, left + CAPTION_PADDING, top + CAPTION_HEIGHT / 2 + 0.5);
}

function lastWithAverage(points: PlotPoint[]): PlotPoint | null
{
	for (let index = points.length - 1; index >= 0; index--)
	{
		if (points[index].sma !== null)
		{
			return points[index];
		}
	}

	return null;
}

function captionValue(view: SeriesView, openValue: number | null): number | null
{
	if (openValue !== null)
	{
		return openValue;
	}

	for (let index = view.closed.length - 1; index >= 0; index--)
	{
		if (view.closed[index].value !== null)
		{
			return view.closed[index].value;
		}
	}

	return null;
}

/**
 * Draws one frame of variant 10: band, bars, band edges, moving average and its end dot.
 * Reads neither layout nor time: everything comes from the arguments.
 */
export function paintFrame(
	ctx: CanvasRenderingContext2D,
	view: SeriesView,
	geometry: Geometry,
	frame: PainterFrame,
	palette: Palette,
	labels: PainterLabels | null,
): void
{
	clear(ctx, geometry);
	if (view.isEmpty || geometry.capacity === 0)
	{
		return;
	}

	const shiftOffset = BAR_STEP * (1 - easeOutCubic(frame.shiftProgress));
	const points = collectPoints(view, geometry, shiftOffset, frame.openValue);

	useCssSpace(ctx, geometry);
	drawBand(ctx, geometry, points, palette);
	drawBars(ctx, geometry, points, palette);
	drawBandEdges(ctx, geometry, points, palette);
	drawAverage(ctx, geometry, points, palette);

	const end = lastWithAverage(points);
	if (end === null)
	{
		return;
	}

	const endY = runY(geometry, end, 'sma');
	drawEndDot(ctx, end.x, endY, palette);

	if (labels === null)
	{
		return;
	}

	drawLegend(ctx, geometry, labels, palette);

	const value = captionValue(view, frame.openValue);
	if (value !== null)
	{
		drawCaption(ctx, geometry, end.x, endY, labels.caption(Math.round(value)), palette);
	}
}

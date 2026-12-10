import { Loc } from 'main.core';

import { type SeriesView } from '../model/series-model';
import { type PainterLabels } from '../render/painter';

export const PHRASES = Object.freeze({
	caption: 'BIZPROC_JS_AI_AGENTS_LOAD_GRAPH_CAPTION',
	legendAverage: 'BIZPROC_JS_AI_AGENTS_LOAD_GRAPH_LEGEND_AVERAGE',
	legendNorm: 'BIZPROC_JS_AI_AGENTS_LOAD_GRAPH_LEGEND_NORM',
	demo: 'BIZPROC_JS_AI_AGENTS_LOAD_GRAPH_A11Y_DEMO',
	empty: 'BIZPROC_JS_AI_AGENTS_LOAD_GRAPH_A11Y_EMPTY',
	value: 'BIZPROC_JS_AI_AGENTS_LOAD_GRAPH_A11Y_VALUE',
});

function percent(value: number): string
{
	return String(Math.round(Math.min(100, Math.max(0, value))));
}

function lastValueIndex(view: SeriesView): number
{
	for (let index = view.closed.length - 1; index >= 0; index--)
	{
		if (view.closed[index].value !== null)
		{
			return index;
		}
	}

	return -1;
}

/**
 * Text for the screen reader node; it describes closed intervals only.
 */
export function describeForScreenReader(view: SeriesView): string
{
	if (view.isDemo)
	{
		return Loc.getMessage(PHRASES.demo) ?? '';
	}

	const index = lastValueIndex(view);
	const low = index >= 0 ? view.stats.low[index] : null;
	const high = index >= 0 ? view.stats.high[index] : null;
	if (index < 0 || low === null || high === null)
	{
		return Loc.getMessage(PHRASES.empty) ?? '';
	}

	return Loc.getMessage(PHRASES.value, {
		'#VALUE#': percent(view.closed[index].value as number),
		'#LOW#': percent(low),
		'#HIGH#': percent(high),
	}) ?? '';
}

/**
 * Caption and legend are shown only for real data: demo numbers must not look like facts.
 */
export function painterLabels(view: SeriesView): PainterLabels | null
{
	if (view.isDemo)
	{
		return null;
	}

	return {
		caption: (value: number): string => Loc.getMessage(PHRASES.caption, { '#VALUE#': String(value) }) ?? '',
		legendAverage: Loc.getMessage(PHRASES.legendAverage) ?? '',
		legendNorm: Loc.getMessage(PHRASES.legendNorm) ?? '',
	};
}

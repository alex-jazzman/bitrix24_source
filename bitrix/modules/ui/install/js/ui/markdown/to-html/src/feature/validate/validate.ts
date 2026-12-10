import { Type } from 'main.core';
import { mergeLimits, type MarkdownParserOptions } from 'ui.markdown.parser';
import { type MarkdownToBBCodeOptions } from 'ui.markdown.to-bbcode';

import { type MarkdownToHtmlLimits } from '../../model/result/result';
import { defaultRenderLimits } from '../../const/limits';

export type RenderSettings = {
	readonly limits: MarkdownToHtmlLimits;
	readonly lossPolicy: 'simplify' | 'reject';
	readonly diagrams: boolean;
};

export function settings(options: unknown): RenderSettings
{
	if (!Type.isPlainObject(options))
	{
		throw new TypeError('Expected render options');
	}
	const lossPolicy = Type.isUndefined(options.lossPolicy) ? 'simplify' : options.lossPolicy;
	if (!Type.isString(lossPolicy))
	{
		throw new TypeError('Expected a loss policy string');
	}

	if (lossPolicy !== 'simplify' && lossPolicy !== 'reject')
	{
		throw new RangeError('Unknown loss policy');
	}

	const diagrams = Type.isUndefined(options.diagrams) ? true : options.diagrams;
	if (!Type.isBoolean(diagrams))
	{
		throw new TypeError('Expected a diagrams boolean');
	}

	return {
		// Only an absent value means the defaults: null and other non-objects are refused by mergeLimits.
		limits: mergeLimits(defaultRenderLimits, options.limits as Partial<MarkdownToHtmlLimits> | undefined),
		lossPolicy,
		diagrams,
	};
}

export function parserOptions(limits: MarkdownToHtmlLimits): MarkdownParserOptions
{
	return {
		limits: {
			maxSourceLength: limits.maxSourceLength,
			maxNodes: limits.maxNodes,
			maxDepth: limits.maxDepth,
		},
		relaxedOrderedNesting: true,
	};
}

export function converterOptions(renderSettings: RenderSettings): MarkdownToBBCodeOptions
{
	const { limits, lossPolicy } = renderSettings;

	return {
		lossPolicy,
		limits: {
			maxSourceLength: limits.maxSourceLength,
			maxMarkdownNodes: limits.maxNodes,
			maxDepth: limits.maxDepth,
			maxBBCodeNodes: limits.maxOutputNodes,
		},
	};
}

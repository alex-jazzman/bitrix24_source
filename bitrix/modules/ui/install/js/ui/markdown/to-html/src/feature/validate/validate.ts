import { Type } from 'main.core';
import { mergeLimits, type MarkdownParserOptions } from 'ui.markdown.parser';
import { type MarkdownToBBCodeOptions } from 'ui.markdown.to-bbcode';

import { type MarkdownToHtmlBudget, type MarkdownToHtmlLimits } from '../../model/result/result';
import { renderBudgets } from '../../const/limits';

export type RenderSettings = {
	readonly limits: MarkdownToHtmlLimits;
	readonly budget: MarkdownToHtmlBudget;
	readonly lossPolicy: 'simplify' | 'reject';
	readonly diagrams: boolean;
	readonly smileys: boolean;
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

	const budget = Type.isUndefined(options.budget) ? 'default' : options.budget;
	if (!Type.isString(budget))
	{
		throw new TypeError('Expected a budget string');
	}

	if (budget !== 'default' && budget !== 'document')
	{
		throw new RangeError('Unknown budget');
	}

	const diagrams = Type.isUndefined(options.diagrams) ? true : options.diagrams;
	if (!Type.isBoolean(diagrams))
	{
		throw new TypeError('Expected a diagrams boolean');
	}

	const smileys = Type.isUndefined(options.smileys) ? true : options.smileys;
	if (!Type.isBoolean(smileys))
	{
		throw new TypeError('Expected a smileys boolean');
	}

	return {
		// Only an absent value means the defaults: null and other non-objects are refused by mergeLimits.
		limits: mergeLimits(renderBudgets[budget], options.limits as Partial<MarkdownToHtmlLimits> | undefined),
		budget,
		lossPolicy,
		diagrams,
		smileys,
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
	const { limits, budget, lossPolicy } = renderSettings;

	return {
		lossPolicy,
		budget,
		// html-formatter writes the alt of [img] to the picture, so it stays out of the text
		imageAlt: 'attribute',
		limits: {
			maxSourceLength: limits.maxSourceLength,
			maxMarkdownNodes: limits.maxNodes,
			maxDepth: limits.maxDepth,
			maxBBCodeNodes: limits.maxOutputNodes,
		},
	};
}

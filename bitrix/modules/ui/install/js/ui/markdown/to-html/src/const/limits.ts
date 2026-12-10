import { type MarkdownToHtmlLimits } from '../model/result/result';

// The ceiling of every render limit, equal to the to-bbcode conversion defaults: a caller may only lower it.
export const defaultRenderLimits: MarkdownToHtmlLimits = {
	maxSourceLength: 100_000,
	maxNodes: 10000,
	maxDepth: 64,
	maxOutputNodes: 10000,
};

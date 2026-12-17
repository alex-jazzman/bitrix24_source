import { type MarkdownToHtmlBudget, type MarkdownToHtmlLimits } from '../model/result/result';

// The ceiling of every render limit, equal to the to-bbcode conversion defaults: a caller may only lower it.
export const defaultRenderLimits: MarkdownToHtmlLimits = {
	maxSourceLength: 100_000,
	maxNodes: 10000,
	maxDepth: 64,
	maxOutputNodes: 10000,
};

// The ceiling for a whole file shown read only, equal to the document budget of to-bbcode:
// five times the size, the same depth. The time of a render grows with the size.
export const documentRenderLimits: MarkdownToHtmlLimits = {
	maxSourceLength: 500_000,
	maxNodes: 50000,
	maxDepth: 64,
	maxOutputNodes: 50000,
};

// The code a render highlights in all, as much as a message may hold: past it a code block is written as text.
export const maxHighlightedCodeLength: number = defaultRenderLimits.maxSourceLength;

// The size of a chunk a long document is cut into, and the longest document shown chunk by chunk.
export const chunkTargetLength: number = 64_000;
export const maxDocumentLength: number = 2_097_152;

export const renderBudgets: Readonly<Record<MarkdownToHtmlBudget, MarkdownToHtmlLimits>> = {
	default: defaultRenderLimits,
	document: documentRenderLimits,
};

import { conversionBudget } from 'ui.bbcode.parser';

export type ConversionLimits = {
	readonly maxSourceLength: number;
	readonly maxMarkdownNodes: number;
	readonly maxBBCodeNodes: number;
	readonly maxDepth: number;
	readonly maxBBCodeLength: number;
};

// The ceiling of every conversion budget: a caller may lower a limit, never raise it.
export const defaultConversionLimits: ConversionLimits = {
	maxSourceLength: conversionBudget.maxCharactersRead,
	// The two trees are counted apart: what the Markdown source parses into, and what gets built for BBCode.
	maxMarkdownNodes: conversionBudget.maxTreeNodes,
	maxBBCodeNodes: conversionBudget.maxTreeNodes,
	maxDepth: conversionBudget.maxNestingLevels,
	maxBBCodeLength: conversionBudget.maxCharactersWritten,
};

// A heading becomes p > b, so the BBCode tree may stand one level deeper than the accepted AST.
export const planDepthHeadroom = 1;

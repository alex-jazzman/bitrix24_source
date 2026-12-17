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

// A whole document shown read only, not text pasted into an editor: the size limits stand five times higher.
// The depth stays: it guards the call stack, not the size.
const documentScale = 5;
export const documentConversionLimits: ConversionLimits = {
	maxSourceLength: defaultConversionLimits.maxSourceLength * documentScale,
	maxMarkdownNodes: defaultConversionLimits.maxMarkdownNodes * documentScale,
	maxBBCodeNodes: defaultConversionLimits.maxBBCodeNodes * documentScale,
	maxDepth: defaultConversionLimits.maxDepth,
	maxBBCodeLength: defaultConversionLimits.maxBBCodeLength * documentScale,
};

export type ConversionBudgetName = 'default' | 'document';

// A caller names the budget and may only lower its limits.
export const conversionBudgets: Readonly<Record<ConversionBudgetName, ConversionLimits>> = {
	default: defaultConversionLimits,
	document: documentConversionLimits,
};

// A heading becomes p > b, so the BBCode tree may stand one level deeper than the accepted AST.
export const planDepthHeadroom = 1;

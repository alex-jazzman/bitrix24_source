import { conversionBudget } from 'ui.bbcode.parser';

/**
 * How many lexical nodes one bbcode node may become on import. Loose text inside a quote, a spoiler
 * or a table cell gets a paragraph of its own, and a tag the editor does not know arrives as its own
 * text between two more text nodes, so the two trees are never counted one for one. The editor
 * budget sits above that of the converter: it guards against a converter ignoring its own limits
 * rather than being a second limit of its own.
 */
const LEXICAL_NODES_PER_BBCODE_NODE = 2;

// A paste larger than this never reaches the converter; a caller may lower the source limit, never raise it.
export const markdownPasteLimits = {
	maxSourceLength: conversionBudget.maxCharactersRead,
	// the budgets below bound what the editor accepts back from a converter that ignores its own
	maxBBCodeLength: conversionBudget.maxCharactersWritten,
	maxLexicalNodes: conversionBudget.maxTreeNodes * LEXICAL_NODES_PER_BBCODE_NODE,
} as const;

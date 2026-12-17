export { MarkdownParser } from './feature/parse/parse';
export { mergeLimits, readLimits, defaultLimits } from './lib/limits/limits';
export type { Limits, LimitSet } from './lib/limits/limits';
export { normalizeReference } from './feature/inline/reference';
export type { MarkdownSourceRange } from './const/source-types';
export type { MarkdownDiagnosticCode } from './const/diagnostic-code';
export type {
	MarkdownRootNode,
	MarkdownParagraphNode,
	MarkdownHeadingNode,
	MarkdownBlockquoteNode,
	MarkdownListNode,
	MarkdownListItemNode,
	MarkdownCodeBlockNode,
	MarkdownHtmlBlockNode,
	MarkdownHtmlInlineNode,
	MarkdownThematicBreakNode,
	MarkdownTableNode,
	MarkdownTableRowNode,
	MarkdownTableCellNode,
	MarkdownTextNode,
	MarkdownSoftBreakNode,
	MarkdownHardBreakNode,
	MarkdownStrongNode,
	MarkdownEmphasisNode,
	MarkdownStrikethroughNode,
	MarkdownInlineCodeNode,
	MarkdownLinkNode,
	MarkdownImageNode,
	MarkdownBlockNode,
	MarkdownInlineNode,
	MarkdownNode,
	MarkdownReferenceDefinition,
	MarkdownDiagnostic,
	MarkdownParserOptions,
	MarkdownParseResult,
	MarkdownVisitContext,
	MarkdownVisitor,
} from './model/document/types';

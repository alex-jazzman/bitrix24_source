import { type MarkdownSourceRange } from '../../const/source-types';
import { type MarkdownDiagnosticCode } from '../../const/diagnostic-code';

export type MarkdownRootNode = {
	readonly type: 'root';
	readonly range: MarkdownSourceRange;
	readonly children: readonly MarkdownBlockNode[];
	readonly definitions: readonly MarkdownReferenceDefinition[];
};

export type MarkdownParagraphNode = {
	readonly type: 'paragraph';
	readonly range: MarkdownSourceRange;
	readonly children: readonly MarkdownInlineNode[];
};

export type MarkdownHeadingNode = {
	readonly type: 'heading';
	readonly range: MarkdownSourceRange;
	readonly level: 1 | 2 | 3 | 4 | 5 | 6;
	readonly children: readonly MarkdownInlineNode[];
};

export type MarkdownBlockquoteNode = {
	readonly type: 'blockquote';
	readonly range: MarkdownSourceRange;
	readonly children: readonly MarkdownBlockNode[];
};

export type MarkdownListNode = {
	readonly type: 'list';
	readonly range: MarkdownSourceRange;
	readonly ordered: boolean;
	readonly start: number | null;
	readonly tight: boolean;
	readonly children: readonly MarkdownListItemNode[];
};

export type MarkdownListItemNode = {
	readonly type: 'listItem';
	readonly range: MarkdownSourceRange;
	readonly checked: boolean | null;
	readonly children: readonly MarkdownBlockNode[];
};

export type MarkdownCodeBlockNode = {
	readonly type: 'codeBlock';
	readonly range: MarkdownSourceRange;
	readonly value: string;
	readonly info: string;
	readonly language: string | null;
};

export type MarkdownHtmlBlockNode = {
	readonly type: 'htmlBlock';
	readonly range: MarkdownSourceRange;
	readonly value: string;
};

export type MarkdownHtmlInlineNode = {
	readonly type: 'htmlInline';
	readonly range: MarkdownSourceRange;
	readonly value: string;
};

export type MarkdownThematicBreakNode = {
	readonly type: 'thematicBreak';
	readonly range: MarkdownSourceRange;
};

export type MarkdownTableNode = {
	readonly type: 'table';
	readonly range: MarkdownSourceRange;
	readonly align: readonly ('left' | 'center' | 'right' | null)[];
	readonly children: readonly MarkdownTableRowNode[];
};

export type MarkdownTableRowNode = {
	readonly type: 'tableRow';
	readonly range: MarkdownSourceRange;
	readonly header: boolean;
	readonly children: readonly MarkdownTableCellNode[];
};

export type MarkdownTableCellNode = {
	readonly type: 'tableCell';
	readonly range: MarkdownSourceRange;
	readonly children: readonly MarkdownInlineNode[];
};

export type MarkdownTextNode = {
	readonly type: 'text';
	readonly range: MarkdownSourceRange;
	readonly value: string;
};

export type MarkdownSoftBreakNode = {
	readonly type: 'softBreak';
	readonly range: MarkdownSourceRange;
};

export type MarkdownHardBreakNode = {
	readonly type: 'hardBreak';
	readonly range: MarkdownSourceRange;
};

export type MarkdownStrongNode = {
	readonly type: 'strong';
	readonly range: MarkdownSourceRange;
	readonly children: readonly MarkdownInlineNode[];
};

export type MarkdownEmphasisNode = {
	readonly type: 'emphasis';
	readonly range: MarkdownSourceRange;
	readonly children: readonly MarkdownInlineNode[];
};

export type MarkdownStrikethroughNode = {
	readonly type: 'strikethrough';
	readonly range: MarkdownSourceRange;
	readonly children: readonly MarkdownInlineNode[];
};

export type MarkdownInlineCodeNode = {
	readonly type: 'inlineCode';
	readonly range: MarkdownSourceRange;
	readonly value: string;
};

export type MarkdownLinkNode = {
	readonly type: 'link';
	readonly range: MarkdownSourceRange;
	readonly destination: string;
	readonly title: string | null;
	readonly referenceId: string | null;
	readonly children: readonly MarkdownInlineNode[];
};

export type MarkdownImageNode = {
	readonly type: 'image';
	readonly range: MarkdownSourceRange;
	readonly destination: string;
	readonly title: string | null;
	readonly referenceId: string | null;
	readonly alt: string;
};

export type MarkdownBlockNode =
	| MarkdownParagraphNode
	| MarkdownHeadingNode
	| MarkdownBlockquoteNode
	| MarkdownListNode
	| MarkdownCodeBlockNode
	| MarkdownHtmlBlockNode
	| MarkdownThematicBreakNode
	| MarkdownTableNode;
export type MarkdownInlineNode =
	| MarkdownHtmlInlineNode
	| MarkdownTextNode
	| MarkdownSoftBreakNode
	| MarkdownHardBreakNode
	| MarkdownStrongNode
	| MarkdownEmphasisNode
	| MarkdownStrikethroughNode
	| MarkdownInlineCodeNode
	| MarkdownLinkNode
	| MarkdownImageNode;
export type MarkdownNode =
	| MarkdownRootNode
	| MarkdownBlockNode
	| MarkdownInlineNode
	| MarkdownListItemNode
	| MarkdownTableRowNode
	| MarkdownTableCellNode;

export type MarkdownReferenceDefinition = {
	// The label as written, without the markers of its containers; the identifier is its normalized form.
	readonly label: string;
	readonly identifier: string;
	readonly destination: string;
	readonly title: string | null;
	readonly range: MarkdownSourceRange;
};
export type MarkdownDiagnostic = {
	readonly code: MarkdownDiagnosticCode;
	readonly limit: number;
	readonly actual: number;
};
export type MarkdownParserOptions = {
	readonly limits?: {
		readonly maxSourceLength?: number;
		readonly maxNodes?: number;
		readonly maxDepth?: number;
	};
	/** Off by default: a list indented by two spaces or more under a numbered item nests into it (not CommonMark). */
	readonly relaxedOrderedNesting?: boolean;
};
type ParseResultBase = {
	readonly source: string;
	readonly dialect: 'gfm';
	readonly schemaVersion: 1;
};
export type MarkdownParseResult = ParseResultBase & (
	{ readonly status: 'ok'; readonly root: MarkdownRootNode; readonly diagnostics: readonly [] }
	| { readonly status: 'limit-exceeded'; readonly root: null; readonly diagnostics: readonly [MarkdownDiagnostic] }
);
export type MarkdownVisitContext = {
	readonly parent: MarkdownNode | null;
	readonly index: number | null;
	readonly depth: number;
};
export type MarkdownVisitor = (node: MarkdownNode, context: MarkdownVisitContext) => void | 'skip' | 'exit';

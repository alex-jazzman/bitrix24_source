/* eslint-disable */
declare global {
	namespace BX.UI.Markdown.Parser {
		type MarkdownParserOptions = {
			readonly limits?: {
				readonly maxSourceLength?: number;
				readonly maxNodes?: number;
				readonly maxDepth?: number;
			};
			/** Off by default: a list indented by two spaces or more under a numbered item nests into it (not CommonMark). */
			readonly relaxedOrderedNesting?: boolean;
		};

		type MarkdownParseResult = ParseResultBase & ({
			readonly status: 'ok';
			readonly root: MarkdownRootNode;
			readonly diagnostics: readonly [];
		} | {
			readonly status: 'limit-exceeded';
			readonly root: null;
			readonly diagnostics: readonly [MarkdownDiagnostic];
		});

		type MarkdownRootNode = {
			readonly type: 'root';
			readonly range: MarkdownSourceRange;
			readonly children: readonly MarkdownBlockNode[];
			readonly definitions: readonly MarkdownReferenceDefinition[];
		};

		type MarkdownSourceRange = {
			readonly start: number;
			readonly end: number;
		};

		type MarkdownBlockNode = MarkdownParagraphNode | MarkdownHeadingNode | MarkdownBlockquoteNode | MarkdownListNode | MarkdownCodeBlockNode | MarkdownHtmlBlockNode | MarkdownThematicBreakNode | MarkdownTableNode;

		type MarkdownParagraphNode = {
			readonly type: 'paragraph';
			readonly range: MarkdownSourceRange;
			readonly children: readonly MarkdownInlineNode[];
		};

		type MarkdownInlineNode = MarkdownHtmlInlineNode | MarkdownTextNode | MarkdownSoftBreakNode | MarkdownHardBreakNode | MarkdownStrongNode | MarkdownEmphasisNode | MarkdownStrikethroughNode | MarkdownInlineCodeNode | MarkdownLinkNode | MarkdownImageNode;

		type MarkdownHtmlInlineNode = {
			readonly type: 'htmlInline';
			readonly range: MarkdownSourceRange;
			readonly value: string;
		};

		type MarkdownTextNode = {
			readonly type: 'text';
			readonly range: MarkdownSourceRange;
			readonly value: string;
		};

		type MarkdownSoftBreakNode = {
			readonly type: 'softBreak';
			readonly range: MarkdownSourceRange;
		};

		type MarkdownHardBreakNode = {
			readonly type: 'hardBreak';
			readonly range: MarkdownSourceRange;
		};

		type MarkdownStrongNode = {
			readonly type: 'strong';
			readonly range: MarkdownSourceRange;
			readonly children: readonly MarkdownInlineNode[];
		};

		type MarkdownEmphasisNode = {
			readonly type: 'emphasis';
			readonly range: MarkdownSourceRange;
			readonly children: readonly MarkdownInlineNode[];
		};

		type MarkdownStrikethroughNode = {
			readonly type: 'strikethrough';
			readonly range: MarkdownSourceRange;
			readonly children: readonly MarkdownInlineNode[];
		};

		type MarkdownInlineCodeNode = {
			readonly type: 'inlineCode';
			readonly range: MarkdownSourceRange;
			readonly value: string;
		};

		type MarkdownLinkNode = {
			readonly type: 'link';
			readonly range: MarkdownSourceRange;
			readonly destination: string;
			readonly title: string | null;
			readonly referenceId: string | null;
			readonly children: readonly MarkdownInlineNode[];
		};

		type MarkdownImageNode = {
			readonly type: 'image';
			readonly range: MarkdownSourceRange;
			readonly destination: string;
			readonly title: string | null;
			readonly referenceId: string | null;
			readonly alt: string;
		};

		type MarkdownHeadingNode = {
			readonly type: 'heading';
			readonly range: MarkdownSourceRange;
			readonly level: 1 | 2 | 3 | 4 | 5 | 6;
			readonly children: readonly MarkdownInlineNode[];
		};

		type MarkdownBlockquoteNode = {
			readonly type: 'blockquote';
			readonly range: MarkdownSourceRange;
			readonly children: readonly MarkdownBlockNode[];
		};

		type MarkdownListNode = {
			readonly type: 'list';
			readonly range: MarkdownSourceRange;
			readonly ordered: boolean;
			readonly start: number | null;
			readonly tight: boolean;
			readonly children: readonly MarkdownListItemNode[];
		};

		type MarkdownListItemNode = {
			readonly type: 'listItem';
			readonly range: MarkdownSourceRange;
			readonly checked: boolean | null;
			readonly children: readonly MarkdownBlockNode[];
		};

		type MarkdownCodeBlockNode = {
			readonly type: 'codeBlock';
			readonly range: MarkdownSourceRange;
			readonly value: string;
			readonly info: string;
			readonly language: string | null;
		};

		type MarkdownHtmlBlockNode = {
			readonly type: 'htmlBlock';
			readonly range: MarkdownSourceRange;
			readonly value: string;
		};

		type MarkdownThematicBreakNode = {
			readonly type: 'thematicBreak';
			readonly range: MarkdownSourceRange;
		};

		type MarkdownTableNode = {
			readonly type: 'table';
			readonly range: MarkdownSourceRange;
			readonly align: readonly ('left' | 'center' | 'right' | null)[];
			readonly children: readonly MarkdownTableRowNode[];
		};

		type MarkdownTableRowNode = {
			readonly type: 'tableRow';
			readonly range: MarkdownSourceRange;
			readonly header: boolean;
			readonly children: readonly MarkdownTableCellNode[];
		};

		type MarkdownTableCellNode = {
			readonly type: 'tableCell';
			readonly range: MarkdownSourceRange;
			readonly children: readonly MarkdownInlineNode[];
		};

		type MarkdownReferenceDefinition = {
			readonly label: string;
			readonly identifier: string;
			readonly destination: string;
			readonly title: string | null;
			readonly range: MarkdownSourceRange;
		};

		type MarkdownDiagnostic = {
			readonly code: MarkdownDiagnosticCode;
			readonly limit: number;
			readonly actual: number;
		};

		type MarkdownDiagnosticCode = 'source-length' | 'node-count' | 'depth';

		type MarkdownVisitor = (node: MarkdownNode, context: MarkdownVisitContext) => void | 'skip' | 'exit';

		type MarkdownNode = MarkdownRootNode | MarkdownBlockNode | MarkdownInlineNode | MarkdownListItemNode | MarkdownTableRowNode | MarkdownTableCellNode;

		type MarkdownVisitContext = {
			readonly parent: MarkdownNode | null;
			readonly index: number | null;
			readonly depth: number;
		};

		type LimitSet = Readonly<Record<string, number>>;

		type Limits = {
			readonly maxSourceLength: number;
			readonly maxNodes: number;
			readonly maxDepth: number;
		};

		class MarkdownParser {
			constructor(options?: MarkdownParserOptions);
			parse(source: string): MarkdownParseResult;
			visit(root: MarkdownRootNode, visitor: MarkdownVisitor): void;
		}

		function mergeLimits<T extends LimitSet>(defaults: T, input?: Partial<T>): T;

		function readLimits(input?: Partial<Limits>): Limits;

		const defaultLimits: Limits;

		function normalizeReference(label: string): string;
	}
}

type ParseResultBase = {
	readonly source: string;
	readonly dialect: 'gfm';
	readonly schemaVersion: 1;
};

export {};

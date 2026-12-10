/* eslint-disable */
declare global {
	namespace BX.UI.Markdown.ToHtml {
		type MarkdownToHtmlOptions = {
			readonly lossPolicy?: 'simplify' | 'reject';
			readonly limits?: Partial<MarkdownToHtmlLimits>;
			readonly diagrams?: boolean;
		};

		type MarkdownToHtmlLimits = {
			readonly maxSourceLength: number;
			readonly maxNodes: number;
			readonly maxDepth: number;
			readonly maxOutputNodes: number;
		};

		type MarkdownToHtmlSource = string | MarkdownToHtmlParseResult;

		type MarkdownToHtmlParseResult = {
			readonly status: 'ok' | 'limit-exceeded';
			readonly source: string;
			readonly dialect: 'gfm';
			readonly schemaVersion: 1;
			readonly diagnostics: readonly unknown[];
		};

		type MarkdownToHtmlRenderOptions = {
			readonly signal?: AbortSignal;
		};

		type MarkdownToHtmlResult = {
			readonly lossy: boolean;
			readonly diagnostics: readonly MarkdownToHtmlDiagnostic[];
		} & ({
			readonly status: 'rendered';
			readonly fragment: DocumentFragment;
			readonly diagramsReady: Promise<void>;
		} | {
			readonly status: 'unsupported' | 'limit-exceeded' | 'invalid-source';
			readonly fragment: null;
		});

		type MarkdownToHtmlDiagnostic = {
			readonly code: MarkdownToHtmlDiagnosticCode;
			readonly range: MarkdownToHtmlSourceRange | null;
			readonly nodeName: MarkdownToHtmlNodeName | 'definition' | null;
			readonly count: number;
		};

		type MarkdownToHtmlDiagnosticCode = 'formatting-dropped' | 'metadata-dropped' | 'structure-simplified' | 'literal-fallback' | 'unsafe-url' | 'source-length' | 'node-count' | 'depth' | 'output-nodes' | 'output-length' | 'invalid-source';

		type MarkdownToHtmlSourceRange = {
			readonly start: number;
			readonly end: number;
		};

		type MarkdownToHtmlNodeName = 'root' | 'paragraph' | 'heading' | 'blockquote' | 'list' | 'listItem' | 'codeBlock' | 'htmlBlock' | 'htmlInline' | 'thematicBreak' | 'table' | 'tableRow' | 'tableCell' | 'text' | 'softBreak' | 'hardBreak' | 'strong' | 'emphasis' | 'strikethrough' | 'inlineCode' | 'link' | 'image';

		/**
		 * Renders Markdown (GFM) into a DOM fragment through to-bbcode and html-formatter.
		 */
		class MarkdownToHtmlRenderer {
			constructor(options?: MarkdownToHtmlOptions);
			render(source: MarkdownToHtmlSource, options?: MarkdownToHtmlRenderOptions): MarkdownToHtmlResult;
		}
	}
}

export {};

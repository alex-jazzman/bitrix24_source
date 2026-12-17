/* eslint-disable */
declare global {
	namespace BX.UI.Markdown.ToHtml {
		type MarkdownToHtmlOptions = {
			readonly lossPolicy?: 'simplify' | 'reject';
			readonly budget?: MarkdownToHtmlBudget;
			readonly limits?: Partial<MarkdownToHtmlLimits>;
			readonly diagrams?: boolean;
			readonly smileys?: boolean;
		};

		type MarkdownToHtmlBudget = 'default' | 'document';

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
			readonly diagramsReady: Promise<boolean>;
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

		type MarkdownToHtmlDocumentOptions = {
			readonly signal?: AbortSignal;
			readonly renderRefused?: (source: string) => Node;
			readonly imageReferrerPolicy?: ReferrerPolicy;
		};

		/**
		 * Renders Markdown (GFM) into a DOM fragment through to-bbcode and html-formatter.
		 */
		class MarkdownToHtmlRenderer {
			constructor(options?: MarkdownToHtmlOptions);
			render(source: MarkdownToHtmlSource, options?: MarkdownToHtmlRenderOptions): MarkdownToHtmlResult;
			/**
			 * Renders a document of up to maxDocumentLength characters chunk by chunk, giving the page a task between
			 * chunks. Each chunk is held to the limits of the renderer; a chunk past them is shown by renderRefused.
			 * One renderer must not run render() or renderDocument() while its renderDocument() is still running:
			 * they share the highlight budget and the diagrams of the document. Use a renderer per document.
			 */
			renderDocument(source: string, options?: MarkdownToHtmlDocumentOptions): Promise<MarkdownToHtmlResult>;
		}
	}
}

export {};

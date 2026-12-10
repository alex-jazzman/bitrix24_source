// Public types are self-contained: the generated declaration file cannot reference other extensions' types.
export type MarkdownToHtmlSourceRange = {
	readonly start: number;
	readonly end: number;
};
export type MarkdownToHtmlNodeName = 'root' | 'paragraph' | 'heading' | 'blockquote' | 'list' | 'listItem'
	| 'codeBlock' | 'htmlBlock' | 'htmlInline' | 'thematicBreak' | 'table' | 'tableRow' | 'tableCell' | 'text'
	| 'softBreak' | 'hardBreak' | 'strong' | 'emphasis' | 'strikethrough' | 'inlineCode' | 'link' | 'image';
export type MarkdownToHtmlDiagnosticCode = 'formatting-dropped' | 'metadata-dropped' | 'structure-simplified'
	| 'literal-fallback' | 'unsafe-url' | 'source-length' | 'node-count' | 'depth' | 'output-nodes' | 'output-length'
	| 'invalid-source';
// The part of a ui.markdown.parser result the renderer checks; pass the parser's result as is.
export type MarkdownToHtmlParseResult = {
	readonly status: 'ok' | 'limit-exceeded';
	readonly source: string;
	readonly dialect: 'gfm';
	readonly schemaVersion: 1;
	readonly diagnostics: readonly unknown[];
};
export type MarkdownToHtmlLimits = {
	readonly maxSourceLength: number;
	readonly maxNodes: number;
	readonly maxDepth: number;
	readonly maxOutputNodes: number;
};
export type MarkdownToHtmlOptions = {
	readonly lossPolicy?: 'simplify' | 'reject';
	readonly limits?: Partial<MarkdownToHtmlLimits>;
	// false leaves mermaid code blocks as code: ui.mermaid is not loaded and diagramsReady settles at once.
	readonly diagrams?: boolean;
};
export type MarkdownToHtmlRenderOptions = {
	// Aborted, it leaves the diagrams of this render not yet drawn as their source, e.g. for a stale preview.
	readonly signal?: AbortSignal;
};
export type MarkdownToHtmlDiagnostic = {
	readonly code: MarkdownToHtmlDiagnosticCode;
	readonly range: MarkdownToHtmlSourceRange | null;
	// The Markdown node a record is about; 'definition' is an unused link definition, which is not a node.
	readonly nodeName: MarkdownToHtmlNodeName | 'definition' | null;
	readonly count: number;
};
export type MarkdownToHtmlResult = {
	readonly lossy: boolean;
	readonly diagnostics: readonly MarkdownToHtmlDiagnostic[];
} & (
	{
		readonly status: 'rendered';
		readonly fragment: DocumentFragment;
		// Settles once every diagram of the fragment is drawn or left as its source; never rejects.
		readonly diagramsReady: Promise<void>;
	}
	| { readonly status: 'unsupported' | 'limit-exceeded' | 'invalid-source'; readonly fragment: null }
);
export type MarkdownToHtmlSource = string | MarkdownToHtmlParseResult;

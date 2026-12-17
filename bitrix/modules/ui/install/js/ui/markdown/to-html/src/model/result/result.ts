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
// The ceiling the limits are lowered from. 'document' is for a whole file shown read only:
// the size limits stand five times higher, and the time of a render grows with the size.
export type MarkdownToHtmlBudget = 'default' | 'document';
export type MarkdownToHtmlOptions = {
	readonly lossPolicy?: 'simplify' | 'reject';
	readonly budget?: MarkdownToHtmlBudget;
	readonly limits?: Partial<MarkdownToHtmlLimits>;
	// false leaves mermaid code blocks as code: ui.mermaid is not loaded and diagramsReady settles at once.
	readonly diagrams?: boolean;
	// false leaves the smiley typings of the portal, ":)" among them, as text; html-formatter draws them as images.
	readonly smileys?: boolean;
};
export type MarkdownToHtmlRenderOptions = {
	// Aborted, it leaves the diagrams of this render not yet drawn as their source, e.g. for a stale preview.
	readonly signal?: AbortSignal;
};
export type MarkdownToHtmlDocumentOptions = {
	// Aborted, the render stops at the next chunk and its promise rejects with the reason of the signal.
	readonly signal?: AbortSignal;
	// The node shown for a chunk past the limits in place of its formatting; by default a <pre> with its text.
	readonly renderRefused?: (source: string) => Node;
	// Set on every image right after its chunk is formatted: Chromium requests an image in a microtask after its src
	// is set, before the caller gets the fragment.
	readonly imageReferrerPolicy?: ReferrerPolicy;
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
		// Settles once every diagram of the fragment is drawn or left as its source; never rejects. True when
		// the diagrams left as source stay so for good; false when the render was aborted or ui.mermaid did not
		// load or answer, so a render of the same text later may draw them.
		readonly diagramsReady: Promise<boolean>;
	}
	| { readonly status: 'unsupported' | 'limit-exceeded' | 'invalid-source'; readonly fragment: null }
);
export type MarkdownToHtmlSource = string | MarkdownToHtmlParseResult;

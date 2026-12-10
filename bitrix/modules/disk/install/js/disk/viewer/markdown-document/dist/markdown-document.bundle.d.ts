/* eslint-disable */
type MarkdownDocumentPayload = {
	html: string;
	diagrams: string[];
};

/**
 * Diagram source -> html of its block (the drawn diagram or the source fallback).
 * Lets a repeated render (edit preview) draw each source once.
 */
type DiagramCache = Map<string, string>;

declare namespace BX.Disk.Viewer.MarkdownDocument {
	/**
	 * Rejects with MarkdownDocumentError only when the document can't be fetched;
	 * diagram failures degrade inside renderDiagrams().
	 */
	function loadMarkdownDocument(url: string): Promise<string>;

	/**
	 * The render of the server as it came: the html with the placeholders of its diagrams and their sources.
	 * Rejects with MarkdownDocumentError when the document can't be fetched.
	 */
	function loadMarkdownRender(url: string): Promise<MarkdownDocumentPayload>;

	function applyDiagramBlocks(html: string, blocks: string[]): string;

	/**
	 * Html of the diagram blocks in the order of `diagrams`. With a cache, ui.mermaid is loaded only
	 * when some source is missing from it, and every missing source is drawn once.
	 */
	function renderDiagramBlocks(diagrams: string[], cache?: DiagramCache): Promise<string[]>;

	/**
	 * Mermaid can't run in the no-scripts frame, so the server returns diagram sources apart from the
	 * html; they are rendered to SVG here (parent frame) and swapped into placeholders.
	 * ui.mermaid (~4MB) is loaded lazily, only when the document actually contains diagrams.
	 */
	function renderDiagrams(html: string, diagrams: string[], cache?: DiagramCache): Promise<string>;

	/**
	 * The document is untrusted user content: it goes into a frame that runs no scripts and has no
	 * origin of its own, so nothing inside it can reach the page.
	 */
	function createMarkdownFrame(html: string, title: string): HTMLIFrameElement;

	class MarkdownDocumentError extends Error {
		/** Code of the first error of the server envelope; null for a network failure or an empty payload. */
		code: string | null;
		constructor(code: string | null, message?: string);
	}
}

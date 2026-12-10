export type TocItem = {
	slug: string,
	level: number,
	text: string,
};

// The part of the scroll area the table of contents may take: from its sticky top, measured from the
// top of the scroll area, down to the bottom of its visible height.
export type TocViewport = {
	top: number,
	height: number,
};

// What the preview card says about a section, built from its blocks by the editor.
export type TocPreview = {
	// The beginning of the text as plain text, already cut to the budget of the card.
	lead: string,
	leadKind: 'text' | 'table' | 'code' | 'file' | 'figure' | 'none',
	// The same drawn with its formatting, and the table, code or file it comes to, for a lead of kind 'text',
	// 'table', 'code' or 'file'. Built by the editor, never taken from the live document; it may use
	// the `note-document-toc-preview__*` classes, the classes of the editor's prose, mention chips, code tokens and
	// icons, `[data-note-date]`, a table with `data-rows`, the number of its rows in the document, and `pre > code`.
	content: Node | null,
	// No blocks of its own: only subsections, or nothing at all.
	bare: boolean,
	// The picture the section begins with; `more` counts the pictures, videos and diagrams after it. A pending one
	// is drawn by `draw` when asked, the preview is asked for again after.
	thumb: {
		src: string,
		kind: 'image' | 'video' | 'diagram',
		duration: number | null,
		more: number,
		pending: boolean,
		draw: (() => Promise<unknown>) | null,
		// Width to height, when the editor knows it; otherwise the card learns it from the picture.
		ratio: number | null,
		// The address of a video with no picture of its own: the card shows its first frame.
		video?: string,
	} | null,
	// The kind of the first picture, video or diagram of the section, named where it has no text and no picture.
	holds: 'image' | 'video' | 'diagram' | null,
};

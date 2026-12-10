export const MARKDOWN_FILE_EXTENSION = '.md';
export const MARKDOWN_FILE_MAX_BYTES = 1_048_576;
// One selection can carry an unbounded number of files, and each valid one becomes its own sequential
// create request; bulk migration goes through the import flow instead.
export const MARKDOWN_FILE_LIMIT = 50;

export type MarkdownFileEntry = {
	file: File,
	title: string,
};

export type ImportFormat = {
	extension: string,
	accept: string,
	maxBytes: number,
	label: string,
};

export const MARKDOWN_IMPORT_FORMAT: ImportFormat = Object.freeze({
	extension: MARKDOWN_FILE_EXTENSION,
	accept: MARKDOWN_FILE_EXTENSION,
	maxBytes: MARKDOWN_FILE_MAX_BYTES,
	label: MARKDOWN_FILE_EXTENSION,
});

export type ArticleImportReader = 'markdown' | 'text' | 'csv' | 'server' | 'pdf';

export type ArticleImportFormat = {
	extensions: string[],
	maxBytes: number,
	label: string,
	reader: ArticleImportReader,
};

const ARTICLE_IMPORT_MAX_BYTES = 1_048_576;
const ARTICLE_IMPORT_SERVER_MAX_BYTES = 5 * 1_048_576;
const ARTICLE_IMPORT_DOCX_MAX_BYTES = 20 * 1_048_576;
const ARTICLE_IMPORT_PDF_MAX_BYTES = 20 * 1_048_576;

function format(
	extensions: string[],
	reader: ArticleImportReader,
	maxBytes: number = ARTICLE_IMPORT_MAX_BYTES,
): ArticleImportFormat
{
	return Object.freeze({
		extensions: [...extensions],
		maxBytes,
		label: extensions[0],
		reader,
	});
}

export const ARTICLE_IMPORT_FORMATS: ReadonlyArray<ArticleImportFormat> = Object.freeze([
	format(['.md'], 'markdown'),
	format(['.txt'], 'text'),
	format(['.csv'], 'csv'),
	format(['.html', '.htm'], 'server', ARTICLE_IMPORT_SERVER_MAX_BYTES),
	format(['.docx'], 'server', ARTICLE_IMPORT_DOCX_MAX_BYTES),
	format(['.pdf'], 'pdf', ARTICLE_IMPORT_PDF_MAX_BYTES),
]);

export function findArticleImportFormat(
	fileName: string,
	formats: ReadonlyArray<ArticleImportFormat> = ARTICLE_IMPORT_FORMATS,
): ArticleImportFormat | null
{
	const name = String(fileName ?? '').toLowerCase();

	return formats.find((item) => item.extensions.some((extension) => {
		return name.length > extension.length && name.endsWith(extension);
	})) ?? null;
}

function extensionsOf(formats: ReadonlyArray<ArticleImportFormat>): string[]
{
	return formats.flatMap((item) => item.extensions);
}

export function articleImportAccept(formats: ReadonlyArray<ArticleImportFormat> = ARTICLE_IMPORT_FORMATS): string
{
	return extensionsOf(formats).join(',');
}

export function articleImportLabel(formats: ReadonlyArray<ArticleImportFormat> = ARTICLE_IMPORT_FORMATS): string
{
	return extensionsOf(formats).join(', ');
}

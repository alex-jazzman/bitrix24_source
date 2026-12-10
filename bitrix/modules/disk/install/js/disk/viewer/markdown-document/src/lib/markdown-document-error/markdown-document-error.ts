export class MarkdownDocumentError extends Error
{
	/** Code of the first error of the server envelope; null for a network failure or an empty payload. */
	code: string | null;

	constructor(code: string | null, message: string = 'Markdown document is not available')
	{
		super(message);
		this.name = 'MarkdownDocumentError';
		this.code = code;
	}
}

export type MarkdownDocumentErrorDto = {
	code?: string | number | null,
	message?: string,
};

export type MarkdownDocumentResponseDto = {
	status?: string,
	data?: {
		html?: string,
		diagrams?: string[],
	} | null,
	errors?: MarkdownDocumentErrorDto[],
};

export type MarkdownDocumentPayload = {
	html: string,
	diagrams: string[],
};

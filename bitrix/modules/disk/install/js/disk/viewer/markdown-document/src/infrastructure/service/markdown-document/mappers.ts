import { Type } from 'main.core';

import { type MarkdownDocumentPayload, type MarkdownDocumentResponseDto } from './types';

export function mapErrorCode(response: MarkdownDocumentResponseDto | null): string | null
{
	const code = response?.errors?.[0]?.code;

	return Type.isStringFilled(code) ? code : null;
}

export function mapPayload(response: MarkdownDocumentResponseDto | null): MarkdownDocumentPayload | null
{
	const data = response?.data ?? null;
	const html = data?.html;
	if (data === null || !Type.isStringFilled(html))
	{
		return null;
	}

	const diagrams = data.diagrams;

	return {
		html,
		diagrams: Type.isArray(diagrams) ? diagrams.filter((source) => Type.isString(source)) : [],
	};
}

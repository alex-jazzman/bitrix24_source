import { ajax as Ajax, Type } from 'main.core';

import { MarkdownDocumentError } from '../../../lib/markdown-document-error/markdown-document-error';
import { mapErrorCode, mapPayload } from './mappers';
import { type MarkdownDocumentPayload, type MarkdownDocumentResponseDto } from './types';

type AjaxFailure = {
	xhr?: {
		responseText?: string,
	},
};

/** Requests the rendered document (API-01: disk.version.showMarkdown / disk.file.showMarkdown). */
export async function fetchMarkdownDocument(url: string): Promise<MarkdownDocumentPayload>
{
	let response: MarkdownDocumentResponseDto | null = null;
	try
	{
		response = await Ajax.promise({
			url,
			method: 'GET',
			dataType: 'json',
		});
	}
	catch (failure)
	{
		throw new MarkdownDocumentError(mapErrorCode(parseFailureBody(failure as AjaxFailure | null)));
	}

	if (response?.status === 'error')
	{
		throw new MarkdownDocumentError(mapErrorCode(response));
	}

	const payload = mapPayload(response);
	if (payload === null)
	{
		throw new MarkdownDocumentError(null, 'Empty markdown render response');
	}

	return payload;
}

// A non-2xx answer of the engine still carries its envelope in the body.
function parseFailureBody(failure: AjaxFailure | null): MarkdownDocumentResponseDto | null
{
	const body = failure?.xhr?.responseText;
	if (!Type.isStringFilled(body))
	{
		return null;
	}

	try
	{
		return JSON.parse(body);
	}
	catch
	{
		return null;
	}
}

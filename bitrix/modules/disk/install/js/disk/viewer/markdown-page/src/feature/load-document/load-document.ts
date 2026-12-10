import { Type } from 'main.core';
import {
	loadMarkdownRender,
	MarkdownDocumentError,
	type MarkdownDocumentPayload,
	renderDiagramBlocks,
} from 'disk.viewer.markdown-document';

export type LoadDocumentResult = {
	success: true,
	// the render of the server: the diagrams are still placeholders and sources
	render: MarkdownDocumentPayload,
	// the drawn diagrams of the render, in the order of its placeholders
	blocks: string[],
} | {
	success: false,
	// the code of the envelope; null for a network failure, an empty answer or no address at all
	errorCode: string | null,
};

/** Never rejects: every way the document fails to arrive ends in a result the page can show. */
export async function loadDocument(contentUrl: string): Promise<LoadDocumentResult>
{
	if (!Type.isStringFilled(contentUrl))
	{
		return { success: false, errorCode: null };
	}

	try
	{
		const render = await loadMarkdownRender(contentUrl);

		return { success: true, render, blocks: await renderDiagramBlocks(render.diagrams) };
	}
	catch (error)
	{
		return { success: false, errorCode: error instanceof MarkdownDocumentError ? error.code : null };
	}
}

import { fetchMarkdownDocument } from '../../infrastructure/service/markdown-document/markdown-document';
import { type MarkdownDocumentPayload } from '../../infrastructure/service/markdown-document/types';
import { renderDiagrams } from '../render-diagrams/render-diagrams';

/**
 * Rejects with MarkdownDocumentError only when the document can't be fetched;
 * diagram failures degrade inside renderDiagrams().
 */
export async function loadMarkdownDocument(url: string): Promise<string>
{
	const { html, diagrams } = await loadMarkdownRender(url);

	return renderDiagrams(html, diagrams);
}

/**
 * The render of the server as it came: the html with the placeholders of its diagrams and their sources.
 * Rejects with MarkdownDocumentError when the document can't be fetched.
 */
export function loadMarkdownRender(url: string): Promise<MarkdownDocumentPayload>
{
	return fetchMarkdownDocument(url);
}

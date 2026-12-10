import { type AjaxControllerClient } from 'note.client';

import { type MarkdownFileEntry } from '../../const/markdown-file';
import { type CreatedDocumentDto } from '../../infrastructure/service/document-service/types';
import { createDocument } from '../create-document/create-document';

export type CreateDocumentsFromMarkdownFilesParams = {
	collectionId: number,
	parentId?: number | null,
	entries: MarkdownFileEntry[],
	onCreated?: (dto: CreatedDocumentDto, entry: MarkdownFileEntry) => void | Promise<void>,
	client?: AjaxControllerClient | null,
};

export type MarkdownFilesImportResult = {
	created: number,
	total: number,
};

// One request at a time, in the order of the entries. A failed file does not stop the rest and the
// documents already created are not rolled back.
export async function createDocumentsFromMarkdownFiles({
	collectionId,
	parentId = null,
	entries,
	onCreated,
	client = null,
}: CreateDocumentsFromMarkdownFilesParams): Promise<MarkdownFilesImportResult>
{
	let created = 0;
	for (const entry of entries)
	{
		try
		{
			// eslint-disable-next-line no-await-in-loop
			const markdown = await entry.file.text();
			// eslint-disable-next-line no-await-in-loop
			const dto = await createDocument({ collectionId, parentId, title: entry.title, markdown, client });
			if (onCreated)
			{
				// eslint-disable-next-line no-await-in-loop
				await onCreated(dto, entry);
			}
			created += 1;
		}
		catch
		{
			// Counted as a failure of this file only.
		}
	}

	return { created, total: entries.length };
}

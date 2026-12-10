import { type AjaxControllerClient } from 'note.client';

import { DocumentService } from '../../infrastructure/service/document-service/document-service';
import { type CreatedDocumentDto } from '../../infrastructure/service/document-service/types';

export type CreateDocumentParams = {
	collectionId: number,
	parentId?: number | null,
	title?: string,
	markdown?: string,
	client?: AjaxControllerClient | null,
};

// A NoteRequestError of the client is passed through as is: the caller decides how to show it.
export function createDocument({
	collectionId,
	parentId = null,
	title = '',
	markdown = '',
	client = null,
}: CreateDocumentParams): Promise<CreatedDocumentDto>
{
	return new DocumentService(client).create({ collectionId, parentId, title, markdown });
}

import { getNoteClient, type AjaxControllerClient } from 'note.client';

import { type CreatedDocumentDto, type CreateDocumentPayload } from './types';

export class DocumentService
{
	#client: AjaxControllerClient;

	constructor(client: AjaxControllerClient | null = null)
	{
		this.#client = client ?? getNoteClient();
	}

	create(payload: CreateDocumentPayload): Promise<CreatedDocumentDto>
	{
		return this.#client.run('note.infrastructure.DocumentController.create', {
			collectionId: payload.collectionId,
			parentId: payload.parentId,
			title: payload.title,
			markdown: payload.markdown,
		});
	}
}

import { Type } from 'main.core';
import { getNoteClient } from 'note.client';

const ACTION_LIST = 'note.infrastructure.DocumentController.listSharedWithMe';

export type SharedDocument = {
	id: number,
	parentId: number | null,
	title: string,
	position: number,
	updatedAt: ?string,
	hasChildren: boolean,
	excerpt: string,
	author: ?{ id: number, name: string, photoUrl: ?string, color: ?string, isSystem?: boolean },
};

export type SharedListResult = {
	items: SharedDocument[],
	nextCursor: ?Object,
};

type ApiClient = {
	run(action: string, data?: Object): Promise<mixed>,
};

export class SharedService
{
	// The page builds the service itself, so the client comes from the module point of note.client.
	#client: ApiClient = getNoteClient();

	async list({ limit = 50, afterCursor = null }: { limit?: number, afterCursor?: ?Object } = {}): Promise<SharedListResult>
	{
		const data = await this.#client.run(ACTION_LIST, {
			limit,
			afterCursor: afterCursor || null,
		});
		const documents = Type.isPlainObject(data) && Array.isArray(data.documents) ? data.documents : [];

		return {
			items: documents.map((doc) => ({
				id: Number(doc.id) || 0,
				parentId: doc.parentId == null ? null : Number(doc.parentId),
				title: String(doc.title || ''),
				position: Number(doc.position) || 0,
				updatedAt: doc.updatedAt ? String(doc.updatedAt) : null,
				hasChildren: Boolean(doc.hasChildren),
				excerpt: String(doc.excerpt || ''),
				author: Type.isPlainObject(doc.author)
					? {
						id: Number(doc.author.id) || 0,
						name: String(doc.author.name || ''),
						photoUrl: doc.author.photoUrl ? String(doc.author.photoUrl) : null,
						color: doc.author.color ? String(doc.author.color) : null,
						isSystem: doc.author.isSystem === true,
					}
					: null,
			})),
			nextCursor: Type.isPlainObject(data?.nextCursor) ? data.nextCursor : null,
		};
	}
}

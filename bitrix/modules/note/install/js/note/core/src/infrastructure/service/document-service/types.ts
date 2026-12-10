// The raw answer of DocumentController.create, as the server sends it.
export type CreatedDocumentDto = {
	id?: number | string,
	collectionId?: number | string,
	parentId?: number | string | null,
	title?: string,
	position?: number | string,
	hasChildren?: boolean,
	isArchived?: boolean,
	[key: string]: unknown,
};

export type CreateDocumentPayload = {
	collectionId: number,
	parentId: number | null,
	title: string,
	markdown: string,
};

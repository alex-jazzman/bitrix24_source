// The answers of note.infrastructure.TemplateController, as the server sends them.

export type TemplateItemDto = {
	id: number,
	title: string,
	emoji: string | null,
	description: string,
	// The first lines of the text, stripped of markup like the search does: the preview of a card.
	excerpt: string,
	// The address of the first picture of the excerpt by the id of its file (an `image <id>` line).
	imageUrls: Record<string, string>,
	sourceTitle: string,
	updatedAt: string,
	authorId: number,
	authorName: string,
	authorPhotoUrl: string | null,
	// The identity color of the author, for an avatar without a photo.
	authorColor: string,
	isPublic: boolean,
	// The owner and the portal administrator manage a template; the others only see and use it.
	canManage: boolean,
};

// Mine: the templates of the person; all: the public ones (and every one for the portal administrator).
export type TemplateListScope = 'mine' | 'all';

// Where the next page of a list starts; the window hands it back as it came.
export type TemplateListCursor = {
	updatedAt: string,
	id: number,
};

export type TemplateListDto = {
	// Null on the last page.
	nextCursor: TemplateListCursor | null,
	templates: TemplateItemDto[],
};

export type SaveTemplatePayload = {
	sourceDocumentId: number,
	markdown: string,
	fileIds: number[],
	diskObjectIds: number[],
	snapshotMode: string,
};

export type CopiedFileDto = {
	originalFileId: number,
	fileId: number,
};

// Every save makes a new template.
export type SaveTemplateResult = {
	template: { id: number, title: string },
	files: CopiedFileDto[],
	skipped: number[],
	markdownChecksum: string,
};

// The new empty personal template "Untitled".
export type CreatedTemplateDto = {
	id: number,
	title: string,
};

export type TemplateVisibilityDto = {
	id: number,
	isPublic: boolean,
};

// The text of a template as its preview holds it, taken the way a duplicate takes it: what "Use" puts
// into the article is what the preview showed.
export type TemplateSnapshot = {
	markdown: string,
	fileIds: number[],
	diskObjectIds: number[],
	snapshotMode: string,
};

export type PreparedApplyDto = {
	markdown: string,
	title: string,
	emoji: string | null,
	files: CopiedFileDto[],
	skipped: number[],
};

// The meta of an article made out of a template, as the create of a document answers it.
export type CreatedFromTemplateDto = {
	id: number,
	collectionId: number,
	parentId: number | null,
	title: string,
	emoji: string | null,
	position: number,
	isArchived: boolean,
	isTitleDefault: boolean,
	// The rows of the level renumbered to make room at its end, the new article among them.
	affectedPositions: Array<{ id: number, position: number }>,
};

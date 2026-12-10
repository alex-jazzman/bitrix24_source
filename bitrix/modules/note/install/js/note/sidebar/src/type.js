export type Collection = {
	id: number,
	name: string,
	position: number,
	canEditCollection: boolean,
	canManagePermissions: boolean,
	hasDescription: boolean,
	mainDocumentId: number,
};

export type SidebarDocument = {
	id: number,
	collectionId: number,
	parentId: number | null,
	title: string,
	collectionTitle: string,
	position: number,
	hasChildren: boolean,
	childCount: number,
	isArchived: boolean,
};

export type GlobalPermissions = {
	canEditCollections: boolean,
	canEditGlobalPermissions: boolean,
	canImport: boolean,
	canImportWiki: boolean,
	canImportLanding: boolean,
	canImportOutline: boolean,
	hasUnfinishedOutlineImport: boolean,
	hasManageableCollection: boolean,
	canOfferMigrator: boolean,
	canInstallMarketApps: boolean,
	migratorUrl: string,
};

// Right and state of the knowledge base a row of the favorites or notifications list stands in, as
// the server answers them; `rightsPending` is the client's own mark while that answer is being re-read.
export type RowRightsFields = {
	canEditCollection: boolean,
	// EDIT on the document of the row: renaming it.
	canEdit: boolean,
	canManagePermissions: boolean,
	isArchived: boolean,
	collectionArchived: boolean,
	rightsPending: boolean,
};

export type DocumentPathAncestor = {
	id: number,
	title: string,
	emoji: string | null,
};

// Where a moved document stands now, from the answer to the move itself.
export type MovedDocumentPath = {
	ancestors: DocumentPathAncestor[],
	collectionTitle: string,
	collectionEmoji: string | null,
	collectionState: string,
};

// Crumbs of a document read without its content. A document seen through a personal grant names its
// base as sharedCollectionId and carries a chain cut at the first hidden ancestor.
export type DocumentPath = {
	collectionId: number | null,
	sharedCollectionId: number | null,
	collectionTitle: string,
	collectionEmoji: string | null,
	collectionState: string,
	parentId: number | null,
	ancestors: DocumentPathAncestor[],
};

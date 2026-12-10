export type PermissionRowDto = {
	subjectCode: string,
	level: string,
	// Present on document responses; absent on collection payloads.
	scope?: string,
	inherited?: boolean,
	sourceDocumentId?: number | null,
	sourceDocumentTitle?: string,
	name?: string,
};

export type PermissionsDto = {
	policyLevel?: string,
	permissions?: PermissionRowDto[],
};

export type CollectionGrantDto = {
	subjectCode: string,
	level: string,
};

export type DocumentGrantDto = CollectionGrantDto & {
	scope: string,
};

/**
 * Body of a save. `policyLevel` rides only with a collection: an article has no "all employees"
 * policy, and its grants carry a scope instead.
 */
export type SavePermissionsDto = {
	policyLevel?: string,
	permissions: Array<CollectionGrantDto | DocumentGrantDto>,
};

export type CollectionDto = {
	id: number,
	name?: string,
	position?: number,
};

export type CollectionModel = {
	id: number,
	name: string,
	position: number,
};

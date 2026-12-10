declare type LibrarySourceCode = 'chat_main' | 'chat_sidebar' | 'chat_mobile';

declare type ScenarioRecordTypeCode = 'system' | 'personal';

declare type ScenarioRecord = {
	id: string,
	version: number,
	type: ScenarioRecordTypeCode,
	title: string,
	instructionPreview: string,
	isNew?: boolean,
	isFavorite: boolean,
};

declare type ScenarioRecords = { [id: string]: ScenarioRecord };

declare type CatalogSections = {
	recent: string[],
	frequent: string[],
	favorite: string[],
	personal: string[],
	recommended: string[],
};

declare type CatalogCluster = {
	code: string,
	title: string,
	sort: number,
	items: string[],
};

declare type CatalogResponse = {
	sections: CatalogSections,
	clusters: CatalogCluster[],
	items: ScenarioRecords,
};

declare type CatalogResult = CatalogResponse | { error: CatalogRefusal };

declare type SearchResponse = {
	items: ScenarioRecords,
	order: string[],
};

declare type SearchResult = SearchResponse | { error: CatalogRefusal };

declare type InstructionResult = string | { error: CatalogRefusal };

declare type FavoriteResponse = {
	id: string,
	isFavorite: boolean,
};

declare type FavoriteResult = FavoriteResponse | { error: CatalogRefusal };

declare type PickerRequest = {
	source: LibrarySourceCode,
};

declare type SearchRequest = {
	query: string,
	source: LibrarySourceCode,
};

declare type FavoriteRequest = {
	id: string,
};

declare type PersonalDraft = {
	title: string,
	instruction: string,
};

declare type CatalogRefusal = {
	message: string,
	code: string,
};

declare type PersonalWriteResult = {
	item?: ScenarioRecord,
	error?: CatalogRefusal,
};

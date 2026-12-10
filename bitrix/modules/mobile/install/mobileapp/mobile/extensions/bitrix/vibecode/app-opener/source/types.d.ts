declare type VibeCodeAppSourceV1 = Readonly<{
	section: string,
	subSection: string,
}>;

declare const VibeCodeAppSource: Readonly<{
	CHAT_RECENT: VibeCodeAppSourceV1,
	FOLDER_APPS: VibeCodeAppSourceV1,
	LINK_DIRECT: VibeCodeAppSourceV1,
}>;

declare const CATALOG_SOURCE_SECTION: 'catalog';

declare const CATALOG_SOURCE_SUB_SECTIONS: ReadonlyArray<string>;

export {
	CATALOG_SOURCE_SECTION,
	CATALOG_SOURCE_SUB_SECTIONS,
	VibeCodeAppSource,
	VibeCodeAppSourceV1,
};

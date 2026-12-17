declare type RecordOpenOutcomeV1 = {
	isSuccess: boolean,
};

declare type CatalogSourceV1 = {
	section: string,
	subSection: string,
};

declare type CatalogLaunchV1 = {
	appId: number,
	source: CatalogSourceV1,
	id: string,
	event: 'app_open' | 'chat_open',
};

declare const VibeCodeAppSource: Readonly<{
	CHAT_RECENT: Readonly<CatalogSourceV1>,
	FOLDER_APPS: Readonly<CatalogSourceV1>,
	LINK_DIRECT: Readonly<CatalogSourceV1>,
}>;

declare class AppPage extends LayoutComponent<{ url: string }, {}>
{}

declare class VibeCodeAppOpener
{
	static recordOpen(catalogItemId: number | string): Promise<RecordOpenOutcomeV1>;
	static open(options: {
		catalogItemId: number | string,
		title?: string,
		source?: CatalogSourceV1,
	}): Promise<RecordOpenOutcomeV1>;
}

declare function catalogSource(selection: string): CatalogSourceV1;

declare function normalizeCatalogSource(source?: CatalogSourceV1): CatalogSourceV1;

declare function sendCatalogEvent(
	event: string,
	status: 'attempt' | 'success' | 'error',
	source?: CatalogSourceV1,
	appId?: number,
	launchId?: string,
): void;

declare function startCatalogLaunch(
	appId: number,
	source?: CatalogSourceV1,
	event?: 'app_open' | 'chat_open',
): CatalogLaunchV1;

declare function finishCatalogLaunch(launch: CatalogLaunchV1, status: 'success' | 'error'): void;

declare function openAppPage(
	catalogItemId: number | string,
	options?: { title?: string },
): boolean;

declare function openInApp(
	url: string,
	options?: { title?: string, componentCode?: string },
): void;

export {
	AppPage,
	CatalogLaunchV1,
	CatalogSourceV1,
	RecordOpenOutcomeV1,
	VibeCodeAppOpener,
	VibeCodeAppSource,
	catalogSource,
	finishCatalogLaunch,
	normalizeCatalogSource,
	openAppPage,
	openInApp,
	sendCatalogEvent,
	startCatalogLaunch,
};

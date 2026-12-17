/* eslint-disable */
declare global {
	namespace BX.Vibecodeconnector {
		type CatalogSource = {
			section: string;
			subSection: string;
		};

		type CatalogLaunch = {
			appId: number;
			source: CatalogSource;
			id: string;
			event: 'app_open' | 'chat_open';
		};

		function catalogSource(selection: string): CatalogSource;

		function sourceFromAnchor(anchor: Element | null): CatalogSource;

		function sendCatalogEvent(event: string, status: 'attempt' | 'success' | 'error', source?: CatalogSource, appId?: number, launchId?: string): void;

		function startCatalogLaunch(appId: number, source?: CatalogSource, event?: 'app_open' | 'chat_open'): CatalogLaunch;

		function finishCatalogLaunch(launch: CatalogLaunch, status: 'success' | 'error'): void;

		class CatalogCardObserver {
			constructor();
			observe(node: Element, appId: number, source: CatalogSource): void;
			reset(): void;
			destroy(): void;
		}
	}
}

export {};

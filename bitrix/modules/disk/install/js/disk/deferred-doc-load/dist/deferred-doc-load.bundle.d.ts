/* eslint-disable */
declare namespace BX.Disk {
	class DeferredDocLoad {
		private static readonly LOAD_DELAY;
		private static loaded;
		private static timeoutId;
		private static immediateLoadLinkId;
		private static visibilityHandler;
		static render(selector: string): void;
		static maybeLoadDocument(): void;
		static loadDocument(): void;
		static showStub(selector: string): void;
		private static reset;
		private static startCountdown;
		private static stopCountdown;
		private static openNow;
		private static renderStub;
		private static initLoadLink;
		static getUriToLoad(): string;
	}
}

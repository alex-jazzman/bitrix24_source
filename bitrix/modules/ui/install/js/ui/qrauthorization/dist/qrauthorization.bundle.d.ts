/* eslint-disable */
declare global {
	namespace BX.UI {
		type QrAuthorizationOptions = {
			title?: QrAuthorizationText | null;
			content?: string | null;
			bottomText?: QrAuthorizationText | null;
			showFishingWarning?: boolean;
			showBottom?: boolean;
			helpLink?: string | null;
			helpCode?: string | number | null;
			qr?: string | null;
			popupParam?: QrAuthorizationPopupOptions | null;
			intent?: string | null;
			payload?: QrAuthorizationPayload | null;
		};

		type QrAuthorizationText = string | {
			text: string;
			size?: string;
		};

		type QrAuthorizationPopupOptions = Pick<BX.Main.PopupOptions, 'className' | 'width' | 'closeByEsc' | 'overlay' | 'autoHide'>;

		type QrAuthorizationPayload = Record<string, unknown>;

		type QrAuthorizationRequestData = {
			intent: string;
			ttl: number;
			payload?: QrAuthorizationPayload;
		};

		class QrAuthorization {
			title: QrAuthorizationText | null;
			content: string | null;
			bottomText: QrAuthorizationText | null | undefined;
			qr: string | null;
			popupParam: QrAuthorizationPopupOptions | null;
			showFishingWarning: boolean;
			showBottom: boolean;
			helpLink: string | null;
			helpCode: string | number | null;
			intent: string;
			payload: QrAuthorizationPayload | null;
			popup: BX.Main.Popup | null;
			loader: BX.Loader | null;
			ttl: number;
			ttlInterval: ReturnType<typeof setInterval> | null;
			qrNode: HTMLElement | null;
			successNode: HTMLElement | null;
			loadingNode: HTMLElement | null;
			isSubscribe: boolean;
			isOpen: boolean;
			unsubscribe: (() => void) | null;
			issuedLinks: string[];
			isScanned: boolean;
			constructor(options?: QrAuthorizationOptions);
			static normalizeTtl(value: unknown): number;
			createQrCodeImage(): void;
			getRequestData(): QrAuthorizationRequestData;
			subscribe(): void;
			stopListening(): void;
			isOwnHash(hash: unknown): boolean;
			getQrNode(): HTMLElement;
			getPopup(): BX.Main.Popup;
			renderTitle(): string;
			renderFishingWarning(): HTMLElement | string;
			renderBottom(): HTMLElement | string;
			renderHelpLink(): HTMLElement | string;
			success(): void;
			stopReissue(): void;
			getSuccessNode(): HTMLElement;
			loading(): void;
			getLoadingNode(): HTMLElement;
			getLoader(): BX.Loader;
			showLoader(): void;
			hideLoader(): void;
			clean(): void;
			show(): void;
			close(): void;
			destroy(): void;
		}
	}
}

export {};

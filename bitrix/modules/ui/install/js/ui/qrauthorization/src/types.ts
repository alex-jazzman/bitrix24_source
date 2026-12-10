import { type PopupOptions } from 'main.popup';

export type QrAuthorizationText = string | { text: string; size?: string };

export type QrAuthorizationPayload = Record<string, unknown>;

export type QrAuthorizationPopupOptions = Pick<
	PopupOptions,
	'className' | 'width' | 'closeByEsc' | 'overlay' | 'autoHide'
>;

export type QrAuthorizationOptions = {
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

export type QrAuthorizationRequestData = {
	intent: string;
	ttl: number;
	payload?: QrAuthorizationPayload;
};

/**
 * The globals of the environment the notifier works in: the Bitrix24 desktop application and the messenger.
 * Only the members this extension uses are described.
 */
export type DesktopSystem = {
	GetProperty(name: 'versionParts'): Array<number | string>;
	NotificationCreate(uid: string): void;
	NotificationAddText(uid: string, text: string): void;
	NotificationAddImage(uid: string, url: string): void;
	NotificationAddInput(uid: string, placeholder: string, action: string): void;
	NotificationAddAction(uid: string, title: string, action: string): void;
	NotificationSetExpiration(uid: string, lifetime: number): void;
	NotificationShow(uid: string): void;
};

export type Messenger = {
	desktopStatus?: boolean;
};

export type DesktopUtils = {
	runningCheck(onRunning: () => void, onNotRunning: () => void): void;
};

export type Desktop = {
	apiReady?: boolean;
};

/** The payload of the `BXNotification*` window events of the desktop application. */
export type DesktopNotificationEvent = CustomEvent<Array<string | undefined>>;

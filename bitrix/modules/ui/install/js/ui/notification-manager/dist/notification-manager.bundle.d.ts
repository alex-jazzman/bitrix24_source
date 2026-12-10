/* eslint-disable */
declare global {
	namespace BX.UI.NotificationManager {
		type NotificationOptions = {
			id: string;
			category?: string;
			title?: string;
			text?: string;
			icon?: string;
			inputPlaceholderText?: string;
			button1Text?: string;
			button2Text?: string;
		};

		/** The data of the `click` event: the id the notification was sent with. */
		type NotificationClickData = {
			id: string;
		};

		/** The data of the `action` event: a button was pressed or a reply was sent. */
		type NotificationActionData = {
			id: string;
			action: string;
			userInput?: string;
		};

		/** The data of the `close` event. */
		type NotificationCloseData = {
			id: string;
			reason: string;
		};

		const Notifier: Notifier$1;

		/**
		 * @memberof BX.UI.NotificationManager
		 */
		class Notification {
			static SEPARATOR: string;
			uid: string;
			category: string;
			title: string;
			text: string;
			icon: string;
			inputPlaceholderText: string | undefined;
			button1Text: string | undefined;
			button2Text: string | undefined;
			constructor(options: NotificationOptions);
			static encodeIdToUid(id: string): string;
			static decodeUidToId(uid: string): string;
			setUid(id: unknown): void;
			getUid(): string;
			getId(): string;
			setCategory(category: unknown): void;
			getCategory(): string;
			setTitle(title: unknown): void;
			getTitle(): string;
			setText(text: unknown): void;
			getText(): string;
			setIcon(icon: unknown): void;
			getIcon(): string;
			setInputPlaceholderText(inputPlaceholderText: unknown): void;
			getInputPlaceholderText(): string | undefined;
			createButtons(button1Text: unknown, button2Text: unknown): void;
			setButton1Text(button1Text: unknown): void;
			getButton1Text(): string | undefined;
			setButton2Text(button2Text: unknown): void;
			getButton2Text(): string | undefined;
		}
	}
}

type ProviderOptions = {
	eventNamespace?: string;
};

type BrowserPageNotifyOptions = BX.UI.Notification.NotifyOptions & {
	data: BrowserNotificationData;
	actions: BX.UI.Notification.ActionOptions[];
};

type BrowserNotificationData = {
	title: string;
	text: string;
	icon: string;
	inputPlaceholderText?: string;
	closedByUserHandler?: () => void;
	clickHandler?: () => void;
	contextClickHandler?: () => void;
	userInputHandler?: (userInput: string) => void;
};

type BroadcastMessage = {
	action: string;
	uid?: string;
};

/** The payload of the `BXNotification*` window events of the desktop application. */
type DesktopNotificationEvent = CustomEvent<Array<string | undefined>>;

/**
 * @memberof BX.UI.NotificationManager
 */
declare class Notifier$1 {
	static EVENT_NAMESPACE: string;
	static PROVIDER_OPTIONS: ProviderOptions;
	provider: BaseProvider;
	browserProvider: BrowserPageProvider | null;
	desktopProvider: DesktopProvider | null;
	constructor();
	createProvider(): BaseProvider;
	notify(notificationOptions: BX.UI.NotificationManager.NotificationOptions): void;
	sendNotification(notification: BX.UI.NotificationManager.Notification): void;
	notifyViaBrowserProvider(notificationOptions: BX.UI.NotificationManager.NotificationOptions): void;
	notifyViaDesktopProvider(notificationOptions: BX.UI.NotificationManager.NotificationOptions): void;
	subscribe(eventName: string, handler: (event: BX.Event.BaseEvent) => void): void;
	unsubscribe(eventName: string, handler: (event: BX.Event.BaseEvent) => void): void;
}

declare class BaseProvider<NativeNotification = unknown> extends BX.Event.EventEmitter {
	static NOTIFICATION_LIFETIME: number;
	constructor(options?: ProviderOptions);
	convertNotificationToNative(notification: BX.UI.NotificationManager.Notification): NativeNotification;
	sendNotification(nativeNotification: NativeNotification): void;
	canSendNotification(notification: BX.UI.NotificationManager.Notification): boolean;
	notify(notification: BX.UI.NotificationManager.Notification): void;
	notificationClick(uid?: string): void;
	notificationAction(uid?: string, action?: string, userInput?: string | null): void;
	notificationClose(uid?: string, reason?: string): void;
}

declare class BrowserPageProvider extends BaseProvider<BrowserPageNotifyOptions> {
	static BROADCAST_CHANNEL: string;
	static MESSAGE_TYPE: {
		closeNotification: string;
		closeAllNotifications: string;
	};
	static autoHideDelay: number;
	broadcastChannel: BroadcastChannel | null;
	constructor(options?: ProviderOptions);
	setBroadcast(): void;
	convertNotificationToNative(notification: BX.UI.NotificationManager.Notification): BrowserPageNotifyOptions;
	onBalloonClose(event: BX.UI.Notification.Event): void;
	postMessageToBroadcast(action: string, uid?: string): void;
	handleMessageEvent(event: MessageEvent<BroadcastMessage>): void;
	findBalloonById(id: string): BX.UI.Notification.Balloon | null;
	closeNotification(balloon: BX.UI.Notification.Balloon): void;
	closeAllNotifications(): void;
	sendNotification(notification: BrowserPageNotifyOptions): void;
	/**
	 * A balloon of the same category is updated in place and keeps the uid of the first notification,
	 * so the action reports the uid of the notification the button was made for.
	 */
	onNotificationAction(event: globalThis.Event, balloon: BX.UI.Notification.Balloon, action: BX.UI.Notification.Action, uid?: string): void;
}

declare class DesktopProvider extends BaseProvider<string> {
	constructor(options?: ProviderOptions);
	convertNotificationToNative(notification: BX.UI.NotificationManager.Notification): string;
	canSendNotification(notification: BX.UI.NotificationManager.Notification): boolean;
	sendNotification(notificationUid: string): void;
	registerEvents(): void;
	onNotificationClick(event: DesktopNotificationEvent): void;
	onNotificationAction(event: DesktopNotificationEvent): void;
	onNotificationClose(event: DesktopNotificationEvent): void;
}

export {};

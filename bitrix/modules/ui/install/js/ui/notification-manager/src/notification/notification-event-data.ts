/** The data of the `click` event: the id the notification was sent with. */
export type NotificationClickData = {
	id: string;
};

/** The data of the `action` event: a button was pressed or a reply was sent. */
export type NotificationActionData = {
	id: string;
	action: string;
	userInput?: string;
};

/** The data of the `close` event. */
export type NotificationCloseData = {
	id: string;
	reason: string;
};

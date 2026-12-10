import PushNotification from './notification/push-notification';

import type Notification from './notification/notification';
import type { NotificationOptions } from './notification/notification-options';

type NotifyParams = {
	notification?: NotificationOptions;
};

type NotificationSender = {
	sendNotification(notification: Notification): void;
};

export default class PullHandler
{
	#notifier: NotificationSender;

	/** The notifier is passed in: importing it here would make an import cycle with the notifier. */
	constructor(notifier: NotificationSender)
	{
		this.#notifier = notifier;
	}

	getModuleId(): string
	{
		return 'ui';
	}

	handleNotify(params: NotifyParams): void
	{
		const notification = params.notification;
		if (!notification)
		{
			throw new Error('NotificationManager: Incorrect notification format');
		}

		this.#notifier.sendNotification(new PushNotification(notification));
	}
}

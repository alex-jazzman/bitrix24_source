import { Type } from 'main.core';
import BaseProvider from './base';
import Notification from '../notification/notification';
import DesktopHelper from '../helpers/desktop';

type BrowserNotificationOptions = {
	title: string;
	options: NotificationOptions & { renotify?: boolean };
	onclick: (event: Event) => void;
};

export default class BrowserProvider extends BaseProvider<BrowserNotificationOptions>
{
	convertNotificationToNative(notification: Notification): BrowserNotificationOptions
	{
		const notificationOptions: BrowserNotificationOptions = {
			title: notification.getTitle(),
			options: {
				body: '',
				tag: notification.getUid(),
				renotify: true,
			},
			onclick: (event: Event) => {
				event.preventDefault();
				window.focus();

				this.notificationClick(notification.getUid());
			},
		};

		if (Type.isStringFilled(notification.getIcon()))
		{
			notificationOptions.options.icon = notification.getIcon();
		}

		if (Type.isStringFilled(notification.getText()))
		{
			notificationOptions.options.body = notification.getText();
		}

		return notificationOptions;
	}

	sendNotification(notificationOptions: BrowserNotificationOptions): void
	{
		if (!DesktopHelper.isRunningOnAnyDevice())
		{
			return;
		}

		DesktopHelper.checkRunningOnThisDevice()
			.then((isRunningOnThisDevice: boolean) => {
				if (isRunningOnThisDevice)
				{
					return;
				}

				const notification = new window.Notification(notificationOptions.title, notificationOptions.options);

				notification.onclick = notificationOptions.onclick;
			})
			.catch((error: unknown) => {
				// The desktop check needs the legacy messenger, and some browsers forbid the Notification constructor.
				console.warn('NotificationManager: cannot show a native browser notification.', error);
			});
	}
}

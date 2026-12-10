import { Type } from 'main.core';
import BaseProvider from './base';
import DesktopProvider from './desktop';
import Notification from '../notification/notification';
import NotificationAction from '../notification/notification-action';

import type { DesktopSystem } from '../helpers/environment';

declare const BXDesktopSystem: DesktopSystem;

export default class WindowsProvider extends DesktopProvider
{
	convertNotificationToNative(notification: Notification): string
	{
		if (!Type.isStringFilled(notification.getId()))
		{
			throw new Error('NotificationManager: You cannot send a notification without an ID.');
		}

		const notificationUid = notification.getUid();

		BXDesktopSystem.NotificationCreate(notificationUid);

		if (Type.isStringFilled(notification.getTitle()))
		{
			BXDesktopSystem.NotificationAddText(notificationUid, notification.getTitle());
		}

		if (Type.isStringFilled(notification.getText()))
		{
			BXDesktopSystem.NotificationAddText(notificationUid, notification.getText());
		}

		if (Type.isStringFilled(notification.getIcon()))
		{
			BXDesktopSystem.NotificationAddImage(notificationUid, notification.getIcon());
		}

		const inputPlaceholderText = notification.getInputPlaceholderText();
		if (Type.isStringFilled(inputPlaceholderText))
		{
			BXDesktopSystem.NotificationAddInput(
				notificationUid,
				inputPlaceholderText,
				NotificationAction.USER_INPUT,
			);
		}

		const button1Text = notification.getButton1Text();
		if (Type.isStringFilled(button1Text))
		{
			BXDesktopSystem.NotificationAddAction(
				notificationUid,
				button1Text,
				NotificationAction.BUTTON_1,
			);
		}

		const button2Text = notification.getButton2Text();
		if (Type.isStringFilled(button2Text))
		{
			BXDesktopSystem.NotificationAddAction(
				notificationUid,
				button2Text,
				NotificationAction.BUTTON_2,
			);
		}

		BXDesktopSystem.NotificationSetExpiration(notificationUid, BaseProvider.NOTIFICATION_LIFETIME);

		return notificationUid;
	}
}

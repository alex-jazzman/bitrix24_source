import { Event } from 'main.core';
import BaseProvider from './base';
import DesktopHelper from '../helpers/desktop';
import Notification from '../notification/notification';
import PushNotification from '../notification/push-notification';

import type { ProviderOptions } from './provider-options';
import type { DesktopNotificationEvent, DesktopSystem } from '../helpers/environment';

declare const BXDesktopSystem: DesktopSystem;

export default class DesktopProvider extends BaseProvider<string>
{
	constructor(options: ProviderOptions = {})
	{
		super(options);

		if (this.getEventNamespace())
		{
			this.registerEvents();
		}
	}

	convertNotificationToNative(notification: Notification): string
	{
		throw new Error('convertNotificationToNative() method must be implemented.');
	}

	canSendNotification(notification: Notification): boolean
	{
		// Desktop push & pull notifications, unlike regular ones, can be sent from only one tab to avoid duplication.
		return DesktopHelper.isMainTab() || !(notification instanceof PushNotification);
	}

	sendNotification(notificationUid: string): void
	{
		BXDesktopSystem.NotificationShow(notificationUid);
	}

	registerEvents(): void
	{
		Event.bind(window, 'BXNotificationClick', (event: globalThis.Event) => {
			this.onNotificationClick(event as DesktopNotificationEvent);
		});
		Event.bind(window, 'BXNotificationAction', (event: globalThis.Event) => {
			this.onNotificationAction(event as DesktopNotificationEvent);
		});
		Event.bind(window, 'BXNotificationDismissed', (event: globalThis.Event) => {
			this.onNotificationClose(event as DesktopNotificationEvent);
		});
	}

	onNotificationClick(event: DesktopNotificationEvent): void
	{
		const [id] = event.detail;

		this.notificationClick(id);
	}

	onNotificationAction(event: DesktopNotificationEvent): void
	{
		const [id, action, userInput] = event.detail;

		this.notificationAction(id, action, userInput);
	}

	onNotificationClose(event: DesktopNotificationEvent): void
	{
		const [id, reason] = event.detail;

		this.notificationClose(id, reason);
	}
}

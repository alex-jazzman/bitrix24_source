import { Type } from 'main.core';
import {
	Center,
	type Action,
	type ActionOptions,
	type Balloon,
	type Event as BalloonEvent,
	type NotifyOptions,
} from 'ui.notification';
import BaseProvider from './base';
import Notification from '../notification/notification';
import NotificationAction from '../notification/notification-action';
import NotificationCloseReason from '../notification/notification-close-reason';
import BrowserNotification from '../views/browser-notification/browser-notification';
import BrowserNotificationAction from '../views/browser-notification/browser-notification-action';

import type { ProviderOptions } from './provider-options';
import type { BrowserNotificationActionOptions } from '../views/browser-notification/browser-notification-action';
import type { BrowserNotificationData } from '../views/browser-notification/browser-notification';

type BroadcastMessage = {
	action: string;
	uid?: string;
};

export type BrowserPageNotifyOptions = NotifyOptions & {
	data: BrowserNotificationData;
	actions: ActionOptions[];
};

export default class BrowserPageProvider extends BaseProvider<BrowserPageNotifyOptions>
{
	static BROADCAST_CHANNEL = 'ui-notification-manager-channel';

	static MESSAGE_TYPE = {
		closeNotification: 'close-notification',
		closeAllNotifications: 'close-all-notifications',
	};

	static autoHideDelay = 6000;

	broadcastChannel: BroadcastChannel | null = null;

	constructor(options: ProviderOptions = {})
	{
		super(options);

		this.setBroadcast();
	}

	setBroadcast(): void
	{
		this.broadcastChannel = new BroadcastChannel(BrowserPageProvider.BROADCAST_CHANNEL);
		this.broadcastChannel.onmessage = (event: MessageEvent<BroadcastMessage>) => this.handleMessageEvent(event);
		this.postMessageToBroadcast(BrowserPageProvider.MESSAGE_TYPE.closeAllNotifications);
	}

	convertNotificationToNative(notification: Notification): BrowserPageNotifyOptions
	{
		if (!Type.isStringFilled(notification.getId()))
		{
			throw new Error('NotificationManager: You cannot send a notification without an ID.');
		}

		const closedByUserHandler = (): void => {
			this.notificationClose(notification.getUid(), NotificationCloseReason.CLOSED_BY_USER);
		};

		const clickHandler = (): void => {
			this.notificationClick(notification.getUid());
		};

		const contextClickHandler = (): void => {
			this.closeAllNotifications();
		};

		const userInputHandler = (userInput: string): void => {
			this.notificationAction(notification.getUid(), NotificationAction.BUTTON_1, userInput);
		};

		const balloonOptions: BrowserPageNotifyOptions = {
			id: notification.getUid(),
			category: notification.getCategory(),
			type: BrowserNotification,
			data: {
				title: notification.getTitle(),
				text: notification.getText(),
				icon: notification.getIcon(),
				closedByUserHandler,
				clickHandler,
				contextClickHandler,
				userInputHandler,
			},
			actions: [],
			width: 380,
			position: 'top-right',
			autoHideDelay: BrowserPageProvider.autoHideDelay,
			events: {
				onClose: (event) => {
					this.onBalloonClose(event);
				},
			},
		};

		if (notification.getInputPlaceholderText())
		{
			balloonOptions.data.inputPlaceholderText = notification.getInputPlaceholderText();

			return balloonOptions;
		}

		const showButton1 = Type.isStringFilled(notification.getButton1Text());
		const showButton2 = Type.isStringFilled(notification.getButton2Text());

		if (showButton1)
		{
			const action1Options: BrowserNotificationActionOptions = {
				id: NotificationAction.BUTTON_1,
				title: notification.getButton1Text(),
				events: {
					click: (event, balloon, action) => {
						this.onNotificationAction(event, balloon, action, notification.getUid());
					},
				},
			};

			if (showButton2)
			{
				action1Options.buttonType = BrowserNotificationAction.TYPE_ACCEPT;
			}

			balloonOptions.actions.push(action1Options);
		}

		if (showButton2)
		{
			const action2Options: BrowserNotificationActionOptions = {
				id: NotificationAction.BUTTON_2,
				title: notification.getButton2Text(),
				events: {
					click: (event, balloon, action) => {
						this.onNotificationAction(event, balloon, action, notification.getUid());
					},
				},
			};

			balloonOptions.actions.push(action2Options);
		}

		return balloonOptions;
	}

	onBalloonClose(event: BalloonEvent): void
	{
		const id = event.getBalloon()?.id;
		this.postMessageToBroadcast(BrowserPageProvider.MESSAGE_TYPE.closeNotification, id);
	}

	postMessageToBroadcast(action: string, uid: string = ''): void
	{
		if (action === BrowserPageProvider.MESSAGE_TYPE.closeNotification && !uid)
		{
			return;
		}

		const message: BroadcastMessage = {
			action,
			...(uid ? { uid } : {}),
		};

		this.broadcastChannel?.postMessage(message);
	}

	handleMessageEvent(event: MessageEvent<BroadcastMessage>): void
	{
		if (event.data.action === BrowserPageProvider.MESSAGE_TYPE.closeNotification)
		{
			const uid = event.data.uid ?? '';
			const id = Notification.decodeUidToId(uid);
			const balloon = this.findBalloonById(id);

			if (balloon === null)
			{
				return;
			}

			this.closeNotification(balloon);
		}
		else if (event.data.action === BrowserPageProvider.MESSAGE_TYPE.closeAllNotifications)
		{
			this.closeAllNotifications();
		}
	}

	findBalloonById(id: string): Balloon | null
	{
		const uid = Object.keys(Center.balloons).find((balloonUid) => Notification.decodeUidToId(balloonUid) === id);

		return uid ? Center.balloons[uid] : null;
	}

	closeNotification(balloon: Balloon): void
	{
		this.notificationClose(balloon.id, NotificationCloseReason.CLOSED_BY_USER);
		balloon.close();
	}

	closeAllNotifications(): void
	{
		Center.getDefaultStack()?.clear();
	}

	sendNotification(notification: BrowserPageNotifyOptions): void
	{
		Center.notify(notification);
	}

	/**
	 * A balloon of the same category is updated in place and keeps the uid of the first notification,
	 * so the action reports the uid of the notification the button was made for.
	 */
	onNotificationAction(event: Event, balloon: Balloon, action: Action, uid: string = balloon.id): void
	{
		balloon.close();
		this.notificationAction(uid, action.id);
	}
}

import 'pull.client';
import type { BaseEvent } from 'main.core.events';

import PullHandler from './pull-handler';
import DesktopHelper from './helpers/desktop';
import BrowserHelper from './helpers/browser';
import Notification from './notification/notification';
import NotificationEvent from './notification/notification-event';

import BaseProvider from './providers/base';
import DesktopProvider from './providers/desktop';
import MacProvider from './providers/mac';
import WindowsProvider from './providers/windows';
import LinuxProvider from './providers/linux';
import BrowserProvider from './providers/browser';
import BrowserPageProvider from './providers/browser-page';

import type { NotificationOptions } from './notification/notification-options';
import type { ProviderOptions } from './providers/provider-options';

/**
 * @memberof BX.UI.NotificationManager
 */
class Notifier
{
	static EVENT_NAMESPACE: string = 'BX.UI.NotificationManager';
	static PROVIDER_OPTIONS: ProviderOptions = {
		eventNamespace: Notifier.EVENT_NAMESPACE,
	};

	provider: BaseProvider;
	browserProvider: BrowserPageProvider | null = null;
	desktopProvider: DesktopProvider | null = null;
	#subscriptions: Array<[string, (event: BaseEvent) => void]> = [];

	constructor()
	{
		this.provider = this.createProvider();
		BX.PULL?.subscribe(new PullHandler(this));
	}

	createProvider(): BaseProvider
	{
		if (DesktopHelper.isSupportedDesktopApp() && DesktopHelper.isMac() && DesktopHelper.getApiVersion() >= 73)
		{
			return new MacProvider(Notifier.PROVIDER_OPTIONS);
		}

		if (DesktopHelper.isSupportedDesktopApp() && DesktopHelper.isWindows())
		{
			return new WindowsProvider(Notifier.PROVIDER_OPTIONS);
		}

		if (DesktopHelper.isSupportedDesktopApp() && DesktopHelper.isLinux())
		{
			return new LinuxProvider(Notifier.PROVIDER_OPTIONS);
		}

		if (BrowserHelper.isSupportedBrowser() && BrowserHelper.isNativeNotificationAllowed())
		{
			return new BrowserProvider(Notifier.PROVIDER_OPTIONS);
		}

		return this.#getBrowserPageProvider();
	}

	notify(notificationOptions: NotificationOptions): void
	{
		const notification = new Notification(notificationOptions);

		this.sendNotification(notification);
	}

	sendNotification(notification: Notification): void
	{
		this.provider.notify(notification);
	}

	notifyViaBrowserProvider(notificationOptions: NotificationOptions): void
	{
		const notification = new Notification(notificationOptions);

		this.#getBrowserPageProvider().notify(notification);
	}

	notifyViaDesktopProvider(notificationOptions: NotificationOptions): void
	{
		const provider = this.#getDesktopProvider();
		if (provider === null)
		{
			throw new Error('NotificationManager: unsupported environment for sending through a desktop provider.');
		}

		provider.notify(new Notification(notificationOptions));
	}

	subscribe(eventName: string, handler: (event: BaseEvent) => void): void
	{
		if (!NotificationEvent.isSupported(eventName))
		{
			throw new Error(`NotificationManager: event "${eventName}" is not supported.`);
		}

		this.provider.subscribe(eventName, handler);
		if (this.provider !== this.#getBrowserPageProvider())
		{
			this.#getBrowserPageProvider().subscribe(eventName, handler);
		}

		// The desktop provider of notifyViaDesktopProvider() is made on demand: it gets the handlers when it appears.
		this.#subscriptions.push([eventName, handler]);
		this.desktopProvider?.subscribe(eventName, handler);
	}

	unsubscribe(eventName: string, handler: (event: BaseEvent) => void): void
	{
		this.#subscriptions = this.#subscriptions.filter(([name, subscribed]) => {
			return name !== eventName || subscribed !== handler;
		});

		this.provider.unsubscribe(eventName, handler);
		this.#getBrowserPageProvider().unsubscribe(eventName, handler);
		this.desktopProvider?.unsubscribe(eventName, handler);
	}

	#getDesktopProvider(): DesktopProvider | null
	{
		if (this.provider instanceof DesktopProvider)
		{
			return this.provider;
		}

		if (!this.desktopProvider)
		{
			this.desktopProvider = this.#createDesktopProvider();
			this.#subscriptions.forEach(([eventName, handler]) => {
				this.desktopProvider?.subscribe(eventName, handler);
			});
		}

		return this.desktopProvider;
	}

	#createDesktopProvider(): DesktopProvider | null
	{
		if (!DesktopHelper.isSupportedDesktopApp())
		{
			return null;
		}

		if (DesktopHelper.isMac())
		{
			return new MacProvider(Notifier.PROVIDER_OPTIONS);
		}

		if (DesktopHelper.isWindows())
		{
			return new WindowsProvider(Notifier.PROVIDER_OPTIONS);
		}

		if (DesktopHelper.isLinux())
		{
			return new LinuxProvider(Notifier.PROVIDER_OPTIONS);
		}

		return null;
	}

	#getBrowserPageProvider(): BrowserPageProvider
	{
		if (!this.browserProvider)
		{
			this.browserProvider = new BrowserPageProvider(Notifier.PROVIDER_OPTIONS);
		}

		return this.browserProvider;
	}
}

const notifier = new Notifier();

export { notifier as Notifier };

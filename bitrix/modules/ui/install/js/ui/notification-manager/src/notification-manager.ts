import { Notifier } from './notifier';
import Notification from './notification/notification';
import 'ui.fonts.opensans';

import type { NotificationOptions } from './notification/notification-options';
import type {
	NotificationActionData,
	NotificationClickData,
	NotificationCloseData,
} from './notification/notification-event-data';

/**
 * @namespace BX.UI.NotificationManager
 */
export { Notifier, Notification };

export type {
	NotificationOptions,
	NotificationClickData,
	NotificationActionData,
	NotificationCloseData,
};

import 'ui.notification';
import { type Balloon } from 'ui.notification';

export type NotificationAction = {
	title: string,
	// `ui.notification` puts it on the node of the action as data-testid
	testId?: string,
	events: { [eventName: string]: () => void },
}

type NotificationParams = {
	autoHideDelay?: number,
	actions?: NotificationAction[],
	events?: { [eventName: string]: () => void },
	id?: string,
	// `ui.notification` puts it on the container of the balloon as data-testid
	testId?: string,
	// false silences the balloon: a repeat under a stable id is not announced anyway, so such a
	// notification announces itself through LiveAnnouncer and the balloon must not read it out twice
	announce?: string | false,
};

export const showNotification = (
	content: string | HTMLElement,
	params: NotificationParams = {},
): Balloon => {
	const balloon = BX.UI.Notification.Center.notify({ content, blinkOnUpdate: false, ...params });

	return balloon ?? BX.UI.Notification.Center.getBalloonById(params.id);
};

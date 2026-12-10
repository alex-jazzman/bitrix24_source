import { Loc } from 'main.core';
import { UI } from 'ui.notification';
import { LiveAnnouncer } from 'ui.a11y';

export function notifyResultLoadFailed(onRetry: () => void): BX.UI.Notification.Balloon
{
	// A single failed result leaves the field nothing to retry from,
	// so the balloon stays until the user or the field closes it.
	const balloon = UI.Notification.Center.notify({
		content: Loc.getMessage('TASKS_V2_RESULT_LOAD_ERROR'),
		autoHide: false,
		closeButton: true,
		actions: [{
			title: Loc.getMessage('TASKS_V2_RESULT_LOAD_RETRY'),
			events: {
				click: (event: Event, actionBalloon: BX.UI.Notification.Balloon): void => {
					actionBalloon.close();
					onRetry();
				},
			},
		}],
	});

	LiveAnnouncer.announce(Loc.getMessage('TASKS_V2_RESULT_LOAD_ERROR_ANNOUNCE'), 'assertive');

	return balloon;
}

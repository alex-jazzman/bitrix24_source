import { Dom, Loc, Text } from 'main.core';
import { type AriaLivePoliteness, LiveAnnouncer } from 'ui.a11y';
import { UI } from 'ui.notification';

import { NOTIFY_ERROR_HIDE_DELAY_MS, NOTIFY_SUCCESS_HIDE_DELAY_MS } from '../../const/disconnect';

const RETRY_ACTION_ID = 'hcmlink-disconnect-retry';

const SUCCESS_MESSAGE_ID = 'HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_NOTIFY_SUCCESS';
const ALREADY_MESSAGE_ID = 'HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_NOTIFY_ALREADY';
const ERROR_MESSAGE_ID = 'HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_NOTIFY_ERROR';

type NotifyAction = {
	id: string,
	title: string,
	events: {
		mouseup: (event: Event, balloon: BX.UI.Notification.Balloon) => void,
	},
};

type NotifyOptions = {
	autoHideDelay: number,
	actions?: Array<NotifyAction>,
};

export class DisconnectNotifier
{
	static disconnected(companyTitle: string): void
	{
		DisconnectNotifier.#show(SUCCESS_MESSAGE_ID, companyTitle, 'polite', {
			autoHideDelay: NOTIFY_SUCCESS_HIDE_DELAY_MS,
		});
	}

	// The integration was gone before the request reached the server. Nothing failed for the user:
	// what they asked for is the state of things, and the tile has gone with it.
	static alreadyDisconnected(companyTitle: string): void
	{
		DisconnectNotifier.#show(ALREADY_MESSAGE_ID, companyTitle, 'polite', {
			autoHideDelay: NOTIFY_SUCCESS_HIDE_DELAY_MS,
		});
	}

	/**
	 * The retry action renders as a non-focusable span, so the failure is announced assertively:
	 * a screen reader user learns about it and can repeat the operation from the tile menu.
	 * A failure that would repeat with the same outcome comes without the action: `retry` is null.
	 */
	static failed(companyTitle: string, retry: (() => void) | null): void
	{
		const options: NotifyOptions = { autoHideDelay: NOTIFY_ERROR_HIDE_DELAY_MS };

		if (retry !== null)
		{
			options.actions = [{
				id: RETRY_ACTION_ID,
				title: Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_NOTIFY_RETRY'),
				events: {
					// Closing the balloon first keeps a single retry per notification.
					mouseup: (event: Event, target: BX.UI.Notification.Balloon): void => {
						target.close();
						retry();
					},
				},
			}];
		}

		const balloon = DisconnectNotifier.#show(ERROR_MESSAGE_ID, companyTitle, 'assertive', options);

		const retryAction = balloon?.getAction(RETRY_ACTION_ID);
		if (retryAction)
		{
			Dom.attr(retryAction.getContainer(), 'data-testid', 'hcmlink-disconnect-notification-retry');
		}
	}

	// The balloon treats its content as HTML while the live region writes plain text,
	// so the company title, which originates from 1C, is encoded for the balloon only.
	static #show(
		messageId: string,
		companyTitle: string,
		politeness: AriaLivePoliteness,
		options: NotifyOptions,
	): BX.UI.Notification.Balloon | null
	{
		// Nothing is returned when the manager reuses a balloon; these ones carry neither id nor category.
		const balloon = UI.Notification.Center.notify({
			content: Loc.getMessage(messageId, { '#COMPANY_NAME#': Text.encode(companyTitle) }),
			...options,
		}) ?? null;

		if (balloon !== null)
		{
			Dom.attr(balloon.getContainer(), 'data-testid', 'hcmlink-disconnect-notification');
		}

		LiveAnnouncer.announce(Loc.getMessage(messageId, { '#COMPANY_NAME#': companyTitle }), politeness);

		return balloon;
	}
}

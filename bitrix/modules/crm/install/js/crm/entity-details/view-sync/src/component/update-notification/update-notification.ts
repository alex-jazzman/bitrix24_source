import { Loc, Text } from 'main.core';
import { type Balloon, Center, type Event as NotificationEvent } from 'ui.notification';

type NotificationAction = {
	messageId: string,
	handler: () => void,
};

export type UpdateNotificationOptions = {
	reloadPage?: () => void,
};

// one notification at a time, without the auto hide
export class UpdateNotification
{
	#balloon: Balloon | null = null;
	#messageId: string | null = null;
	#reloadPage: () => void;

	constructor(options: UpdateNotificationOptions = {})
	{
		this.#reloadPage = options.reloadPage ?? ((): void => window.location.reload());
	}

	showChanged({ onUpdate, onCancel }: { onUpdate: () => void, onCancel: () => void }): void
	{
		this.#show('CRM_VIEW_SYNC_CHANGED', [
			{ messageId: 'CRM_VIEW_SYNC_UPDATE', handler: onUpdate },
			{ messageId: 'CRM_VIEW_SYNC_CANCEL', handler: onCancel },
		], false);
	}

	showLoadError({ onRetry }: { onRetry: () => void }): void
	{
		this.#show('CRM_VIEW_SYNC_LOAD_ERROR', [{ messageId: 'CRM_VIEW_SYNC_RETRY', handler: onRetry }]);
	}

	showApplyError(): void
	{
		this.#show('CRM_VIEW_SYNC_APPLY_ERROR', [{ messageId: 'CRM_VIEW_SYNC_RELOAD_PAGE', handler: this.#reloadPage }]);
	}

	showAccessDenied(): void
	{
		this.#show('CRM_VIEW_SYNC_ACCESS_DENIED', []);
	}

	hide(): void
	{
		this.#balloon?.close();
		this.#forget();
	}

	#show(messageId: string, actions: NotificationAction[], closeButton: boolean = true): void
	{
		if (this.#balloon && this.#messageId === messageId)
		{
			return;
		}

		this.hide();
		this.#messageId = messageId;
		this.#balloon = Center.notify({
			content: Text.encode(Loc.getMessage(messageId) ?? ''),
			autoHide: false,
			closeButton,
			actions: actions.map((action: NotificationAction) => ({
				title: Loc.getMessage(action.messageId) ?? '',
				events: {
					click: (event: Event, balloon: Balloon): void => {
						balloon.close();
						this.#forget();
						action.handler();
					},
				},
			})),
			events: {
				onClose: (event: NotificationEvent): void => {
					if (event.getBalloon() === this.#balloon)
					{
						this.#forget();
					}
				},
			},
		}) ?? null;
	}

	#forget(): void
	{
		this.#balloon = null;
		this.#messageId = null;
	}
}

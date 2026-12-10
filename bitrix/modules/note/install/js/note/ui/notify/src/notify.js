import { Loc, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import 'ui.notification';
import { NoteNativeToast } from 'note.ui.mobile-bridge';

export type NotifyParams = {
	id?: string,
	content?: string | HTMLElement,
	autoHide?: boolean,
	category?: string,
	position?: string,
	autoHideDelay?: number,
	actions?: Array<Object>,
};

export type NotifyAction = 'undo' | 'retry' | { title: string };

export type NotifyWithActionParams = {
	content: string | HTMLElement,
	action: NotifyAction,
	onAction: () => void,
	onClose?: () => void,
	error?: boolean,
	autoHideDelay?: number,
};

export type NotifyHandle = {
	close(): void,
};

// Every message of the module goes through here. The balloon of the platform announces itself, only
// told how urgently; the announcer of the module speaks for what the balloon does not draw: the toast
// of a shell or a page without the notification center.
export function notify(params: NotifyParams): void
{
	show(params, 'polite');
}

// A failure interrupts: the reader is waiting for the result of what they just did.
export function notifyError(params: NotifyParams): void
{
	show(params, 'assertive');
}

// One action on the message - "Undo" or "Retry" in a single place, so every caller says it the same way.
// `onClose` answers every way the message goes away: the timer, the cross, the action, `close()`.
export function notifyWithAction(params: NotifyWithActionParams): NotifyHandle
{
	let closed = false;
	let acted = false;
	const fireClose = () => {
		if (closed)
		{
			return;
		}

		closed = true;
		params.onClose?.();
	};

	const politeness = params.error === true ? 'assertive' : 'polite';
	const title = resolveActionTitle(params.action);
	const nativeAction = {
		title,
		onAction: () => {
			if (acted || closed)
			{
				return;
			}

			acted = true;
			params.onAction();
		},
	};
	if (showNative(params, params.error === true ? 'error' : 'info', nativeAction, fireClose))
	{
		announce(params.content, politeness);

		// The native toast cannot be taken off the screen: it stays its time, only its action is dead.
		return { close: fireClose };
	}

	const balloonParams = {
		content: params.content,
		position: 'top-right',
		actions: [{
			title,
			testId: 'note-notify-action',
			events: {
				click: (event, balloon) => {
					event?.preventDefault?.();
					if (acted || closed)
					{
						return;
					}

					acted = true;
					try
					{
						params.onAction();
					}
					finally
					{
						balloon?.close();
					}
				},
			},
		}],
		events: {
			onClose: fireClose,
		},
	};

	if (Type.isNumber(params.autoHideDelay))
	{
		balloonParams.autoHideDelay = params.autoHideDelay;
	}

	balloonParams.announcePoliteness = politeness;
	const balloon = draw(balloonParams);
	if (!hasBalloons())
	{
		announce(params.content, politeness);
	}

	return {
		close(): void
		{
			if (balloon)
			{
				balloon.close();
			}
			else
			{
				fireClose();
			}
		},
	};
}

function resolveActionTitle(action: NotifyAction): string
{
	if (action === 'undo')
	{
		return String(Loc.getMessage('NOTE_UI_NOTIFY_ACTION_UNDO') ?? '');
	}

	if (action === 'retry')
	{
		return String(Loc.getMessage('NOTE_UI_NOTIFY_ACTION_RETRY') ?? '');
	}

	return Type.isString(action?.title) ? action.title.trim() : '';
}

function show(params: NotifyParams, politeness: string): void
{
	const kind = politeness === 'assertive' ? 'error' : 'info';
	if (showNative(params, kind, readFirstAction(params?.actions)) || !hasBalloons())
	{
		announce(params?.content, politeness);

		return;
	}

	draw({ ...params, announcePoliteness: politeness });
}

function readFirstAction(actions: ?Array<Object>): ?Object
{
	const action = Type.isArray(actions) ? actions[0] : null;
	if (!Type.isPlainObject(action) || !Type.isStringFilled(action.title))
	{
		return null;
	}

	return {
		title: action.title,
		// There is no balloon to hand over; the toast of the shell closes on the press by itself.
		onAction: () => action.events?.click?.(null, { close() {} }, action),
	};
}

// Inside the shell every message is a native toast, a web balloon there looks foreign. A toast cannot
// be closed by the page: a message the page would close early (an id, no auto hide) simply runs its time.
function showNative(
	params: Object,
	kind: 'info' | 'error',
	action: ?{ title: string, onAction: () => void },
	onClose?: () => void,
): boolean
{
	if (!Type.isPlainObject(params))
	{
		return false;
	}

	if (!NoteNativeToast.isAvailable())
	{
		return false;
	}

	const toast = { message: toAnnouncement(params.content), kind };
	if (Type.isNumber(params.autoHideDelay))
	{
		toast.duration = Math.ceil(params.autoHideDelay / 1000);
	}

	if (action)
	{
		toast.action = { title: action.title };
		toast.onAction = action.onAction;
	}

	const close = onClose ?? params.events?.onClose;
	if (Type.isFunction(close))
	{
		toast.onClose = () => close({});
	}

	return NoteNativeToast.show(toast);
}

// A balloon speaks for itself, a new one and an updated one alike: `notify` returns nothing for the update.
function hasBalloons(): boolean
{
	return Boolean(BX.UI?.Notification?.Center);
}

function draw(params: Object): ?Object
{
	return BX.UI?.Notification?.Center?.notify(params) ?? null;
}

function announce(content: string | HTMLElement | null, politeness: string): void
{
	const announcement = toAnnouncement(content);
	if (announcement !== '')
	{
		LiveAnnouncer.announce(announcement, politeness);
	}
}

// Messages are written as markup often enough - a title in bold, a link to the article. The reader
// needs the text of it, not the tags. An escaped message is markup too, only spelled with entities,
// and "&lt;" read out loud is no better than a tag. Parsing is inert: no request leaves the page,
// nothing runs.
export function toAnnouncement(content: string | HTMLElement | null): string
{
	if (content instanceof HTMLElement)
	{
		return content.textContent.trim();
	}

	if (!Type.isString(content))
	{
		return '';
	}

	if (!content.includes('<') && !content.includes('&'))
	{
		return content.trim();
	}

	return new DOMParser().parseFromString(content, 'text/html').body.textContent.trim();
}

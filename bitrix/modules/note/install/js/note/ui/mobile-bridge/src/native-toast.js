import { Type } from 'main.core';

import { NoteBridgeEvent } from './events';
import { NoteMobileBridge } from './bridge';
import { NoteShellFeatures } from './shell-features';

const TOAST_ID_PREFIX = 'note-toast-';
const ACTION_ID = 'action';

export const TOAST_DEFAULT_DURATION = 4;
export const TOAST_MIN_DURATION = 2;
export const TOAST_MAX_DURATION = 10;
// The shell reports no close of its toast, so the page counts the time itself and waits a little longer
// than the toast is shown: the reader must not get the close before the toast is gone.
export const TOAST_CLOSE_GRACE_MS = 500;

type NativeToastParams = {
	message: string,
	kind: 'info' | 'error',
	action?: { title: string },
	duration?: number,
	onAction?: () => void,
	onClose?: () => void,
};

type NativeToastSources = {
	getFeatures: () => { toast: boolean },
	send: (name: string, data: Object) => boolean,
	subscribe: (name: string, handler: (data: Object) => void) => () => void,
};

function resolveDuration(duration: ?number): number
{
	if (!Type.isNumber(duration) || !Number.isFinite(duration))
	{
		return TOAST_DEFAULT_DURATION;
	}

	return Math.min(TOAST_MAX_DURATION, Math.max(TOAST_MIN_DURATION, Math.ceil(duration)));
}

export function createNativeToast(sources: NativeToastSources): Object
{
	let lastNumber = 0;
	const shown: Map<string, Object> = new Map();

	function finish(toastId: string): ?Object
	{
		const toast = shown.get(toastId) ?? null;
		if (toast !== null)
		{
			shown.delete(toastId);
			clearTimeout(toast.timerId);
		}

		return toast;
	}

	sources.subscribe(NoteBridgeEvent.TOAST_ACTION, (data: Object) => {
		if (!Type.isPlainObject(data) || data.actionId !== ACTION_ID || !shown.get(data.toastId)?.hasAction)
		{
			return;
		}

		const toast = finish(data.toastId);
		try
		{
			toast.onAction?.();
		}
		finally
		{
			toast.onClose?.();
		}
	});

	function isAvailable(): boolean
	{
		return sources.getFeatures().toast === true;
	}

	return {
		isAvailable,

		/**
		 * @returns false when the toast was not handed to the shell - the caller shows the web balloon then.
		 */
		show(params: NativeToastParams): boolean
		{
			const message = Type.isString(params?.message) ? params.message.trim() : '';
			if (!isAvailable() || message === '')
			{
				return false;
			}

			lastNumber++;
			const toastId = `${TOAST_ID_PREFIX}${lastNumber}`;
			const duration = resolveDuration(params.duration);
			const title = Type.isString(params.action?.title) ? params.action.title.trim() : '';
			const payload = {
				toastId,
				message,
				kind: params.kind === 'error' ? 'error' : 'info',
				duration,
			};
			if (title !== '')
			{
				payload.action = { id: ACTION_ID, title };
			}

			if (!sources.send(NoteBridgeEvent.TOAST_SHOW, payload))
			{
				return false;
			}

			shown.set(toastId, {
				hasAction: title !== '',
				onAction: params.onAction,
				onClose: params.onClose,
				timerId: setTimeout(() => finish(toastId)?.onClose?.(), duration * 1000 + TOAST_CLOSE_GRACE_MS),
			});

			return true;
		},
	};
}

/**
 * The toast of the shell. Once shown it cannot be closed by the page: it stays its time, or goes with its action.
 */
export const NoteNativeToast = createNativeToast({
	getFeatures: () => NoteShellFeatures.get(),
	send: (name, data) => NoteMobileBridge.send(name, data),
	subscribe: (name, handler) => NoteMobileBridge.subscribe(name, handler),
});

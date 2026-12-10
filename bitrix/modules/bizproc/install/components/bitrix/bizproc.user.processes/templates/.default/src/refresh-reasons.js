import { addCustomEvent, Event, removeCustomEvent, Type } from 'main.core';

/** The event the desktop dispatches on the window of the page once the machine wakes up. */
const WAKE_EVENT = 'BXWakeAction';

/** The status of pull the client sends through `onPullStatus` and its `Status` subscription. */
const PULL_STATUS_EVENT = 'onPullStatus';
const PULL_STATUS_SUBSCRIPTION = 'status';
const PULL_ONLINE = 'online';

/** How long the tab has to be hidden for what the page shows to be worth reading anew. */
export const LONG_HIDDEN_MS = 5 * 60 * 1000;

/**
 * Watches the reasons to read the list anew and reports each of them: the wake of the desktop, pull
 * coming back online after a loss, the tab visible again after a long absence.
 *
 * The first connection of pull is no restore, and neither is a repeated online without a loss in
 * between. The pull client reports every status through two channels at once, so each of them comes
 * twice in a row - which a status repeated is anyway: only a change of the state is a reason.
 *
 * @returns Stops the watching.
 */
export function watchRefreshReasons(onReason: () => void): () => void
{
	const handleWake = () => onReason();
	Event.bind(window, WAKE_EVENT, handleWake);

	const stopPull = watchPull(onReason);
	const stopVisibility = watchVisibility(onReason);

	return () => {
		Event.unbind(window, WAKE_EVENT, handleWake);
		stopPull();
		stopVisibility();
	};
}

function watchPull(onReason: () => void): () => void
{
	const pull = BX.PULL;
	let hasBeenOnline = Type.isObject(pull) && Type.isFunction(pull.isConnected) && pull.isConnected() === true;
	let isLost = false;

	const handleStatus = (status: ?string): void => {
		if (status === PULL_ONLINE)
		{
			const isRestored = hasBeenOnline && isLost;
			hasBeenOnline = true;
			isLost = false;
			if (isRestored)
			{
				onReason();
			}

			return;
		}

		if (Type.isStringFilled(status) && hasBeenOnline)
		{
			isLost = true;
		}
	};

	addCustomEvent(PULL_STATUS_EVENT, handleStatus);

	let unsubscribe = null;
	if (Type.isObject(pull) && Type.isFunction(pull.subscribe))
	{
		unsubscribe = pull.subscribe({
			type: PULL_STATUS_SUBSCRIPTION,
			callback: (data) => handleStatus(data?.status),
		});
	}

	return () => {
		removeCustomEvent(PULL_STATUS_EVENT, handleStatus);
		if (Type.isFunction(unsubscribe))
		{
			unsubscribe();
		}
	};
}

function watchVisibility(onReason: () => void): () => void
{
	// read off the clock of the page, so that the time the tab was away is measured the same way
	let hiddenAt = document.visibilityState === 'hidden' ? Date.now() : null;

	const handleVisibilityChange = () => {
		if (document.visibilityState === 'hidden')
		{
			hiddenAt ??= Date.now();

			return;
		}

		const wasLongHidden = hiddenAt !== null && Date.now() - hiddenAt >= LONG_HIDDEN_MS;
		hiddenAt = null;
		if (wasLongHidden)
		{
			onReason();
		}
	};

	Event.bind(document, 'visibilitychange', handleVisibilityChange);

	return () => Event.unbind(document, 'visibilitychange', handleVisibilityChange);
}

/** A wait shorter than this shows nothing: a loader flashing for a frame is worse than none. */
export const PENDING_DELAY = 150;

export type PendingTracker = {
	isPending: (key: string) => boolean,
	/**
	 * Starts the wait of a control unless the control waits already: a second click waits for the first
	 * rather than starting a second load. Gives the promise of the wait, or null when none was started.
	 */
	run: <T>(key: string, starter: () => Promise<T> | T) => Promise<T> | null,
	/** Forgets every wait without telling of its end, as when the controls are gone. */
	stop: () => void,
};

type Wait = {
	timer: ReturnType<typeof setTimeout> | null,
};

/** A wait that throws at once is a failed one, as a rejected promise is. */
function start<T>(starter: () => Promise<T> | T): Promise<T>
{
	try
	{
		return Promise.resolve(starter());
	}
	catch (error)
	{
		return Promise.reject(error);
	}
}

/**
 * Tracks the waits that a click starts before anything opens: the load of the extension of a popup,
 * a request whose answer the user waits for. A control is told to show that it waits once its wait
 * has lasted the delay, and told to stop when the wait is over, however it ended. The result and the
 * failure of a wait stay with the one who started it.
 */
export function createPendingTracker(
	show: (key: string, isShown: boolean) => void,
	delay: number = PENDING_DELAY,
): PendingTracker
{
	// A wait of a control by its key: the timer of its delay, or null once it is shown.
	const waits: Map<string, Wait> = new Map();

	const finish = (key: string, wait: Wait): void => {
		// A wait forgotten by stop() and started again is not ended by the end of the first one.
		if (waits.get(key) !== wait)
		{
			return;
		}

		waits.delete(key);
		if (wait.timer === null)
		{
			show(key, false);
		}
		else
		{
			clearTimeout(wait.timer);
		}
	};

	return {
		isPending: (key: string): boolean => waits.has(key),
		run: <T>(key: string, starter: () => Promise<T> | T): Promise<T> | null => {
			if (waits.has(key))
			{
				return null;
			}

			const promise = start(starter);
			const wait: Wait = { timer: null };
			wait.timer = setTimeout((): void => {
				wait.timer = null;
				show(key, true);
			}, delay);
			waits.set(key, wait);
			promise.then((): void => finish(key, wait)).catch((): void => finish(key, wait));

			return promise;
		},
		stop: (): void => {
			waits.forEach((wait: Wait): void => {
				if (wait.timer !== null)
				{
					clearTimeout(wait.timer);
				}
			});
			waits.clear();
		},
	};
}

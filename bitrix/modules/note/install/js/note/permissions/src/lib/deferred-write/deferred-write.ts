/** A write the window has put off: the pause can be restarted, cut short or dropped. */
export type DeferredWrite = {
	schedule(delay?: number): void,
	flush(): Promise<void>,
	cancel(): void,
};

/**
 * A batch applies itself once the gestures stop, so every gesture inside the pause restarts it and
 * only the last one reaches the server. The timer is kept here and not in the store: a debounce of
 * `main.core` cannot be stopped, and both ends of this one are needed — the window flushes what is
 * still waiting when it goes away, and drops it when there is nothing left to write to.
 *
 * `schedule` takes a pause of its own for gestures that are cheaper to answer than the default one:
 * a batch is still a single write whichever gesture started its last pause.
 */
export function createDeferredWrite<T>(delay: number, write: () => Promise<T>): DeferredWrite
{
	let timer: ReturnType<typeof setTimeout> | null = null;

	function stop(): boolean
	{
		if (timer === null)
		{
			return false;
		}

		clearTimeout(timer);
		timer = null;

		return true;
	}

	return {
		schedule(ownDelay?: number): void
		{
			stop();
			timer = setTimeout(() => {
				timer = null;
				void write();
			}, ownDelay ?? delay);
		},

		async flush(): Promise<void>
		{
			if (!stop())
			{
				return;
			}

			await write();
		},

		cancel(): void
		{
			stop();
		},
	};
}

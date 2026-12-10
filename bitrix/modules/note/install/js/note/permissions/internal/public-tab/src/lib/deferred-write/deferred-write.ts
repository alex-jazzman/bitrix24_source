/** A write the window has put off: the pause can be restarted, cut short or dropped. */
export type DeferredWrite<P> = {
	schedule(payload: P): void,
	flush(): Promise<void>,
	cancel(): void,
};

/**
 * A field applies itself once the typing stops, so every gesture inside the pause replaces what it
 * holds and only the last one reaches the server. The timer lives here and not in the store: a
 * debounce of `main.core` cannot be stopped, and both ends of this one are needed — the window
 * flushes what is still waiting when it goes away, and drops it when the value is already stale.
 */
export function createDeferredWrite<P>(delay: number, write: (payload: P) => Promise<unknown>): DeferredWrite<P>
{
	let timer: ReturnType<typeof setTimeout> | null = null;
	let scheduled: { payload: P } | null = null;

	function take(): { payload: P } | null
	{
		if (timer !== null)
		{
			clearTimeout(timer);
			timer = null;
		}

		const taken = scheduled;
		scheduled = null;

		return taken;
	}

	return {
		schedule(payload: P): void
		{
			take();
			scheduled = { payload };
			timer = setTimeout(() => {
				const due = take();
				if (due !== null)
				{
					void write(due.payload);
				}
			}, delay);
		},

		async flush(): Promise<void>
		{
			const due = take();
			if (due === null)
			{
				return;
			}

			await write(due.payload);
		},

		cancel(): void
		{
			take();
		},
	};
}

/**
 * The window the identifiers are gathered in before they leave. It is not the dwell of a row: the circle goes off
 * the screen the moment the dwell is over, and this only holds the sending back. A reader scrolling through a list
 * gives one request per group of rows instead of one per row.
 */
export const SEEN_SEND_WINDOW_MS = 1000;

export type SeenQueueOptions = {
	windowMs?: number;
	flush: (rowIds: number[]) => void;
};

export type SeenQueue = {
	push: (rowId: number) => void;
	flushNow: () => void;
	destroy: () => void;
};

/**
 * The identifiers are gathered into a set and leave in one batch per window: a row settling twice inside one
 * window is one identifier to send, and an empty queue raises no batch at all.
 */
export function createSeenQueue(options: SeenQueueOptions): SeenQueue
{
	const windowMs = options.windowMs ?? SEEN_SEND_WINDOW_MS;

	const pending: Set<number> = new Set();
	let sendTimer: ReturnType<typeof setTimeout> | null = null;

	function flushNow(): void
	{
		if (sendTimer !== null)
		{
			clearTimeout(sendTimer);
			sendTimer = null;
		}

		if (pending.size === 0)
		{
			return;
		}

		const rowIds = [...pending];

		pending.clear();
		options.flush(rowIds);
	}

	return {
		push(rowId: number): void
		{
			pending.add(rowId);

			if (sendTimer !== null)
			{
				return;
			}

			sendTimer = setTimeout((): void => flushNow(), windowMs);
		},
		flushNow,
		// The reader is walking off the page and the circles are already down on the screen: what has been
		// gathered leaves before the window runs out.
		destroy(): void
		{
			flushNow();
		},
	};
}

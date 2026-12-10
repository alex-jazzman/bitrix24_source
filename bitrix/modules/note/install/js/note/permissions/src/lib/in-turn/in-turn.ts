// The write a holder has in flight, if any. Kept beside the store and not inside it: the value is a
// promise, and the state of the window is what the tabs and the devtools read.
const pending: WeakMap<object, Promise<unknown>> = new WeakMap();

/**
 * Batches of the same knowledge base take turns. The order of the requests is only half of it:
 * `operation` is called after the wait, so the set it sends is built out of the state the request
 * before it has already confirmed.
 */
export function inTurn<T>(holder: object, operation: () => Promise<T>): Promise<T>
{
	const previous = pending.get(holder);
	const result = previous === undefined ? operation() : previous.then(operation, operation);

	const settled: Promise<null> = result.then(() => null, () => null);
	pending.set(holder, settled);
	void settled.then(() => {
		// Only the last one in the queue leaves the holder with nothing in flight.
		if (pending.get(holder) === settled)
		{
			pending.delete(holder);
		}
	});

	return result;
}

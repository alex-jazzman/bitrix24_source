// A load that answers nothing at all is a state of main.core, not a hypothesis: when the
// request for the asset LIST of an extension fails, its rejection is awaited inside a promise
// nobody holds, so it is dropped and the promise of the extension stays pending for the rest
// of the visit (main.core runtime/loadextension: process-extensions.ts with load-extension.ts).
// Past this threshold such a wait is turned into the same failure a rejection gives. The value
// is the one the showcase puts on the widget bundle (src/application/docked-uploader): far above
// an honest refusal - an unreachable bundle rejects in ~9.5 s, the three internal "Retry load"
// rounds included - so that a stand which is merely slow still gets its extension.
const LOAD_TIMEOUT_MS = 30000;

/**
 * The deadline every lazy `Runtime.loadExtension` of the widget is awaited under. Past it the
 * wait is rejected, so a caller that answers a refused load already has an answer for a load
 * that never came.
 *
 * The threshold answers the CALLER; it cancels nothing. main.core offers no way to take a load
 * back, and an extension that arrives late is still worth having, so the chain behind `load` is
 * left running untouched: a late arrival is simply found ready by whoever asks next.
 */
export function withLoadTimeout<T>(load: Promise<T>): Promise<T>
{
	let timer: ReturnType<typeof setTimeout> | null = null;

	const expiry = new Promise<T>((resolve, reject) => {
		timer = setTimeout(
			() => reject(new Error('DockedUploader: the extension did not arrive in time')),
			LOAD_TIMEOUT_MS,
		);
	});

	return Promise.race([load, expiry]).finally(() => {
		if (timer !== null)
		{
			clearTimeout(timer);
		}
	});
}

/**
 * The submit still on its way when the setup wizard closes (UI-01): the owner of the panel waits
 * for it before asking the server how the launch ended, so the answer of the final step is not
 * overtaken. Whether the launch was confirmed is decided by the server only.
 */
export class FillTracker
{
	#lastRequest: ?Promise<void> = null;

	track(request: Promise<any>): void
	{
		this.#lastRequest = Promise.resolve(request).then(() => {}, () => {});
	}

	/**
	 * Waits for the last tracked submit (and for any submit tracked meanwhile) and swallows its
	 * error. Never rejects.
	 */
	async settle(): Promise<void>
	{
		let awaited = null;
		while (this.#lastRequest !== null && this.#lastRequest !== awaited)
		{
			awaited = this.#lastRequest;
			// eslint-disable-next-line no-await-in-loop
			await awaited;
		}
	}
}

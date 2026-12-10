/**
 * ALG-02. Navigation state of the page as the native shell sees it: depth of history since the app
 * was mounted, the registry of layers that take a back press instead of the history, and the
 * acknowledgement of a press by its number.
 *
 * Nothing is imported here on purpose: resolving a back press is the one piece of this feature that
 * has to be readable — and testable — on its own.
 */
export class NoteNavigationState
{
	// Own counter, not `history.state.position`: that one is absolute and the mobile entry point
	// zeroes it by rewriting the address before the app starts.
	#depth: number = 0;
	#layers: Array<Object> = [];
	#lastAckedPressId: number = 0;
	// The `afterEach` of the router fires on every navigation, our own step back included. Without
	// this flag that step would decrement the depth and immediately add it back, the depth would
	// never reach zero, and a back press on the first page would never close the screen.
	#pendingBack: boolean = false;
	#emit: Function;
	#goBack: Function;

	/**
	 * @param emit receives the payload of `note:navigation:state`.
	 * @param goBack steps one entry back in the history of the page.
	 */
	constructor({ emit, goBack }: Object = {})
	{
		this.#emit = emit ?? (() => {});
		this.#goBack = goBack ?? (() => {});
	}

	/**
	 * A layer that occupies the screen or blocks the content under it: the drawer of the sidebar and
	 * the panel of the version history, and nothing else.
	 *
	 * @param id identity of the layer, so a repeated open does not stack it twice.
	 * @param close what the back press calls to take this layer off.
	 */
	openLayer(id: string, close: Function): void
	{
		if (!id || !close || this.#indexOfLayer(id) !== -1)
		{
			return;
		}

		this.#layers.push({ id, close });
		this.#publish(null);
	}

	closeLayer(id: string): void
	{
		const index = this.#indexOfLayer(id);
		if (index === -1)
		{
			return;
		}

		this.#layers.splice(index, 1);
		this.#publish(null);
	}

	/**
	 * `note:navigation:back` of EVENT-02: one press is one action.
	 */
	handleBackPress(pressId: number): void
	{
		const id = Number(pressId);
		if (!Number.isFinite(id) || id <= this.#lastAckedPressId)
		{
			return;
		}

		this.#lastAckedPressId = id;

		if (this.#layers.length > 0)
		{
			this.#closeTopLayer();
			this.#publish(id);

			return;
		}

		if (this.#depth > 0)
		{
			this.#depth -= 1;
			this.#pendingBack = true;
			// The state is published by the route handler this call leads to.
			this.#goBack();

			return;
		}

		// Nothing to do here: the shell closes its own screen.
		this.#publish(id);
	}

	/**
	 * @param replaced the navigation replaced the current entry, so it is no step.
	 * @param failure the navigation did not happen.
	 */
	handleRouteChange({ replaced, failure }: Object = {}): void
	{
		if (this.#pendingBack)
		{
			this.#pendingBack = false;
			if (failure)
			{
				// The step did not happen, put it back.
				this.#depth += 1;
			}

			this.#publish(this.#lastAckedPressId);

			return;
		}

		if (failure)
		{
			return;
		}

		// A replace is no step: the anchors of the headings, the way home when the access is revoked,
		// the redirect of the welcome page.
		if (replaced === true)
		{
			return;
		}

		this.#depth += 1;
		this.#publish(null);
	}

	#indexOfLayer(id: string): number
	{
		return this.#layers.findIndex((layer: Object) => layer.id === id);
	}

	// The layer leaves the registry before it is told to close: closing it takes the same path back
	// here (the watcher of the component), and a layer still in the stack would be taken off twice.
	#closeTopLayer(): void
	{
		const layer = this.#layers.pop();
		if (!layer)
		{
			return;
		}

		layer.close();
	}

	// EVENT-01, `note:navigation:state`: these three fields and nothing else.
	#publish(ackId: number | null): void
	{
		this.#emit({
			hasLayer: this.#layers.length > 0,
			canGoBack: this.#depth > 0,
			ackId,
		});
	}
}

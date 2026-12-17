/** @deprecated Document session boost details are available in My Plan. */
export class Widget
{
	static #instance: ?Widget = null;

	// eslint-disable-next-line no-useless-constructor -- Preserve the public constructor signature.
	constructor(_service: string)
	{
		// The compatibility widget does not load the service.
	}

	static getInstance(service: string = ''): Widget
	{
		if (this.#instance === null)
		{
			this.#instance = new Widget(service);
		}

		return this.#instance;
	}

	bindTo(_node: HTMLElement): Widget
	{
		return this;
	}

	show(): Widget
	{
		return this;
	}

	toggle(): Widget
	{
		return this;
	}

	setOverlay(): Widget
	{
		return this;
	}

	destroy(): void
	{
		// The compatibility widget owns no resources.
	}
}

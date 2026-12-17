export class RequestCache<T>
{
	#requests: Map<string, Promise<T>> = new Map();
	#lastRequest: Promise<T> | null = null;

	get(key: string, start: () => Promise<T>): Promise<T>
	{
		if (!this.#requests.has(key))
		{
			this.#requests.set(key, start());
		}

		const request = this.#requests.get(key) as Promise<T>;
		this.#lastRequest = request;

		return request;
	}

	restart(key: string, start: () => Promise<T>): Promise<T>
	{
		const request = start();

		this.#requests.set(key, request);
		this.#lastRequest = request;

		return request;
	}

	isLast(key: string): boolean
	{
		return this.#requests.has(key) && this.#requests.get(key) === this.#lastRequest;
	}

	clear(): void
	{
		this.#requests.clear();
	}
}

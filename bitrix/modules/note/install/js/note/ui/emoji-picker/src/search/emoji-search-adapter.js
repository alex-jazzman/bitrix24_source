import { Runtime, Type } from 'main.core';

import { getVisibleCatalog } from '../catalog/emoji-catalog';

const SEARCH_EXTENSION = 'im.v2.lib.emoji-search';

type SearchResponse = { effective: boolean, results: Array<{ symbol: string }> };

// im is optional for note, so the search is a soft dependency: it is never listed in `rel`, and
// every way it can be missing ends up as "no search field" instead of an error.
export class EmojiSearchAdapter
{
	static #page: ?EmojiSearchAdapter = null;

	#preloadPromise: ?Promise<boolean> = null;
	#serviceClass: ?Function = null;
	#searchAvailable: boolean = false;

	static preload(): Promise<boolean>
	{
		return EmojiSearchAdapter.#getPage().preload();
	}

	static start(): boolean
	{
		return EmojiSearchAdapter.#getPage().start();
	}

	static search(query: string): SearchResponse
	{
		return EmojiSearchAdapter.#getPage().search(query);
	}

	static onReady(callback: Function): () => void
	{
		return EmojiSearchAdapter.#getPage().onReady(callback);
	}

	static #getPage(): EmojiSearchAdapter
	{
		EmojiSearchAdapter.#page ??= new EmojiSearchAdapter();

		return EmojiSearchAdapter.#page;
	}

	preload(): Promise<boolean>
	{
		this.#preloadPromise ??= new Promise((resolve) => {
			resolve(Runtime.loadExtension(SEARCH_EXTENSION));
		})
			.then((exports: ?Object) => {
				const serviceClass = exports?.EmojiSearchService;
				if (!Type.isFunction(serviceClass?.getInstance))
				{
					return false;
				}

				this.#serviceClass = serviceClass;

				return true;
			})
			.catch(() => false)
		;

		return this.#preloadPromise;
	}

	start(): boolean
	{
		const service = this.#getService();
		if (!service)
		{
			this.#searchAvailable = false;

			return false;
		}

		// Not awaited: the dictionary arrives in the background while the window is already open.
		void service.ensureReady(getVisibleCatalog());

		const { state, failureReason } = service.getSnapshot();
		this.#searchAvailable = !(state === 'degraded' && failureReason === 'invalid_asset_settings');

		return this.#searchAvailable;
	}

	search(query: string): SearchResponse
	{
		const service = this.#getService();
		if (!service || !this.#searchAvailable)
		{
			return { effective: false, results: [] };
		}

		const { state } = service.getSnapshot();
		if (state === 'ready')
		{
			return service.search(query);
		}

		if (state === 'degraded')
		{
			return { effective: String(query ?? '').trim() !== '', results: [] };
		}

		return { effective: false, results: [] };
	}

	onReady(callback: Function): () => void
	{
		const service = this.#getService();
		if (!service)
		{
			return () => {};
		}

		// The service reports its current state on subscription; only a later transition is news.
		let subscribed = false;
		const unsubscribe = service.subscribe(({ state }) => {
			if (subscribed && state === 'ready')
			{
				callback();
			}
		});
		subscribed = true;

		return () => {
			unsubscribe();
		};
	}

	#getService(): ?Object
	{
		return this.#serviceClass?.getInstance() ?? null;
	}
}

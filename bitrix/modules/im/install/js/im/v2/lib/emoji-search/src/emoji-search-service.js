import { Extension, Type } from 'main.core';

import { EmojiSearchEngine } from './emoji-search-engine';
import { EmojiSearchLoadError } from './emoji-search-load-error';
import { normalizeEmojiKey } from './emoji-normalizer';

const SCHEMA_VERSION = 1;
const DEFAULT_TIMEOUT = 10000;
const REVISION_PATTERN = /^(?:sha256:)?([a-f0-9]{64})$/u;
const ASSET_FILENAME_PREFIX = 'emoji-search-data';
const ASSET_FILENAME_EXTENSION = 'json';
const ASSET_DIRECTORY = '/bitrix/js/im/v2/lib/emoji-search-data/dist/';

const getAssetRevision = (entry: mixed): ?string => {
	const match = REVISION_PATTERN.exec(String(entry?.revision ?? ''));

	return match ? match[1] : null;
};

// The whole address is rebuilt from the language and the revision and compared as a whole, the way
// the server builds it. Matching the filename alone would accept an address that ends with the right
// name but points somewhere else entirely - another host, or a traversal out of the asset directory.
const describesOwnAsset = (bitrixLanguage: string, entry: mixed): boolean => {
	const revision = getAssetRevision(entry);
	if (revision === null || !Type.isStringFilled(entry?.cldrLocale) || !Type.isStringFilled(entry?.url))
	{
		return false;
	}

	const expectedUrl = `${ASSET_DIRECTORY}${ASSET_FILENAME_PREFIX}.${bitrixLanguage}.${revision}.${ASSET_FILENAME_EXTENSION}`;

	return entry.url === expectedUrl;
};

const readAssetSetting = (): ?Object => {
	return Extension.getSettings('im.v2.lib.emoji-search').get('asset') ?? null;
};

const validateDataset = (dataset: mixed): boolean => {
	if (!Array.isArray(dataset) || dataset.length === 0)
	{
		return false;
	}

	const keys = new Set();

	return dataset.every((tuple) => {
		if (!Array.isArray(tuple) || tuple.length < 2 || !tuple.every((value) => Type.isString(value)))
		{
			return false;
		}
		const canonicalKey = normalizeEmojiKey(tuple[0]);
		if (canonicalKey === '' || tuple[1].trim() === '' || keys.has(canonicalKey))
		{
			return false;
		}
		keys.add(canonicalKey);

		return true;
	});
};

export class EmojiSearchService
{
	static #instance: EmojiSearchService;

	#asset: ?Object;
	#fetcher: Function;
	#timeout: number;
	#state: string = 'idle';
	#failureReason: ?string = null;
	#transientFailures: number = 0;
	#inFlightPromise: ?Promise<*> = null;
	#engine: ?EmojiSearchEngine = null;
	#listeners: Set<Function> = new Set();

	static getInstance(): EmojiSearchService
	{
		EmojiSearchService.#instance = EmojiSearchService.#instance ?? new EmojiSearchService();

		return EmojiSearchService.#instance;
	}

	constructor(options: { asset?: ?Object, fetcher?: Function, timeout?: number } = {})
	{
		this.#asset = 'asset' in options ? options.asset : readAssetSetting();
		this.#fetcher = options.fetcher ?? globalThis.fetch.bind(globalThis);
		this.#timeout = options.timeout ?? DEFAULT_TIMEOUT;
	}

	getSnapshot(): { state: string, failureReason: ?string }
	{
		return { state: this.#state, failureReason: this.#failureReason };
	}

	subscribe(listener: Function): Function
	{
		this.#listeners.add(listener);
		listener(this.getSnapshot());

		return () => this.#listeners.delete(listener);
	}

	ensureReady(visibleCatalog: Array<string | { symbol: string }>, enabled: boolean = true): Promise<*>
	{
		if (!enabled || this.#state === 'ready' || this.#state === 'degraded')
		{
			return Promise.resolve(this.getSnapshot());
		}

		if (this.#inFlightPromise)
		{
			return this.#inFlightPromise;
		}

		const resolved = this.#resolveAsset();
		if (!resolved)
		{
			this.#setState('degraded', 'invalid_asset_settings');

			return Promise.resolve(this.getSnapshot());
		}

		this.#setState('loading');
		this.#inFlightPromise = this.#load(resolved, visibleCatalog)
			.catch((error) => this.#handleFailure(error))
			.finally(() => {
				this.#inFlightPromise = null;
			})
		;

		return this.#inFlightPromise;
	}

	search(query: string): { effective: boolean, results: Array<Object> }
	{
		return this.#engine?.search(query) ?? { effective: false, results: [] };
	}

	// The server already picked the language, so the client only checks that what it got is one
	// coherent asset. Anything else means the manifest and the assets went out of step.
	#resolveAsset(): ?Object
	{
		const entry = this.#asset;
		if (entry?.schemaVersion !== SCHEMA_VERSION || !describesOwnAsset(String(entry?.bitrixLanguage ?? ''), entry))
		{
			return null;
		}

		return { bitrixLanguage: entry.bitrixLanguage, entry };
	}

	async #load(resolved: Object, visibleCatalog: Array<string | { symbol: string }>): Promise<*>
	{
		const controller = new AbortController();
		let timeoutId = null;
		const timeoutPromise = new Promise((resolve, reject) => {
			timeoutId = setTimeout(() => {
				reject(new EmojiSearchLoadError('timeout', true));
				controller.abort();
			}, this.#timeout);
		});

		try
		{
			const validated = await Promise.race([
				this.#loadAndValidatePayload(resolved, controller.signal),
				timeoutPromise,
			]);
			this.#engine = new EmojiSearchEngine(visibleCatalog, validated.datasets, validated.localLocale);
			this.#setState('ready');

			return this.getSnapshot();
		}
		catch (error)
		{
			if (error instanceof EmojiSearchLoadError)
			{
				throw error;
			}
			throw new EmojiSearchLoadError(error?.name === 'AbortError' ? 'aborted' : 'network', true);
		}
		finally
		{
			clearTimeout(timeoutId);
		}
	}

	async #loadAndValidatePayload(resolved: Object, signal: AbortSignal): Promise<Object>
	{
		const response = await this.#fetcher(resolved.entry.url, { signal });
		if (!response.ok)
		{
			if (response.status >= 500 || [408, 425, 429].includes(response.status))
			{
				throw new EmojiSearchLoadError(`http_${response.status}`, true);
			}
			throw new EmojiSearchLoadError(`http_${response.status}`, false);
		}

		let payload = null;
		try
		{
			payload = await response.json();
		}
		catch (error)
		{
			if (signal.aborted || error?.name === 'AbortError')
			{
				throw new EmojiSearchLoadError('timeout', true);
			}

			if (error instanceof SyntaxError)
			{
				throw new EmojiSearchLoadError('invalid_json', false);
			}

			throw new EmojiSearchLoadError('network', true);
		}

		return this.#validatePayload(payload, resolved);
	}

	#validatePayload(payload: mixed, resolved: Object): Object
	{
		const { entry, bitrixLanguage } = resolved;
		if (
			!payload
			|| payload.schemaVersion !== SCHEMA_VERSION
			|| payload.cldrVersion !== entry.cldrVersion
			|| payload.catalogDigest !== entry.catalogDigest
			|| payload.revision !== entry.revision
			|| payload.bitrixLanguage !== bitrixLanguage
			|| !Array.isArray(payload.locales)
			|| payload.locales[0] !== 'en'
			|| !validateDataset(payload.datasets?.en)
		)
		{
			throw new EmojiSearchLoadError('invalid_english_payload', false);
		}

		const datasets = { en: payload.datasets.en };
		const localLocale = entry.cldrLocale === 'en' ? null : entry.cldrLocale;
		if (
			localLocale
			&& payload.locales[1] === localLocale
			&& validateDataset(payload.datasets?.[localLocale])
		)
		{
			datasets[localLocale] = payload.datasets[localLocale];
		}

		return { datasets, localLocale: datasets[localLocale] ? localLocale : null };
	}

	#handleFailure(error: Error): Object
	{
		if (!error.transient)
		{
			this.#setState('degraded', error.message);

			return this.getSnapshot();
		}

		this.#transientFailures += 1;
		this.#setState(this.#transientFailures === 1 ? 'retryable' : 'degraded', error.message);

		return this.getSnapshot();
	}

	#setState(state: string, failureReason: ?string = null): void
	{
		this.#state = state;
		this.#failureReason = failureReason;
		this.#listeners.forEach((listener) => listener(this.getSnapshot()));
	}
}

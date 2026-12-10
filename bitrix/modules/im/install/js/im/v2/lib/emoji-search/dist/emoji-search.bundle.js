/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core) {
	'use strict';

	const VARIATION_SELECTORS = /[\uFE0E\uFE0F]/gu;
	const normalizeEmojiKey = symbol => {
		return symbol.normalize('NFC').replaceAll(VARIATION_SELECTORS, '');
	};

	// CLDR spells emoji names with letters most people do not type: `Zurückspulen`, `straße`,
	// `төрт жапырақты жоңышқа`. The tables below map those letters onto the ones a plain keyboard
	// produces, so the folded form is built once — with the index and with the query — and the search
	// loop keeps comparing strings with `===` and `startsWith` instead of calling into ICU.
	//
	// `Intl.Collator` with `sensitivity: 'base'` is the reference these tables are checked against in
	// tests. It covers the German rows and `ё`, but identifies none of the Kazakh rows in any locale,
	// `kk` included, which is why the table exists at all. The Kazakh rows are derived from the CLDR
	// alphabet and are not proofread by a native speaker yet.
	const FOLDING_TABLES = Object.freeze({
		en: {},
		de: {
			ä: 'a',
			ö: 'o',
			ü: 'u',
			ß: 'ss'
		},
		ru: {
			ё: 'е'
		},
		kk: {
			ә: 'а',
			ғ: 'г',
			қ: 'к',
			ң: 'н',
			ө: 'о',
			ұ: 'у',
			ү: 'у',
			һ: 'х',
			і: 'и',
			ё: 'е'
		}
	});
	const keepAsIs = text => text;
	const createFolder = table => {
		const characters = Object.keys(table);
		if (characters.length === 0) {
			return keepAsIs;
		}
		const pattern = new RegExp(`[${characters.join('')}]`, 'gu');
		return text => text.replaceAll(pattern, character => table[character]);
	};
	const tablesByLocale = new Map(Object.entries(FOLDING_TABLES));
	const foldersByLocale = new Map([...tablesByLocale].map(([locale, table]) => [locale, createFolder(table)]));
	const foldDiacritics = (text, locale) => {
		return (foldersByLocale.get(locale) ?? keepAsIs)(text);
	};

	const MAX_QUERY_CODE_POINTS = 128;
	const WORD_PATTERN = /[\p{L}\p{M}\p{N}]+/gu;
	// Folding leaves most texts untouched — always in `en` — so the unchanged result is returned as the
	// very same array and the index keeps one copy of it instead of two.
	const foldTokens = (tokens, locale) => {
		const folded = tokens.map(token => foldDiacritics(token, locale));
		return folded.every((token, index) => token === tokens[index]) ? tokens : folded;
	};
	const normalizeText = (text, locale) => {
		const normalized = text.normalize('NFKC').toLocaleLowerCase(locale);
		const tokens = normalized.match(WORD_PATTERN) ?? [];
		const foldedTokens = foldTokens(tokens, locale);
		const phrase = tokens.join(' ');
		return {
			phrase,
			tokens,
			foldedPhrase: foldedTokens === tokens ? phrase : foldedTokens.join(' '),
			foldedTokens,
			tooLong: false
		};
	};
	const normalizeQuery = (query, locale) => {
		if ([...query].length > MAX_QUERY_CODE_POINTS) {
			return {
				phrase: '',
				tokens: [],
				foldedPhrase: '',
				foldedTokens: [],
				tooLong: true
			};
		}
		return normalizeText(query, locale);
	};

	const shareIdentical = (exact, folded) => {
		return folded.every((value, index) => value === exact[index]) ? exact : folded;
	};
	const buildSearchableLocale = (tuple, locale) => {
		const [, shortName, ...keywords] = tuple;
		const normalizedName = normalizeText(shortName, locale);
		const normalizedKeywords = keywords.map(keyword => normalizeText(keyword, locale));
		const keywordPhrases = normalizedKeywords.map(keyword => keyword.phrase);
		const foldedKeywordPhrases = normalizedKeywords.map(keyword => keyword.foldedPhrase);
		const words = [normalizedName.tokens, ...normalizedKeywords.map(keyword => keyword.tokens)].flat();
		const foldedWords = [normalizedName.foldedTokens, ...normalizedKeywords.map(keyword => keyword.foldedTokens)].flat();
		return {
			locale,
			normalizedName: normalizedName.phrase,
			foldedName: normalizedName.foldedPhrase,
			normalizedKeywords: keywordPhrases,
			foldedKeywords: shareIdentical(keywordPhrases, foldedKeywordPhrases),
			words,
			foldedWords: shareIdentical(words, foldedWords)
		};
	};
	const matchesEveryToken = (tokens, words) => {
		return tokens.every(token => words.some(word => word.startsWith(token)));
	};

	// Folding kept both sides as they were — always so in `en` — and then the folded pass can only
	// repeat what the exact one already answered. Unchanged forms are the very same arrays and strings,
	// so one reference check per locale drops that second pass.
	const isFoldingIdle = (normalizedQuery, searchable) => {
		return normalizedQuery.foldedTokens === normalizedQuery.tokens && searchable.foldedWords === searchable.words;
	};

	// Exact and folded forms are tried in that order inside every rank, so a query typed with the CLDR
	// letters wins over a simplified one while rank still means the same three kinds of match.
	const findMatch = (normalizedQuery, searchable) => {
		if (normalizedQuery.tooLong || normalizedQuery.tokens.length === 0) {
			return null;
		}
		const foldingMatters = !isFoldingIdle(normalizedQuery, searchable);
		if (normalizedQuery.phrase === searchable.normalizedName) {
			return {
				rank: 1,
				exact: true
			};
		}
		if (foldingMatters && normalizedQuery.foldedPhrase === searchable.foldedName) {
			return {
				rank: 1,
				exact: false
			};
		}
		if (searchable.normalizedKeywords.includes(normalizedQuery.phrase)) {
			return {
				rank: 2,
				exact: true
			};
		}
		if (foldingMatters && searchable.foldedKeywords.includes(normalizedQuery.foldedPhrase)) {
			return {
				rank: 2,
				exact: false
			};
		}
		if (matchesEveryToken(normalizedQuery.tokens, searchable.words)) {
			return {
				rank: 3,
				exact: true
			};
		}
		if (foldingMatters && matchesEveryToken(normalizedQuery.foldedTokens, searchable.foldedWords)) {
			return {
				rank: 3,
				exact: false
			};
		}
		return null;
	};
	const compareMatches = (left, right) => {
		return left.rank - right.rank || Number(right.exact) - Number(left.exact);
	};
	class EmojiSearchEngine {
		#entries;
		#queryLocales;
		constructor(visibleCatalog, datasets, localLocale) {
			const catalogByKey = new Map();
			visibleCatalog.forEach((catalogItem, catalogOrder) => {
				const symbol = main_core.Type.isString(catalogItem) ? catalogItem : catalogItem.symbol;
				const key = normalizeEmojiKey(symbol);
				if (!catalogByKey.has(key)) {
					catalogByKey.set(key, {
						symbol,
						catalogOrder
					});
				}
			});
			const tuplesByLocale = new Map();
			Object.entries(datasets).forEach(([locale, tuples]) => {
				tuplesByLocale.set(locale, new Map(tuples.map(tuple => [normalizeEmojiKey(tuple[0]), tuple])));
			});
			this.#queryLocales = ['en'];
			if (localLocale && localLocale !== 'en' && datasets[localLocale]) {
				this.#queryLocales.push(localLocale);
			}
			this.#entries = [];
			catalogByKey.forEach(({
				symbol,
				catalogOrder
			}, key) => {
				const englishTuple = tuplesByLocale.get('en')?.get(key);
				if (!englishTuple) {
					return;
				}
				const localTuple = localLocale && localLocale !== 'en' ? tuplesByLocale.get(localLocale)?.get(key) : null;
				const searchableLocales = [buildSearchableLocale(englishTuple, 'en')];
				if (localTuple) {
					searchableLocales.push(buildSearchableLocale(localTuple, localLocale));
				}
				this.#entries.push({
					key,
					symbol,
					catalogOrder,
					accessibleName: localTuple?.[1] ?? englishTuple[1],
					locales: searchableLocales
				});
			});
		}
		search(query) {
			const normalizedQueries = new Map(this.#queryLocales.map(locale => [locale, normalizeQuery(query, locale)]));
			const tooLong = [...normalizedQueries.values()].some(normalized => normalized.tooLong);
			const effective = tooLong || [...normalizedQueries.values()].some(normalized => normalized.tokens.length > 0);
			if (!effective || tooLong) {
				return {
					effective,
					results: []
				};
			}
			const results = [];
			this.#entries.forEach(entry => {
				const matches = entry.locales.map(searchable => {
					const normalizedQuery = normalizedQueries.get(searchable.locale);
					return normalizedQuery ? findMatch(normalizedQuery, searchable) : null;
				}).filter(match => match !== null).sort(compareMatches);
				if (matches.length === 0) {
					return;
				}
				results.push({
					key: entry.key,
					symbol: entry.symbol,
					accessibleName: entry.accessibleName,
					catalogOrder: entry.catalogOrder,
					rank: matches[0].rank,
					exactMatch: matches[0].exact
				});
			});
			results.sort((left, right) => {
				return left.rank - right.rank || Number(right.exactMatch) - Number(left.exactMatch) || left.catalogOrder - right.catalogOrder;
			});
			return {
				effective: true,
				results
			};
		}
	}

	class EmojiSearchLoadError extends Error {
		constructor(message, transient) {
			super(message);
			this.transient = transient;
		}
	}

	const SCHEMA_VERSION = 1;
	const DEFAULT_TIMEOUT = 10000;
	const REVISION_PATTERN = /^(?:sha256:)?([a-f0-9]{64})$/u;
	const ASSET_FILENAME_PREFIX = 'emoji-search-data';
	const ASSET_FILENAME_EXTENSION = 'json';
	const ASSET_DIRECTORY = '/bitrix/js/im/v2/lib/emoji-search-data/dist/';
	const getAssetRevision = entry => {
		const match = REVISION_PATTERN.exec(String(entry?.revision ?? ''));
		return match ? match[1] : null;
	};

	// The whole address is rebuilt from the language and the revision and compared as a whole, the way
	// the server builds it. Matching the filename alone would accept an address that ends with the right
	// name but points somewhere else entirely - another host, or a traversal out of the asset directory.
	const describesOwnAsset = (bitrixLanguage, entry) => {
		const revision = getAssetRevision(entry);
		if (revision === null || !main_core.Type.isStringFilled(entry?.cldrLocale) || !main_core.Type.isStringFilled(entry?.url)) {
			return false;
		}
		const expectedUrl = `${ASSET_DIRECTORY}${ASSET_FILENAME_PREFIX}.${bitrixLanguage}.${revision}.${ASSET_FILENAME_EXTENSION}`;
		return entry.url === expectedUrl;
	};
	const readAssetSetting = () => {
		return main_core.Extension.getSettings('im.v2.lib.emoji-search').get('asset') ?? null;
	};
	const validateDataset = dataset => {
		if (!Array.isArray(dataset) || dataset.length === 0) {
			return false;
		}
		const keys = new Set();
		return dataset.every(tuple => {
			if (!Array.isArray(tuple) || tuple.length < 2 || !tuple.every(value => main_core.Type.isString(value))) {
				return false;
			}
			const canonicalKey = normalizeEmojiKey(tuple[0]);
			if (canonicalKey === '' || tuple[1].trim() === '' || keys.has(canonicalKey)) {
				return false;
			}
			keys.add(canonicalKey);
			return true;
		});
	};
	class EmojiSearchService {
		static #instance;
		#asset;
		#fetcher;
		#timeout;
		#state = 'idle';
		#failureReason = null;
		#transientFailures = 0;
		#inFlightPromise = null;
		#engine = null;
		#listeners = new Set();
		static getInstance() {
			EmojiSearchService.#instance = EmojiSearchService.#instance ?? new EmojiSearchService();
			return EmojiSearchService.#instance;
		}
		constructor(options = {}) {
			this.#asset = 'asset' in options ? options.asset : readAssetSetting();
			this.#fetcher = options.fetcher ?? globalThis.fetch.bind(globalThis);
			this.#timeout = options.timeout ?? DEFAULT_TIMEOUT;
		}
		getSnapshot() {
			return {
				state: this.#state,
				failureReason: this.#failureReason
			};
		}
		subscribe(listener) {
			this.#listeners.add(listener);
			listener(this.getSnapshot());
			return () => this.#listeners.delete(listener);
		}
		ensureReady(visibleCatalog, enabled = true) {
			if (!enabled || this.#state === 'ready' || this.#state === 'degraded') {
				return Promise.resolve(this.getSnapshot());
			}
			if (this.#inFlightPromise) {
				return this.#inFlightPromise;
			}
			const resolved = this.#resolveAsset();
			if (!resolved) {
				this.#setState('degraded', 'invalid_asset_settings');
				return Promise.resolve(this.getSnapshot());
			}
			this.#setState('loading');
			this.#inFlightPromise = this.#load(resolved, visibleCatalog).catch(error => this.#handleFailure(error)).finally(() => {
				this.#inFlightPromise = null;
			});
			return this.#inFlightPromise;
		}
		search(query) {
			return this.#engine?.search(query) ?? {
				effective: false,
				results: []
			};
		}

		// The server already picked the language, so the client only checks that what it got is one
		// coherent asset. Anything else means the manifest and the assets went out of step.
		#resolveAsset() {
			const entry = this.#asset;
			if (entry?.schemaVersion !== SCHEMA_VERSION || !describesOwnAsset(String(entry?.bitrixLanguage ?? ''), entry)) {
				return null;
			}
			return {
				bitrixLanguage: entry.bitrixLanguage,
				entry
			};
		}
		async #load(resolved, visibleCatalog) {
			const controller = new AbortController();
			let timeoutId = null;
			const timeoutPromise = new Promise((resolve, reject) => {
				timeoutId = setTimeout(() => {
					reject(new EmojiSearchLoadError('timeout', true));
					controller.abort();
				}, this.#timeout);
			});
			try {
				const validated = await Promise.race([this.#loadAndValidatePayload(resolved, controller.signal), timeoutPromise]);
				this.#engine = new EmojiSearchEngine(visibleCatalog, validated.datasets, validated.localLocale);
				this.#setState('ready');
				return this.getSnapshot();
			} catch (error) {
				if (error instanceof EmojiSearchLoadError) {
					throw error;
				}
				throw new EmojiSearchLoadError(error?.name === 'AbortError' ? 'aborted' : 'network', true);
			} finally {
				clearTimeout(timeoutId);
			}
		}
		async #loadAndValidatePayload(resolved, signal) {
			const response = await this.#fetcher(resolved.entry.url, {
				signal
			});
			if (!response.ok) {
				if (response.status >= 500 || [408, 425, 429].includes(response.status)) {
					throw new EmojiSearchLoadError(`http_${response.status}`, true);
				}
				throw new EmojiSearchLoadError(`http_${response.status}`, false);
			}
			let payload = null;
			try {
				payload = await response.json();
			} catch (error) {
				if (signal.aborted || error?.name === 'AbortError') {
					throw new EmojiSearchLoadError('timeout', true);
				}
				if (error instanceof SyntaxError) {
					throw new EmojiSearchLoadError('invalid_json', false);
				}
				throw new EmojiSearchLoadError('network', true);
			}
			return this.#validatePayload(payload, resolved);
		}
		#validatePayload(payload, resolved) {
			const {
				entry,
				bitrixLanguage
			} = resolved;
			if (!payload || payload.schemaVersion !== SCHEMA_VERSION || payload.cldrVersion !== entry.cldrVersion || payload.catalogDigest !== entry.catalogDigest || payload.revision !== entry.revision || payload.bitrixLanguage !== bitrixLanguage || !Array.isArray(payload.locales) || payload.locales[0] !== 'en' || !validateDataset(payload.datasets?.en)) {
				throw new EmojiSearchLoadError('invalid_english_payload', false);
			}
			const datasets = {
				en: payload.datasets.en
			};
			const localLocale = entry.cldrLocale === 'en' ? null : entry.cldrLocale;
			if (localLocale && payload.locales[1] === localLocale && validateDataset(payload.datasets?.[localLocale])) {
				datasets[localLocale] = payload.datasets[localLocale];
			}
			return {
				datasets,
				localLocale: datasets[localLocale] ? localLocale : null
			};
		}
		#handleFailure(error) {
			if (!error.transient) {
				this.#setState('degraded', error.message);
				return this.getSnapshot();
			}
			this.#transientFailures += 1;
			this.#setState(this.#transientFailures === 1 ? 'retryable' : 'degraded', error.message);
			return this.getSnapshot();
		}
		#setState(state, failureReason = null) {
			this.#state = state;
			this.#failureReason = failureReason;
			this.#listeners.forEach(listener => listener(this.getSnapshot()));
		}
	}

	exports.EmojiSearchEngine = EmojiSearchEngine;
	exports.EmojiSearchService = EmojiSearchService;
	exports.MAX_QUERY_CODE_POINTS = MAX_QUERY_CODE_POINTS;
	exports.normalizeEmojiKey = normalizeEmojiKey;
	exports.normalizeQuery = normalizeQuery;
	exports.normalizeText = normalizeText;
})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX??{});;
//# sourceMappingURL=emoji-search.bundle.js.map

import { TokenTree } from 'ui.text-parser';
import { type SchemeName } from '../types';
import { type SchemeHandler } from './scheme-handler';

// Keyed by the scheme type, so a scheme missing here does not compile.
const KNOWN_SCHEMES: Record<SchemeName, true> = {
	'http://': true,
	'https://': true,
	'ftp://': true,
	'//': true,
	'bitrix24://': true,
	'mailto:': true,
	'magnet:': true,
	'skype:': true,
	'callto:': true,
	'tel:': true,
};

export const SCHEME_NAMES: ReadonlyArray<SchemeName> = Object.keys(KNOWN_SCHEMES) as SchemeName[];

/**
 * The fixed set of schemes narrowed by the `protocols` option. Values outside the set are ignored,
 * so the set cannot be extended.
 */
export class SchemeSet
{
	#handlers: Map<string, SchemeHandler> = new Map();
	#tree: TokenTree = new TokenTree({ ignoreCase: true });

	constructor(handlers: ReadonlyMap<SchemeName, SchemeHandler>, enabled: SchemeName[] = [...SCHEME_NAMES])
	{
		const allowed = new Set<string>(enabled);
		SCHEME_NAMES.forEach((scheme) => {
			if (!allowed.has(scheme))
			{
				return;
			}

			this.#tree.addToken(scheme);
			const handler = handlers.get(scheme);
			if (handler)
			{
				this.#handlers.set(scheme, handler);
			}
		});
	}

	tree(): TokenTree
	{
		return this.#tree;
	}

	handlerFor(scheme: string): SchemeHandler | null
	{
		// The tree folds only ASCII letters, so a matched scheme name lowercases to a name of the set.
		return this.#handlers.get(scheme.toLowerCase()) ?? null;
	}
}

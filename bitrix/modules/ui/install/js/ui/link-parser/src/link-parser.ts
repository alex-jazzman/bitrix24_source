import { Type } from 'main.core';
import { HrefBuilder } from './href/href-builder';
import { BareLinkMatcher } from './matcher/bare-link-matcher';
import { type LinkMatcher } from './matcher/link-matcher';
import { SchemeMatcher } from './matcher/scheme-matcher';
import { createDefaultHandlers } from './scheme/default-handlers';
import { SchemeSet } from './scheme/scheme-set';
import { ScanCursor } from './scanner/scan-cursor';
import { TokenCollector } from './scanner/token-collector';
import { type LinkParserOptions, type LinkParserToken } from './types';

export class LinkParser
{
	#matchers: LinkMatcher[];
	#schemeMatchers: LinkMatcher[];

	constructor(options: LinkParserOptions = {})
	{
		// Options may come from untyped code or from JSON, so a value of a wrong type falls back to the default.
		const { protocols, defaultProtocol } = Type.isPlainObject(options) ? options : {} as LinkParserOptions;
		const hrefs = new HrefBuilder(defaultProtocol === 'http' ? 'http' : 'https');
		const schemes = new SchemeSet(createDefaultHandlers(hrefs), Type.isArray(protocols) ? protocols : undefined);
		const schemeMatcher = new SchemeMatcher(schemes);
		this.#matchers = [schemeMatcher, new BareLinkMatcher(hrefs)];
		this.#schemeMatchers = [schemeMatcher];
	}

	parse(text: string): LinkParserToken[]
	{
		if (!Type.isStringFilled(text))
		{
			return [];
		}

		const cursor = new ScanCursor(text);
		const collector = new TokenCollector(text);
		while (cursor.hasNext())
		{
			const matchers = this.#matchersAt(cursor);
			if (matchers === null || !this.#matchAt(cursor, collector, matchers))
			{
				cursor.consumeText();
			}
		}

		return collector.finish();
	}

	#matchersAt(cursor: ScanCursor): LinkMatcher[] | null
	{
		if (cursor.atWordBoundary())
		{
			return this.#matchers;
		}

		return cursor.atSchemeBoundary() ? this.#schemeMatchers : null;
	}

	/**
	 * Tries the matchers in order; true when the cursor moved past a link or an absorbed fragment.
	 */
	#matchAt(cursor: ScanCursor, collector: TokenCollector, matchers: LinkMatcher[]): boolean
	{
		const start = cursor.startMatch();
		for (const matcher of matchers)
		{
			const outcome = matcher.match(cursor);
			const moved = cursor.getCurrentPosition() > start;
			if (outcome.kind === 'link' && moved)
			{
				collector.addLink(outcome.token);
				cursor.endLink();

				return true;
			}

			if (outcome.kind === 'absorbed' && moved)
			{
				cursor.absorb();

				return true;
			}

			cursor.restore(start);
		}

		return false;
	}
}

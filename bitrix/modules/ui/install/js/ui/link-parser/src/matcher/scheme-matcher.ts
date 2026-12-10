import { type SchemeSet } from '../scheme/scheme-set';
import { type ScanCursor } from '../scanner/scan-cursor';
import { NONE, type MatchOutcome } from '../types';
import { type LinkMatcher } from './link-matcher';

/**
 * Reads a scheme name from the set case-insensitively and hands the rest to the scheme handler.
 */
export class SchemeMatcher implements LinkMatcher
{
	#schemes: SchemeSet;

	constructor(schemes: SchemeSet)
	{
		this.#schemes = schemes;
	}

	match(cursor: ScanCursor): MatchOutcome
	{
		const start = cursor.getCurrentPosition();
		if (!cursor.consumeTree(this.#schemes.tree()))
		{
			return NONE;
		}

		const handler = this.#schemes.handlerFor(cursor.slice(start));

		return handler === null ? NONE : handler.read(cursor, start);
	}
}

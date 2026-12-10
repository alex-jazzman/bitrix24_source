import { linkToken } from '../link-token';
import { type ScanCursor } from '../scanner/scan-cursor';
import { NONE, type MatchOutcome } from '../types';
import { type SchemeHandler } from './scheme-handler';
import { UrlTailReader } from './url-tail-reader';

/**
 * `magnet:?query`: only a query string follows the scheme.
 */
export class MagnetHandler implements SchemeHandler
{
	#tailReader: UrlTailReader = new UrlTailReader();

	read(cursor: ScanCursor, start: number): MatchOutcome
	{
		const queryStart = cursor.getCurrentPosition();
		this.#tailReader.readQuery(cursor);
		if (cursor.getCurrentPosition() === queryStart)
		{
			return NONE;
		}

		return { kind: 'link', token: linkToken(cursor, start, 'url') };
	}
}

import { type ScanCursor } from './scanner/scan-cursor';
import { type LinkToken } from './types';

/**
 * The link from `start` to the cursor. The href is the link text itself unless `toHref` builds another one.
 */
export function linkToken(
	cursor: ScanCursor,
	start: number,
	type: LinkToken['type'],
	toHref: (value: string) => string = (value) => value,
): LinkToken
{
	const value = cursor.slice(start);

	return { type, value, href: toHref(value), start, end: cursor.getCurrentPosition() };
}

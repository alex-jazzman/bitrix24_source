import { type ScanCursor } from '../scanner/scan-cursor';
import { type MatchOutcome } from '../types';

/**
 * Reads a link of one scheme. The cursor is right after the scheme name, `start` is where the name begins;
 * on `link` the token starts at `start`.
 */
export interface SchemeHandler
{
	read(cursor: ScanCursor, start: number): MatchOutcome;
}

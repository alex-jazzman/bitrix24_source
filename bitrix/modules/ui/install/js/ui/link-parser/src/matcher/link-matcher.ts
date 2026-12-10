import { type ScanCursor } from '../scanner/scan-cursor';
import { type MatchOutcome } from '../types';

export interface LinkMatcher
{
	match(cursor: ScanCursor): MatchOutcome;
}

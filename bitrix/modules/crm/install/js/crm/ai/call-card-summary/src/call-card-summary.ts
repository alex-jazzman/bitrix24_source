import { integrate } from './integrator';

/**
 * TPL-02. The whole public surface of the extension: the card template calls `integrate()` from its
 * `BX.ready()`, and everything else - the tab, its uniqueness and its activity - happens inside.
 */
export class CallCardSummary
{
	static integrate(): void
	{
		integrate().catch(() => null);
	}
}

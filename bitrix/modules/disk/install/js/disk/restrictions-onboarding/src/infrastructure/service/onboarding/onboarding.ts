import { ajax } from 'main.core';

const MARK_SHOWN_ACTION = 'disk.api.restrictions.quota.markOnboardingShown';

/**
 * Writes down that the hint about the section has been shown to the current administrator. The
 * action is idempotent: the same fact written again is not an error, and it answers with no body.
 */
export async function markShown(): Promise<void>
{
	await ajax.runAction(MARK_SHOWN_ACTION, { data: {} });
}

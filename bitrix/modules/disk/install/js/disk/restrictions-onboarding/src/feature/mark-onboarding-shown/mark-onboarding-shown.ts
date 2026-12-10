import { markShown } from '../../infrastructure/service/onboarding/onboarding';

/**
 * Remembers that the administrator has been offered the section of restrictions.
 *
 * The mark follows the show and not the closing of the hint: a hint closed by a reload of the page
 * was never closed, and one that waits for a closing would come back for good.
 */
export async function markOnboardingShown(): Promise<void>
{
	try
	{
		await markShown();
	}
	catch
	{
		// A mark that did not reach the server brings the hint back on the next visit. That costs
		// the administrator one more glance and is nothing to trouble them with here.
	}
}

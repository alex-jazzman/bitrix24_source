import { PresenceConfirmationContract, PresenceConfirmationSubscriptionType } from 'disk.document-header';

import { confirmPresenceFromPull } from '../../../feature/sync-presence/sync-presence';

/**
 * The confirmations of the neighbours in the channel of the confirmations. The handler names the
 * subscription of a message of a browser, and that is what keeps such a message away from the path the
 * roster of the server arrives by: the two never share a map of commands nor a class.
 *
 * A confirmation changes neither the roster nor its revision - it only tells the synchronizer that a
 * participant the server has already published is still there.
 */
export class PresenceConfirmationPullHandler
{
	getSubscriptionType(): string
	{
		return PresenceConfirmationSubscriptionType;
	}

	getModuleId(): string
	{
		return PresenceConfirmationContract.moduleId;
	}

	getMap(): Record<string, (payload: unknown) => void>
	{
		return {
			[PresenceConfirmationContract.command]: confirmPresenceFromPull,
		};
	}
}

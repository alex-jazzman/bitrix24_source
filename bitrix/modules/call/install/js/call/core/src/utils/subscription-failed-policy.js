import { RoomSenderKind } from './resolve-room-sender';

/**
 * Decides the fate of a SubscriptionFailed message. The message is sent by the subscriber whose
 * subscription broke, so two different things arrive on one event name: a request to republish our
 * own track, and the echo of our own request. Each is honoured only for the sender entitled to it,
 * and the republications a room can force on us are capped for the whole media session.
 *
 * Pure logic, no side effects: the caller reads its own state, applies the verdict and logs the reason.
 */

export const SubscriptionFailedAction = {
	Republish: 'republish',
	MarkFailed: 'markFailed',
	Ignore: 'ignore',
};

/**
 * Forced republications of one track source per media session. The per-episode budget
 * (republicationTries) is reset by regular actions such as a camera toggle, so it caps a burst but
 * not a whole media session. The counter itself lives with the call api instance: a re-entry into
 * the conference builds a new one and starts from zero.
 */
export const FORCED_REPUBLICATION_LIMIT = 10;

/**
 * @param {Object} request
 * @param {{kind: string, participant: ?Object}} request.sender result of resolveRoomSender
 * @param {{userId: number|string, trackSource: number, trackId: ?string}} request.content message body
 * @param {number|string} request.ownUserId
 * @param {?Object} request.targetParticipant participant owning content.userId, null when gone
 * @param {boolean} request.hasPendingSubscription whether a subscription to content.trackId is in flight
 * @param {boolean} request.isSourceRepublishable whether a republication of content.trackSource can
 *   hand a track back at all - the engine answers by the kinds its getTrack has a branch for
 * @param {boolean} request.isSourcePublished whether we publish content.trackSource at all
 * @param {number} request.forcedRepublications republications of content.trackSource forced so far
 * @param {number} request.forcedRepublicationLimit
 * @returns {{action: string, reason: string}} action is one of SubscriptionFailedAction
 */
export function resolveSubscriptionFailedAction({
	sender,
	content,
	ownUserId,
	targetParticipant,
	hasPendingSubscription,
	isSourceRepublishable = false,
	isSourcePublished = false,
	forcedRepublications = 0,
	forcedRepublicationLimit = FORCED_REPUBLICATION_LIMIT,
})
{
	if (sender?.kind !== RoomSenderKind.Self && sender?.kind !== RoomSenderKind.Participant)
	{
		return ignore('unknown-sender');
	}

	// Loose on purpose: the message carries the user id as the server typed it, and the receiver
	// compares it the same way. A strict comparison here would change today's behaviour.
	// eslint-disable-next-line eqeqeq
	if (content?.userId == ownUserId)
	{
		if (sender.kind === RoomSenderKind.Self)
		{
			return ignore('self-asked-republish');
		}

		// A kind a republication cannot hand a track back for is worse than useless to republish: the
		// republication unpublishes the source, gets nothing back and ends by releasing the capture slot
		// of the kind - and a kind that shares its slot with another one takes that one down with it.
		// Which kinds those are is known where the capture is taken, so the engine answers and the
		// policy only asks; the answer defaults to a refusal, so an adapter that says nothing about a
		// kind refuses it. Named ahead of the publication of the source because it holds whatever we
		// publish: the kind itself has nothing to put back.
		if (!isSourceRepublishable)
		{
			return ignore('source-not-republishable');
		}

		// A source we do not publish has nothing to republish: there the republication begins with a
		// capture, so a message about the screen would open the system picker and one about the
		// microphone would take the microphone, with nobody on this side asking for either. The regular
		// caller asks itself the same question before asking for a republication. The refusal stands
		// ahead of the budget on purpose: a message we refuse must cost nothing, or a burst about a
		// source we are silent on would empty its budget for the whole media session and leave the
		// source without recovery once we do publish it.
		if (!isSourcePublished)
		{
			return ignore('source-not-published');
		}

		if (forcedRepublications >= forcedRepublicationLimit)
		{
			return ignore('forced-republication-budget-spent');
		}

		return { action: SubscriptionFailedAction.Republish, reason: 'remote-asked-republish' };
	}

	// A broken subscription is known to its own side only, so a report about somebody else's track
	// is a fact nobody but us can state.
	if (sender.kind !== RoomSenderKind.Self)
	{
		return ignore('foreign-mark-failed');
	}

	if (!targetParticipant)
	{
		return ignore('unknown-target');
	}

	if (hasPendingSubscription || !targetParticipant.getTrack(content.trackSource))
	{
		return { action: SubscriptionFailedAction.MarkFailed, reason: 'own-subscription-failed' };
	}

	return ignore('no-local-failure');
}

function ignore(reason)
{
	return { action: SubscriptionFailedAction.Ignore, reason };
}

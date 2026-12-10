/**
 * Names the sender of a room message by the user id the server put on it: the local participant,
 * a participant of the current room, or nobody. An id that matches nothing in the room earns
 * no rights — the caller decides what to do with such a message.
 *
 * Pure logic, no side effects: the room composition and the own user id come from the caller's state.
 */

export const RoomSenderKind = {
	Unknown: 'unknown',
	Self: 'self',
	Participant: 'participant',
};

/**
 * The room composition is keyed by user id, so an id names at most one participant and the lookup
 * needs no scan. The own side is checked first: it is the only kind allowed to report a failed
 * subscription, and a composition that happened to hold our own id must not take that right away.
 *
 * @param {?string} senderUserId user id of the sender as the server confirmed it
 * @param {{ownUserId: number|string, participants: Object}} room own user id and participants by user id
 * @returns {{kind: string, participant: ?Object}} kind is one of RoomSenderKind; participant is set
 *          for RoomSenderKind.Participant only
 */
export function resolveRoomSender(senderUserId, { ownUserId, participants } = {})
{
	if (!senderUserId)
	{
		return unknownSender();
	}

	// Loose on purpose: the id comes out of the socket as a string while the own one is kept as a
	// number, and the rest of this code compares them the same way.
	// eslint-disable-next-line eqeqeq
	if (senderUserId == ownUserId)
	{
		return { kind: RoomSenderKind.Self, participant: null };
	}

	const room = participants ?? {};

	if (!Object.hasOwn(room, senderUserId))
	{
		return unknownSender();
	}

	return { kind: RoomSenderKind.Participant, participant: room[senderUserId] };
}

function unknownSender()
{
	return { kind: RoomSenderKind.Unknown, participant: null };
}

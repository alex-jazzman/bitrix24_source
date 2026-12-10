// The server rings every invited user, the sender included, so the sender's own copy of
// `Call::incoming` must not raise a card. Only a positive sender counts: a guest has userId 0,
// and an absent sender would otherwise match it and silence the card for every guest.
export function isOwnInvite(inviteSenderId, userId): boolean
{
	const senderId = Number(inviteSenderId);

	return senderId > 0 && senderId === Number(userId);
}

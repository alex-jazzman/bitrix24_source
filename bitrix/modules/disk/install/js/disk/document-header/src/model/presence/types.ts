/**
 * Everyone who has the document open. A participant is described by exactly what the server tells
 * about them - a name and an avatar - and nothing is derived on the client: seeing the list gives no
 * rights either on the object or on the profiles.
 */
export type PresenceParticipant = {
	id: number,
	name: string,
	avatar: string,
	// every anonymous viewer of the opening arrives as one participant, and only in the starting roster
	isGuest: boolean,
	// whether the server says every opening of this participant keeps the contour of confirmations; only
	// such a participant is ever hidden by silence, so an unknown flag reads as `false`
	isConfirming: boolean,
};

/** The starting roster of the opening: the composition confirmed by the server and its revision. */
export type PresenceRoster = {
	revision: number,
	participants: PresenceParticipant[],
};

export type PresenceState = {
	participants: PresenceParticipant[],
	revision: number,
	// false until the starting roster arrives: an incomplete stack must not be shown at all
	isAvailable: boolean,
	// the scope of this opening; a live event about any other one is not ours
	scope: string,
	// when a participant of the roster was last heard confirming itself; whoever was never heard is absent
	heardAt: Record<number, number>,
	// whom this opening confirms itself as; 0 leaves it out of the contour of confirmations entirely
	selfId: number,
	// when this opening last heard a confirmation about itself; 0 means its own channel has proved nothing
	selfHeardAt: number,
	// how long a participant stays in the stack after the confirmation last heard from it; 0 hides no one
	confirmationTtl: number,
	// the moment the stack was last judged by, moved by the beat of the opening so silence alone hides
	checkedAt: number,
	// the tokens of the confirmations this opening has sent lately, by the moment each of them was sent;
	// a confirmation carrying one of them came back from the channel and belongs to nobody else
	sentEchoes: Record<string, number>,
};

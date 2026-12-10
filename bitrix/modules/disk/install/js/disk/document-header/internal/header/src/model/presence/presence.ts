import { defineStore } from 'ui.vue3.pinia';

import { type PresenceParticipant, type PresenceState } from 'disk.document-header';

/**
 * Whether the silence of the neighbours proves anything at all. An opening hears its own confirmations,
 * so hearing itself is what tells a working channel from a broken one: while this opening cannot hear
 * itself - a lost connection, a sleeping laptop, a tab the browser froze - the silence around it says
 * nothing about the neighbours and hides nobody.
 */
function isOwnChannelAlive(state: PresenceState): boolean
{
	return state.selfHeardAt > 0 && state.checkedAt - state.selfHeardAt <= state.confirmationTtl;
}

export const usePresenceStore = defineStore('diskDocumentHeaderPresence', {
	state: (): PresenceState => ({
		participants: [],
		revision: 0,
		isAvailable: false,
		scope: '',
		heardAt: {},
		selfId: 0,
		selfHeardAt: 0,
		confirmationTtl: 0,
		checkedAt: 0,
		sentEchoes: {},
	}),
	getters: {
		guest: (state: PresenceState): PresenceParticipant | null => {
			return state.participants.find((participant: PresenceParticipant) => participant.isGuest) ?? null;
		},
		/**
		 * Whether a confirmation of this opening would reach anyone it matters to. Alone in the roster it
		 * confirms itself to nobody: there is no neighbour to be hidden from, and the anonymous record keeps
		 * no contour of its own. A neighbour joining arrives with the roster, so the silence ends with it.
		 */
		hasNeighbours: (state: PresenceState): boolean => {
			return state.participants.some(
				(participant: PresenceParticipant) => !participant.isGuest && participant.id !== state.selfId,
			);
		},
		/**
		 * Whether moving the moment the stack is judged by can change what the stack shows at all: without a
		 * span of silence nobody is ever hidden, and an empty roster holds nobody to hide.
		 */
		judgesBySilence: (state: PresenceState): boolean => {
			return state.confirmationTtl > 0 && state.participants.length > 0;
		},
		/**
		 * Whether a confirmation carrying this token is the message of this opening come back to it. The
		 * token is trusted for the same span a confirmation is, so what it proves is what the hiding rests
		 * on: a message this opening sent a moment ago travelled the channel and arrived back. A neighbour
		 * repeating a token it overheard proves the very same thing, and a token older than the span proves
		 * nothing and is refused.
		 */
		isOwnEcho: (state: PresenceState) => (echo: string, heardAt: number): boolean => {
			const sentAt = state.sentEchoes[echo];

			return echo !== ''
				&& sentAt !== undefined
				&& heardAt >= sentAt
				&& heardAt - sentAt <= state.confirmationTtl
			;
		},
		/**
		 * Whom the stack shows. A participant is hidden by silence alone: the confirmations of that one
		 * were heard and stopped coming for longer than they are trusted for. Whoever was never heard is
		 * shown - an absent mark means no live channel rather than a departure - and so is whoever the
		 * server does not call confirming, because the silence of such a participant is their normal state.
		 * The single record of the anonymous visitors is not governed by this contour at all.
		 */
		visibleParticipants: (state: PresenceState): PresenceParticipant[] => {
			if (state.confirmationTtl <= 0 || !isOwnChannelAlive(state))
			{
				return state.participants;
			}

			return state.participants.filter((participant: PresenceParticipant) => {
				const heardAt = state.heardAt[participant.id];

				return participant.isGuest
					|| !participant.isConfirming
					|| heardAt === undefined
					|| state.checkedAt - heardAt <= state.confirmationTtl
				;
			});
		},
	},
	actions: {
		setParticipants(participants: PresenceParticipant[]): void
		{
			this.participants = participants;
			// the roster is the ceiling of the marks: the ones it no longer names would pile up forever
			const heardAt: Record<number, number> = {};
			participants.forEach((participant: PresenceParticipant) => {
				const heard = this.heardAt[participant.id];
				if (heard !== undefined)
				{
					heardAt[participant.id] = heard;
				}
			});
			this.heardAt = heardAt;
		},
		/** A participant outside the roster is not marked: a confirmation works on hiding and nothing else. */
		markHeard(participantId: number, heardAt: number): void
		{
			if (!this.participants.some((participant: PresenceParticipant) => participant.id === participantId))
			{
				return;
			}

			this.heardAt = { ...this.heardAt, [participantId]: heardAt };
			this.checkedAt = Math.max(this.checkedAt, heardAt);
		},
		/** The evidence that the channel of this opening still delivers; the roster has no say in it. */
		markSelfHeard(heardAt: number): void
		{
			this.selfHeardAt = Math.max(this.selfHeardAt, heardAt);
		},
		/**
		 * Remembers a confirmation this opening has just sent. A token kept past the span a confirmation is
		 * trusted for would let an echo of it stand for a channel which has since gone quiet, so the ledger
		 * holds exactly the tokens still worth recognizing.
		 */
		noteConfirmationSent(echo: string, sentAt: number): void
		{
			const sentEchoes: Record<string, number> = { [echo]: sentAt };
			Object.entries(this.sentEchoes).forEach(([token, moment]: [string, number]) => {
				if (sentAt - moment <= this.confirmationTtl)
				{
					sentEchoes[token] = moment;
				}
			});

			this.sentEchoes = sentEchoes;
		},
		setSelfId(selfId: number): void
		{
			this.selfId = selfId;
		},
		setConfirmationTtl(confirmationTtl: number): void
		{
			this.confirmationTtl = confirmationTtl;
		},
		setCheckedAt(checkedAt: number): void
		{
			this.checkedAt = checkedAt;
		},
		setRevision(revision: number): void
		{
			this.revision = revision;
		},
		setAvailable(isAvailable: boolean): void
		{
			this.isAvailable = isAvailable;
		},
		setScope(scope: string): void
		{
			this.scope = scope;
		},
	},
});

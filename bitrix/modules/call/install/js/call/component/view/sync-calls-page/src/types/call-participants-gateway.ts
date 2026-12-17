import { type CallParticipant } from './call-list-row';

// The port of the roster of a call: the view layer declares what it needs, the composition root
// decides who satisfies it.

// The whole number travels with the call: a row of a call still going comes back with a new number
// as people join, and an implementation that remembers what it read tells a stale roster by it.
export type CallRosterRequest = {
	sourceCallId: number;
	participantsTotal: number;
};

export type CallParticipantsGateway = {
	// rejects when the roster could not be read; the reason does not cross the border of the port
	fetchParticipants: (request: CallRosterRequest) => Promise<CallParticipant[]>;
};

// The provider and the consumer live in different extensions, so the key is declared once here.
export const CallParticipantsGatewayKey = 'callParticipantsGateway';

import { ajax, Type, type AjaxResponse } from 'main.core';

import {
	type CallParticipant,
	type CallParticipantsGateway,
	type CallRosterRequest,
} from 'call.component.view.sync-calls-page';

import { mapParticipants } from '../mapper/call-log-mapper';
import { type CallLogRawParticipant } from '../mapper/call-log-response';

// The port of the roster satisfied by the journal of the portal. A file of its own and not a method of
// the adapter of the journal: that one closes a request by a newer one, while a roster is closed by
// nothing -- a layer shut before the answer drops the answer on its own side.

const GET_PARTICIPANTS_ACTION = 'call.CallLog.getParticipants';

// The most calls the memory keeps: a page lives for hours, and a memory with no bound would keep every
// row the cursor ever stopped on.
const ROSTER_MEMORY_LIMIT = 32;

export type CallLogParticipantsPayload = {
	participants: CallLogRawParticipant[];
};

export type CallLogParticipantsRequest = {
	data: {
		// the session of the call; the id of the record of the journal points at another thing
		sourceCallId: number;
	};
};

// The action answers with no data next to an error of its own.
export type CallLogParticipantsRunAction = (
	action: string,
	config: CallLogParticipantsRequest,
) => Promise<AjaxResponse<CallLogParticipantsPayload | null>>;

export type ParticipantsGatewayOptions = {
	// the transport is a dependency and not a global: the unit suite hands a double in
	runAction?: CallLogParticipantsRunAction;
};

// The request is kept and not its answer: a second ask within one round trip waits for the first one.
type RememberedRoster = {
	participantsTotal: number;
	roster: Promise<CallParticipant[]>;
};

function isEnvelope(value: unknown): value is AjaxResponse<unknown>
{
	return Type.isObjectLike(value) && Type.isString(value.status) && Type.isArray(value.errors);
}

function reasonOf(envelope: AjaxResponse<unknown>): string
{
	const [firstError] = envelope.errors;

	return firstError ? String(firstError.code) : envelope.status;
}

// Errors of the action, a status other than success and a failure of the network are one state for the
// layer, so all of them leave the port as one Error that names what was said.
function refusalOf(reason: unknown): Error
{
	if (reason instanceof Error)
	{
		return reason;
	}

	const said = isEnvelope(reason) ? reasonOf(reason) : String(reason);

	return new Error(`${GET_PARTICIPANTS_ACTION}: the journal refused the request (${said})`);
}

export function createRestCallParticipantsGateway(options: ParticipantsGatewayOptions = {}): CallParticipantsGateway
{
	// Read at the moment of the request and not at creation, the way the adapter of the journal does.
	const runAction: CallLogParticipantsRunAction = options.runAction ?? (
		(
			action: string,
			config: CallLogParticipantsRequest,
		): Promise<AjaxResponse<CallLogParticipantsPayload | null>> => {
			return ajax.runAction(action, config);
		}
	);

	// Lives as long as the adapter, and one adapter is built per assembly of the page.
	const remembered: Map<number, RememberedRoster> = new Map();

	// A Map hands its keys back in the order they were put in, and a record is put in anew on every use,
	// so the first key is the call nobody has asked for the longest.
	function remember(sourceCallId: number, record: RememberedRoster): void
	{
		remembered.delete(sourceCallId);

		if (remembered.size >= ROSTER_MEMORY_LIMIT)
		{
			const [leastRecentCallId] = remembered.keys();

			remembered.delete(leastRecentCallId);
		}

		remembered.set(sourceCallId, record);
	}

	async function read(sourceCallId: number): Promise<CallParticipant[]>
	{
		let response: AjaxResponse<CallLogParticipantsPayload | null> | null = null;

		try
		{
			response = await runAction(GET_PARTICIPANTS_ACTION, { data: { sourceCallId } });
		}
		catch (reason)
		{
			throw refusalOf(reason);
		}

		if (response.status !== 'success' || response.errors.length > 0)
		{
			throw refusalOf(response);
		}

		return mapParticipants(response.data?.participants);
	}

	// A newer request of the call may have taken the place by now, and that one stays.
	function forget(sourceCallId: number, roster: Promise<CallParticipant[]>): void
	{
		if (remembered.get(sourceCallId)?.roster === roster)
		{
			remembered.delete(sourceCallId);
		}
	}

	// A refusal is not kept, or the call could never be asked for again.
	function forgetRefused(sourceCallId: number, roster: Promise<CallParticipant[]>): void
	{
		roster.catch((): void => forget(sourceCallId, roster));
	}

	// A call of Sync comes under a negative id, and its roster is its chat as it is now: a member replaced by
	// another leaves the number as it was. Its request is shared within one round trip and not kept past it.
	function forgetSettled(sourceCallId: number, roster: Promise<CallParticipant[]>): void
	{
		const forgetRoster = (): void => forget(sourceCallId, roster);

		roster.then(forgetRoster).catch(forgetRoster);
	}

	return {
		fetchParticipants: (request: CallRosterRequest): Promise<CallParticipant[]> => {
			const { sourceCallId, participantsTotal } = request;
			const kept = remembered.get(sourceCallId);
			// A call that is over never changes its number, and a call still going comes back with a new
			// one as people join: an unchanged number is an unchanged roster.
			const isRosterKept = kept !== undefined && kept.participantsTotal === participantsTotal;

			if (isRosterKept)
			{
				remember(sourceCallId, kept);

				return kept.roster;
			}

			const roster = read(sourceCallId);

			remember(sourceCallId, { participantsTotal, roster });

			if (sourceCallId < 0)
			{
				forgetSettled(sourceCallId, roster);
			}
			else
			{
				forgetRefused(sourceCallId, roster);
			}

			return roster;
		},
	};
}

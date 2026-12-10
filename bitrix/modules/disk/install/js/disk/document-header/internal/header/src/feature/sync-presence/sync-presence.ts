import { Type } from 'main.core';

import {
	documentHeaderService,
	HeaderErrorCode,
	type HeaderServiceError,
	type PresenceConfig,
	type PresenceConfirmation,
	type PresenceParticipant,
	PresencePullContract,
} from 'disk.document-header';

import { usePresenceStore } from '../../model/presence/presence';

export type PresenceLoadResult = { success: true } | { success: false, error: HeaderServiceError };

/** The refusal of a request there is nothing to make it by; the block stays as unavailable as it starts. */
const NoSessionError: HeaderServiceError = { code: HeaderErrorCode.NoDocumentSession, message: '' };

/** The roster as the `documentPresence` command delivers it on the wire. */
type RosterEvent = {
	scope: string,
	revision: number,
	participants: PresenceParticipant[],
};

/**
 * The starting roster of the opening. A roster that could not be received leaves the block
 * unavailable: an empty stack and a knowingly incomplete one are both worse than no stack at all.
 *
 * The answer travels next to the live channel and may arrive after it: a roster older than the one
 * already applied describes a state which is no longer true, so it confirms the block and changes
 * nothing else.
 */
export async function loadInitialPresence(
	documentSessionHash: string | undefined,
	unifiedLinkSignature?: string,
): Promise<PresenceLoadResult>
{
	// the roster belongs to a session of a document; an opening without one carries no such element at all
	if (!Type.isStringFilled(documentSessionHash))
	{
		return { success: false, error: NoSessionError };
	}

	const store = usePresenceStore();
	const result = await documentHeaderService.getPresence(documentSessionHash, unifiedLinkSignature);
	if (!result.success)
	{
		store.setAvailable(false);

		return { success: false, error: result.error };
	}

	if (result.data.revision >= store.revision)
	{
		store.setParticipants(result.data.participants);
		store.setRevision(result.data.revision);
	}

	store.setAvailable(true);

	return { success: true };
}

/**
 * The presence configuration the server gave to this opening. The name of the pull command comes from
 * it and is compared with the one the header expects, so a configuration built for anything else than
 * the `documentPresence` command of `disk` leaves the live channel unused: the block then keeps the
 * last confirmed roster.
 *
 * @param participantId whom this opening confirms itself as; hearing that very one is how the opening
 *                      learns its own channel still delivers.
 * @returns whether the live channel described by the configuration may be listened to.
 */
export function applyPresenceConfig(config: PresenceConfig, participantId: number = 0): boolean
{
	const store = usePresenceStore();
	const isUsable = Type.isPlainObject(config)
		&& config.enabled === true
		&& config.moduleId === PresencePullContract.moduleId
		&& config.command === PresencePullContract.command
		&& Type.isStringFilled(config.scope)
	;

	store.setScope(isUsable ? config.scope : '');
	store.setSelfId(isUsable && isParticipantId(participantId) ? participantId : 0);
	// a configuration that named no span of silence hides nobody at all
	store.setConfirmationTtl(isUsable && isConfirmationTtl(config.confirmationTtl) ? config.confirmationTtl : 0);

	return isUsable;
}

/**
 * A neighbour saying it is still there. The roster of the server is the ceiling of such a message: a
 * confirmation about someone outside the roster is dropped whole, and one about a participant of it only
 * postpones the moment they are hidden. Nothing of a profile travels this way and nothing of it is read.
 *
 * The confirmations of this opening travel the same channel back to it, and that echo is the only thing
 * proving the channel delivers at all - which is why it is noted apart from the marks of the roster.
 *
 * Every opening of the scope speaks in one channel, so the sender of a message is not attested by anything
 * the channel itself carries: the identifier in the body is a claim of the author about the author. The
 * opening therefore knows its own message by the token it minted for it and by nothing else, and a message
 * naming this opening without such a token is dropped whole - the mark of a working channel of its own is
 * what the hiding by silence stands on, and a neighbour has no say in it.
 */
export function confirmPresenceFromPull(payload: unknown): void
{
	const confirmation = readConfirmationEvent(payload);
	if (confirmation === null)
	{
		return;
	}

	const store = usePresenceStore();
	if (store.scope === '' || confirmation.scope !== store.scope)
	{
		return;
	}

	const heardAt = Date.now();
	if (store.isOwnEcho(confirmation.echo, heardAt))
	{
		store.markSelfHeard(heardAt);
		store.markHeard(store.selfId, heardAt);

		return;
	}

	if (store.selfId > 0 && confirmation.participantId === store.selfId)
	{
		return;
	}

	store.markHeard(confirmation.participantId, heardAt);
}

/**
 * Silence is not an event: a participant who stopped confirming themselves would stay in the stack until
 * something else happened on the page. The beat of the opening moves the moment the stack is judged by,
 * so the hiding comes of the silence itself.
 *
 * The moment is left alone where it decides nothing: an empty roster and a contour the server described
 * none of would only make the stack rebuild itself every beat for the same answer.
 */
export function refreshPresenceVisibility(): void
{
	const store = usePresenceStore();
	if (!store.judgesBySilence)
	{
		return;
	}

	store.setCheckedAt(Date.now());
}

/**
 * A change of the roster reported by the live channel. The event carries named participants only, so the
 * guest of the starting roster is kept as it is: the live channel neither adds nor removes it.
 */
export function syncPresenceFromPull(payload: unknown): void
{
	const roster = readRosterEvent(payload);
	if (roster === null)
	{
		return;
	}

	const store = usePresenceStore();
	if (store.scope === '' || roster.scope !== store.scope || roster.revision <= store.revision)
	{
		return;
	}

	const guest = store.guest;
	const named = roster.participants.filter((participant: PresenceParticipant) => participant.id > 0);

	store.setParticipants(guest === null ? named : [guest, ...named]);
	store.setRevision(roster.revision);
}

/**
 * @returns `null` for anything that does not describe a roster; a single unreadable participant
 *          refuses the whole event, because a partly read roster would silently lose someone.
 */
function readRosterEvent(payload: unknown): RosterEvent | null
{
	if (!Type.isPlainObject(payload))
	{
		return null;
	}

	const event = payload as Record<string, unknown>;
	if (!Type.isStringFilled(event.scope) || !isRevision(event.revision) || !Type.isArray(event.participants))
	{
		return null;
	}

	const participants: PresenceParticipant[] = [];
	for (const item of event.participants as unknown[])
	{
		const participant = readParticipant(item);
		if (participant === null)
		{
			return null;
		}

		participants.push(participant);
	}

	return {
		scope: event.scope as string,
		revision: event.revision as number,
		participants,
	};
}

function readParticipant(item: unknown): PresenceParticipant | null
{
	if (!Type.isPlainObject(item))
	{
		return null;
	}

	const participant = item as Record<string, unknown>;
	if (!Type.isNumber(participant.id) || !Type.isStringFilled(participant.name))
	{
		return null;
	}

	const avatar = participant.avatar;
	if (!Type.isString(avatar) && !Type.isNil(avatar))
	{
		return null;
	}

	return {
		id: participant.id as number,
		name: participant.name as string,
		avatar: Type.isString(avatar) ? (avatar as string) : '',
		// the live channel serves named participants only; anonymous ones exist in the starting roster
		isGuest: false,
		// a roster of a server which knows nothing of the contour names nobody as keeping it
		isConfirming: participant.isConfirming === true,
	};
}

/** @returns `null` for anything that does not describe a confirmation of a named participant. */
function readConfirmationEvent(payload: unknown): PresenceConfirmation | null
{
	if (!Type.isPlainObject(payload))
	{
		return null;
	}

	const event = payload as Record<string, unknown>;
	if (!Type.isStringFilled(event.scope) || !isParticipantId(event.participantId))
	{
		return null;
	}

	return {
		scope: event.scope as string,
		participantId: event.participantId as number,
		// a message which carries no token of its own is somebody else's, and that is all it has to say
		echo: Type.isStringFilled(event.echo) ? event.echo as string : '',
	};
}

function isParticipantId(value: unknown): boolean
{
	return Type.isNumber(value) && Number.isInteger(value) && (value as number) > 0;
}

function isConfirmationTtl(value: unknown): boolean
{
	return Type.isNumber(value) && Number.isFinite(value) && (value as number) > 0;
}

function isRevision(value: unknown): boolean
{
	return Type.isNumber(value) && Number.isFinite(value) && (value as number) >= 0;
}

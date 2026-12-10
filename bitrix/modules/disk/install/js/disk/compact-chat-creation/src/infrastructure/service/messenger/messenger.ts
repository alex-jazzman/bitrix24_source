import { ajax, Runtime, Type } from 'main.core';

import { mapAddChatResponse, mapConfigToCreatePermission } from './mappers';
import {
	type AddChatFields,
	type AddChatRequest,
	type ApplicationConfigRequest,
	type CreatedChat,
	type MessengerServiceErrorReason,
} from './types';

export const MessengerErrorReason = {
	accessDenied: 'accessDenied',
	failed: 'failed',
	unknownOutcome: 'unknownOutcome',
} as const;

/**
 * Why `im.v2.Chat.add` gave no chat. The message is fixed: what the server said never leaves the service.
 */
export class MessengerServiceError extends Error
{
	readonly reason: MessengerServiceErrorReason;

	constructor(reason: MessengerServiceErrorReason)
	{
		super(`Chat was not created: ${reason}`);
		this.name = 'MessengerServiceError';
		this.reason = reason;
	}
}

type MessengerPublic = { Messenger?: { v2enabled?: unknown } | null };

/**
 * Whether the messenger of the public `im.public` facade, loaded on demand, runs V2.
 *
 * @returns `false` when the facade has no messenger, `null` when the facade did not load or does
 *          not tell whether V2 is enabled
 */
export async function loadV2Enabled(): Promise<boolean | null>
{
	const exports = await loadImPublic();
	if (exports === null)
	{
		return null;
	}

	const messenger = exports.Messenger;
	if (Type.isNil(messenger))
	{
		return false;
	}

	return Type.isBoolean(messenger.v2enabled) ? messenger.v2enabled : null;
}

export async function addChat(fields: AddChatFields): Promise<CreatedChat>
{
	const response = await requestAddChat({
		fields: { type: 'CHAT', title: fields.title, users: fields.users },
	});

	const chat = mapAddChatResponse(Type.isPlainObject(response) ? response.data : null);
	if (chat === null)
	{
		// the server answered with success, so the chat may exist even though the answer does not name it
		throw new MessengerServiceError(MessengerErrorReason.unknownOutcome);
	}

	return chat;
}

/**
 * @returns `null` when the request failed or the answer does not state the right
 */
export async function fetchCreateChatPermission(): Promise<boolean | null>
{
	const data: ApplicationConfigRequest = { deviceType: 'browser' };
	try
	{
		const response: unknown = await ajax.runAction('im.v2.Application.config', { data });

		return mapConfigToCreatePermission(Type.isPlainObject(response) ? response.data : null);
	}
	catch
	{
		return null;
	}
}

async function loadImPublic(): Promise<MessengerPublic | null>
{
	try
	{
		return await Runtime.loadExtension('im.public') as MessengerPublic;
	}
	catch
	{
		return null;
	}
}

async function requestAddChat(data: AddChatRequest): Promise<unknown>
{
	try
	{
		return await ajax.runAction('im.v2.Chat.add', { data });
	}
	catch (rejection)
	{
		throw new MessengerServiceError(reasonOfRejection(rejection));
	}
}

/**
 * `ajax.runAction` rejects with the envelope of the answer when the controller reported errors, and with
 * a `NETWORK_ERROR` envelope when no answer was read: then the request may have been executed.
 */
function reasonOfRejection(rejection: unknown): MessengerServiceErrorReason
{
	const errors = Type.isPlainObject(rejection) && Type.isArrayFilled(rejection.errors) ? rejection.errors : [];
	const codes = errors.map((error: unknown) => (Type.isPlainObject(error) ? error.code : null));
	if (codes.length === 0 || codes.includes('NETWORK_ERROR'))
	{
		return MessengerErrorReason.unknownOutcome;
	}

	return codes.includes('ACCESS_DENIED') ? MessengerErrorReason.accessDenied : MessengerErrorReason.failed;
}

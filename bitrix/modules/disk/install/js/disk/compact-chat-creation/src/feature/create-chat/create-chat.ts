import { Type } from 'main.core';

import {
	addChat,
	loadV2Enabled,
	MessengerErrorReason,
	MessengerServiceError,
} from '../../infrastructure/service/messenger/messenger';
import { type CreatedChat } from '../../infrastructure/service/messenger/types';

export type { CreatedChat };

export type ChatDraft = {
	title: string,
	userIds: number[],
};

/**
 * Creates the chat of the draft instead of im.v2.Chat.add. Resolves with the created chat only when it is created;
 * rejects otherwise, whatever is known about the chat.
 */
export type CreateChatProvider = (draft: ChatDraft) => Promise<CreatedChat>;

/**
 * Whether a chat can be created here at all: the messenger publishes its public API and runs V2.
 * The right of the user is not checked - the server refuses the creation itself.
 */
export async function isChatCreationEnabled(): Promise<boolean>
{
	return (await loadV2Enabled()) === true;
}

/**
 * An ordinary group chat of the title and the chosen users, by the provider when it is given. The current user is
 * not filtered out: the server adds the author anyway.
 *
 * @throws MessengerServiceError, also for an empty title, which is refused without a request; with the provider,
 *         whatever it rejected with, and MessengerServiceError when what it resolved is not a created chat
 */
export async function createChat(draft: ChatDraft, provider: CreateChatProvider | null = null): Promise<CreatedChat>
{
	const title = draft.title.trim();
	if (!Type.isStringFilled(title))
	{
		throw new MessengerServiceError(MessengerErrorReason.failed);
	}

	const users = [...new Set(draft.userIds)].filter((id: number) => Number.isSafeInteger(id) && id > 0);
	if (!Type.isFunction(provider))
	{
		return addChat({ title, users });
	}

	const chat: unknown = await provider({ title, userIds: users });
	if (!isCreatedChat(chat))
	{
		throw new MessengerServiceError(MessengerErrorReason.unknownOutcome);
	}

	return { dialogId: chat.dialogId, chatId: chat.chatId };
}

function isCreatedChat(chat: unknown): chat is CreatedChat
{
	if (!Type.isPlainObject(chat))
	{
		return false;
	}

	const chatId = chat.chatId;

	return Number.isSafeInteger(chatId) && (chatId as number) > 0 && chat.dialogId === `chat${chatId}`;
}

/**
 * Whether `createChat` failed because the server denied the user the right to create a group chat.
 */
export function isAccessDenied(error: unknown): boolean
{
	return error instanceof MessengerServiceError && error.reason === MessengerErrorReason.accessDenied;
}

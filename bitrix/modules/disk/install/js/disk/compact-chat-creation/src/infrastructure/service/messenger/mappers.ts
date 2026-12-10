import { Type } from 'main.core';

import { type CreatedChat } from './types';

/**
 * A successful `im.v2.Chat.add` answer to the created chat. The dialog of a group chat is `chat<chatId>`
 * by the documented rule; an answer that names another dialog is not trusted.
 *
 * @returns `null` when the answer does not name a chat
 */
export function mapAddChatResponse(data: unknown): CreatedChat | null
{
	if (!Type.isPlainObject(data))
	{
		return null;
	}

	const chatId = toPositiveInteger(data.chatId);
	if (chatId === null)
	{
		return null;
	}

	const dialogId = `chat${chatId}`;
	if (Object.hasOwn(data, 'dialogId') && data.dialogId !== dialogId)
	{
		return null;
	}

	return { dialogId, chatId };
}

/**
 * The right of the current user to create a group chat, as `im.v2.Application.config` states it for
 * the type of that user: `legacyCurrentUser.id` → its entry in `users` → `permissions.byUserType[type]`.
 *
 * @returns `null` when any link of the path is missing or is not what the server sends
 */
export function mapConfigToCreatePermission(config: unknown): boolean | null
{
	const preloaded = field(config, 'preloadedEntities');
	const currentUserId = field(field(preloaded, 'legacyCurrentUser'), 'id');
	const users = field(preloaded, 'users');
	if (!isPositiveInteger(currentUserId) || !(Type.isArray(users) || Type.isPlainObject(users)))
	{
		return null;
	}

	const currentUser = Object.values(users).find((user: unknown) => field(user, 'id') === currentUserId);
	const userType = field(currentUser, 'type');
	if (!Type.isStringFilled(userType))
	{
		return null;
	}

	const byUserType = field(field(config, 'permissions'), 'byUserType');
	if (!Type.isPlainObject(byUserType) || !Object.hasOwn(byUserType, userType))
	{
		return null;
	}

	const createChat = field(byUserType[userType], 'createChat');

	return Type.isBoolean(createChat) ? createChat : null;
}

function field(value: unknown, name: string): unknown
{
	return Type.isPlainObject(value) && Object.hasOwn(value, name) ? value[name] : undefined;
}

function isPositiveInteger(value: unknown): value is number
{
	return Number.isSafeInteger(value) && (value as number) > 0;
}

function toPositiveInteger(value: unknown): number | null
{
	if (isPositiveInteger(value))
	{
		return value;
	}

	if (Type.isString(value) && /^[1-9]\d*$/.test(value) && isPositiveInteger(Number(value)))
	{
		return Number(value);
	}

	return null;
}

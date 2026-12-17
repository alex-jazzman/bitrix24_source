import { Core } from 'im.v2.application.core';
import { type ImModelChat } from 'im.v2.model';

export function getChatEntityLinkType(dialogId: string): ?string
{
	const chat: ?ImModelChat = Core.getStore().getters['chats/get'](dialogId);

	return chat?.entityLink?.type ?? null;
}

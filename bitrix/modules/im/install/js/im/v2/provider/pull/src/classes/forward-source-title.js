import { Type } from 'main.core';

import { type Store } from 'ui.vue3.vuex';
import { type ImModelMessage } from 'im.v2.model';

import { type RawMessage } from '../types/common';

export function withKnownForwardTitle(message: RawMessage, store: Store): RawMessage
{
	const { forward } = message;
	if (!Type.isPlainObject(forward))
	{
		return message;
	}
	const { id, chatTitle, parentChatId, parentMessageId } = forward;
	if (Type.isStringFilled(chatTitle))
	{
		return message;
	}

	for (const messageId of [message.id, message.templateId])
	{
		const storedMessage: ?ImModelMessage = store.getters['messages/getById'](messageId);
		const knownForward = storedMessage?.forward;
		if (
			Type.isStringFilled(knownForward?.chatTitle)
			&& Type.isStringFilled(id)
			&& knownForward.id === id
			&& knownForward.parentChatId === parentChatId
			&& knownForward.parentMessageId === parentMessageId
		)
		{
			// Only pull retains a personalized title; a REST response can still clear it.
			return { ...message, forward: { ...forward, chatTitle: knownForward.chatTitle } };
		}
	}

	return message;
}

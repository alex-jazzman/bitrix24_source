import { sendData } from 'ui.analytics';

import { Core } from 'im.v2.application.core';

import { AnalyticsEvent, AnalyticsTool, MessagePinType, MessagePinsTypes, type MessagePinTypeItem } from '../const';
import { getCategoryByChat } from '../helpers/get-category-by-chat-type';
import { getChatType } from '../helpers/get-chat-type';

import type { ImModelChat } from 'im.v2.model';
import type { JsonObject } from 'main.core';

export class MessagePins
{
	onUnpin({ dialogId, pinType = MessagePinType.common, eventParams = {} }: {
		dialogId: string,
		pinType?: MessagePinTypeItem,
		eventParams: JsonObject
	})
	{
		this.onSendData({
			dialogId,
			pinType,
			eventParams: {
				event: AnalyticsEvent.unpinMessage,
				...eventParams,
			},
		});
	}

	onSendData({ dialogId, pinType = MessagePinType.common, eventParams }: {
		dialogId: number,
		pinType?: MessagePinTypeItem,
		eventParams: JsonObject
	}): void
	{
		const chat: ImModelChat = Core.getStore().getters['chats/get'](dialogId, true);

		const params = {
			tool: AnalyticsTool.im,
			category: getCategoryByChat(chat),
			p1: `chatType_${getChatType(chat)}`,
			p2: `pinType_${pinType}`,
			...this.#getEventSpecificParams(eventParams.event, chat.chatId, pinType),
			...eventParams,
		};

		sendData(params);
	}

	#getEventSpecificParams(event: string, chatId: number, pinType: MessagePinTypeItem): Record<string, string>
	{
		// The count belongs to the kind the event is about: a personal mark is counted against the
		// personal collection, not the shared one.
		const pinnedCount: number = this.#getPinnedCount(chatId, pinType);

		if (event === AnalyticsEvent.pinMessage)
		{
			return {
				p3: `pinnedCount_${pinnedCount}`,
				type: pinnedCount > 1 ? MessagePinsTypes.multiple : MessagePinsTypes.single,
			};
		}

		if (event === AnalyticsEvent.unpinMessage)
		{
			return {
				type: pinnedCount > 0 ? MessagePinsTypes.selected : MessagePinsTypes.single,
			};
		}

		return {};
	}

	#getPinnedCount(chatId: number, pinType: MessagePinTypeItem): number
	{
		const getterName = pinType === MessagePinType.personal
			? 'messages/pin/getPersonalPinnedCount'
			: 'messages/pin/getPinnedCount'
		;

		return Core.getStore().getters[getterName](chatId);
	}
}

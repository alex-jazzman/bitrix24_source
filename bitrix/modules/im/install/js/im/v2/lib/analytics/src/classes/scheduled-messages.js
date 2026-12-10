import { type JsonObject, Type } from 'main.core';
import { sendData } from 'ui.analytics';

import { Core } from 'im.v2.application.core';

import { AnalyticsEvent, AnalyticsSection, AnalyticsStatus, AnalyticsSubSection, AnalyticsTool } from '../const';
import { getCategoryByChat } from '../helpers/get-category-by-chat-type';
import { getChatType } from '../helpers/get-chat-type';
import { getUserType } from '../helpers/get-user-type';

import type { ImModelChat } from 'im.v2.model';

export class ScheduledMessages
{
	onClickSendLater(dialogId: string)
	{
		const chat: ImModelChat = Core.getStore().getters['chats/get'](dialogId);

		sendData({
			tool: AnalyticsTool.im,
			category: getCategoryByChat(chat),
			event: AnalyticsEvent.clickSendLater,
			c_section: AnalyticsSection.chatTextarea,
			c_sub_section: AnalyticsSubSection.contextMenu,
			p1: `chatType_${getChatType(chat)}`,
			p2: getUserType(),
		});
	}

	onOpenSection(dialogId: string)
	{
		const chat: ImModelChat = Core.getStore().getters['chats/get'](dialogId);

		sendData({
			tool: AnalyticsTool.im,
			category: getCategoryByChat(chat),
			event: AnalyticsEvent.viewScheduled,
			c_section: AnalyticsSection.scheduledMessages,
			p1: `chatType_${getChatType(chat)}`,
			p2: getUserType(),
		});
	}

	onSendNowComplete(dialogId: string)
	{
		this.#sendMenuEvent(dialogId, AnalyticsEvent.sendScheduledNow, AnalyticsStatus.success);
	}

	onSendNowError(dialogId: string, errorCode: string)
	{
		const status = Type.isStringFilled(errorCode)
			? `${AnalyticsStatus.error}_${errorCode}`
			: AnalyticsStatus.error;

		this.#sendMenuEvent(dialogId, AnalyticsEvent.sendScheduledNow, status);
	}

	onClickChangeTime(dialogId: string)
	{
		this.#sendMenuEvent(dialogId, AnalyticsEvent.clickChangeTime);
	}

	onClickCopy(dialogId: string)
	{
		this.#sendMenuEvent(dialogId, AnalyticsEvent.clickCopy);
	}

	onClickDelete(dialogId: string)
	{
		this.#sendMenuEvent(dialogId, AnalyticsEvent.clickDelete);
	}

	#sendMenuEvent(dialogId: string, event: string, status: ?string = null)
	{
		const chat: ImModelChat = Core.getStore().getters['chats/get'](dialogId);

		const params: JsonObject = {
			tool: AnalyticsTool.im,
			category: getCategoryByChat(chat),
			event,
			c_section: AnalyticsSection.scheduledMessages,
			c_sub_section: AnalyticsSubSection.scheduledContextMenu,
			p1: `chatType_${getChatType(chat)}`,
			p2: getUserType(),
		};

		if (status !== null)
		{
			params.status = status;
		}

		sendData(params);
	}
}

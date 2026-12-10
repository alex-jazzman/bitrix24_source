import { sendData } from 'ui.analytics';

import { Core } from 'im.v2.application.core';
import { type ImModelChat } from 'im.v2.model';

import {
	AnalyticsCategory,
	AnalyticsEvent,
	AnalyticsSection,
	AnalyticsStatus,
	AnalyticsTool,
	DateNavigationEntryPoint,
} from '../const';
import { getCategoryByChat } from '../helpers/get-category-by-chat-type';
import { getChatType, type ExtendedChatType } from '../helpers/get-chat-type';
import { getDaysFromToday } from '../helpers/get-days-from-today';

export type GoToDateParams = {
	dialogId: string,
	// null when the day key could not be read: the event then goes out without its days label
	date: Date | null,
};

export class MessageSearch
{
	onOpenSearchPanel(dialogId: string): void
	{
		const chatType = this.#getChatType(dialogId);
		const params = {
			tool: AnalyticsTool.im,
			category: this.#getChatCategory(dialogId),
			event: AnalyticsEvent.openSearch,
			c_section: AnalyticsSection.chatSidebar,
			p1: `chatType_${chatType}`,
		};

		sendData(params);
	}

	onStartSearch(dialogId: string): void
	{
		const chatType = this.#getChatType(dialogId);
		const params = {
			tool: AnalyticsTool.im,
			category: this.#getChatCategory(dialogId),
			event: AnalyticsEvent.startSearch,
			c_section: AnalyticsSection.chatSidebar,
			p1: `chatType_${chatType}`,
		};

		sendData(params);
	}

	onGetSearchResult(dialogId: string, searchResult: string[]): void
	{
		const chatType = this.#getChatType(dialogId);
		const status = searchResult.length > 0 ? AnalyticsStatus.success : AnalyticsStatus.notFound;
		const params = {
			tool: AnalyticsTool.im,
			category: this.#getChatCategory(dialogId),
			event: AnalyticsEvent.searchResult,
			c_section: AnalyticsSection.chatSidebar,
			status,
			p1: `chatType_${chatType}`,
		};

		sendData(params);
	}

	onSearchResultClick(dialogId: string, messageDate: Date): void
	{
		const chatType = this.#getChatType(dialogId);
		const params = {
			tool: AnalyticsTool.im,
			category: this.#getChatCategory(dialogId),
			event: AnalyticsEvent.selectSearchResult,
			c_section: AnalyticsSection.chatSidebar,
			p1: `chatType_${chatType}`,
		};

		const daysFromToday = getDaysFromToday(messageDate);
		if (daysFromToday !== null)
		{
			params.p2 = `daysCnt_${daysFromToday}`;
		}

		sendData(params);
	}

	onGoToDateFromSearchPanel(params: GoToDateParams): void
	{
		this.#sendGoToDate(params, DateNavigationEntryPoint.search);
	}

	onGoToDateFromDateDivider(params: GoToDateParams): void
	{
		this.#sendGoToDate(params, DateNavigationEntryPoint.dateDivider);
	}

	// Counts attempts and not hits: the pick is reported before the server is asked for a message of
	// that day, so a jump that ends in an error is counted too.
	#sendGoToDate(params: GoToDateParams, section: $Values<typeof DateNavigationEntryPoint>): void
	{
		const { dialogId, date } = params;
		const chatType = this.#getChatType(dialogId);
		const eventParams = {
			tool: AnalyticsTool.im,
			category: this.#getChatCategory(dialogId),
			event: AnalyticsEvent.goToDate,
			c_section: section,
			type: chatType,
			p1: `chatType_${chatType}`,
		};

		const daysFromToday = getDaysFromToday(date);
		if (daysFromToday !== null)
		{
			eventParams.p2 = `daysCnt_${daysFromToday}`;
		}

		sendData(eventParams);
	}

	#getChatCategory(dialogId: string): $Values<typeof AnalyticsCategory>
	{
		const chat: ImModelChat = Core.getStore().getters['chats/get'](dialogId);

		return getCategoryByChat(chat);
	}

	#getChatType(dialogId: string): ExtendedChatType
	{
		const chat: ImModelChat = Core.getStore().getters['chats/get'](dialogId);

		return getChatType(chat);
	}
}

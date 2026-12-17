import { type AnalyticsOptions, sendData } from 'ui.analytics';

import { Core } from 'im.v2.application.core';

import { AnalyticsCategory, AnalyticsEvent, AnalyticsSection, AnalyticsTool } from '../const';

type SendDataHandler = (data: AnalyticsOptions) => void;

// Labels of the chat of Vibecode applications. Every entry point sends its own label once per click:
// no deduplication and no conditions here, the caller decides whether the label applies.
export class VibecodeApp
{
	#sendData: SendDataHandler;

	constructor(sendDataHandler: SendDataHandler = sendData)
	{
		this.#sendData = sendDataHandler;
	}

	onCreateFromChatList(): void
	{
		this.#send(AnalyticsEvent.clickCreate, AnalyticsSection.chatList);
	}

	onCreateFromEmptyState(): void
	{
		this.#send(AnalyticsEvent.clickCreate, AnalyticsSection.emptyState);
	}

	onOpenFromRecent(): void
	{
		this.#send(AnalyticsEvent.openApp, AnalyticsSection.chatList);
	}

	onOpenFromHeader(): void
	{
		this.#send(AnalyticsEvent.openApp, AnalyticsSection.chatTopBar);
	}

	onOpenFromMessage(): void
	{
		this.#send(AnalyticsEvent.openApp, AnalyticsSection.chat);
	}

	#send(event: string, section?: string): void
	{
		const params: AnalyticsOptions = {
			tool: AnalyticsTool.intranet,
			category: AnalyticsCategory.leftPannel,
			event,
			p1: String(Core.getUserId()),
		};

		if (section)
		{
			params.c_section = section;
		}

		this.#sendData(params);
	}
}

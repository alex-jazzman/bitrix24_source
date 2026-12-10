import { type AnalyticsOptions } from 'ui.analytics';

import { Core } from 'im.v2.application.core';
import { type ImModelChat } from 'im.v2.model';

import { AnalyticsTool, AnalyticsEvent } from '../const';
import { getCategoryByChat } from '../helpers/get-category-by-chat-type';
import { getChatIdParam } from '../helpers/get-chat-id-param';
import { getChatType } from '../helpers/get-chat-type';
import { getProjectP4 } from '../helpers/get-project-p4';
import { getUserType } from '../helpers/get-user-type';

export class Vote
{
	getSerializedParams(dialogId: string): string
	{
		const options = this.getAnalyticsOptions(dialogId);
		const queryParams = Object.entries(options).map(([optionName, optionValue]) => {
			return `st[${optionName}]=${encodeURIComponent(optionValue)}`;
		});

		return queryParams.join('&');
	}

	/**
	 * The options the three poll events share - getSerializedParams hands them to the slider, which
	 * carries them into publish_poll and finish_poll (ARD section 2.3).
	 *
	 * A poll created inside a discussion says so: p1 stays `chatType_comment` and the parent it hangs
	 * on is named by p5, the axis the whole `chatType_comment` group moved its parent id to.
	 */
	getAnalyticsOptions(dialogId: string): Partial<AnalyticsOptions>
	{
		const chat: ImModelChat = Core.getStore().getters['chats/get'](dialogId, true);
		const options = {
			tool: AnalyticsTool.im,
			event: AnalyticsEvent.clickCreatePoll,
			category: getCategoryByChat(chat),
			p1: `chatType_${getChatType(chat)}`,
			p2: getUserType(),
			p5: getChatIdParam(chat),
		};

		const projectId = getProjectP4(chat);
		if (projectId)
		{
			options.p4 = projectId;
		}

		return options;
	}
}

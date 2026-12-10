import { ChatType, GetParameter, RecentType } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { Router } from 'im.v2.lib.router';
import { Messenger } from 'im.public';

import { BindingsCondition } from '../const/bindings';

export class BindingsManager
{
	#conditionHandler = {
		[BindingsCondition.openCopilotChat]: (params) => this.#openCopilot(params),
		[BindingsCondition.openChannel]: (params) => this.#openChannel(params),
		[BindingsCondition.openLinesHistory]: (params) => this.#openLinesHistory(params),
		[BindingsCondition.openLines]: (params) => this.#openLines(params),
		[BindingsCondition.openCollab]: (params) => this.#openCollab(params),
		[BindingsCondition.openThread]: (params) => this.#openThread(params),
		[BindingsCondition.openTaskComments]: (params) => this.#openTaskComments(params),
		[BindingsCondition.openBotContext]: (params) => this.#openChatWithBotContext(params),
		[BindingsCondition.openChat]: (params) => this.#openChat(params),
		[BindingsCondition.openSharedLink]: (params) => this.#openSharedLink(params),

		[BindingsCondition.openOriginRoot]: () => this.#openNavigationItem({ id: ChatType.chat }),
		[BindingsCondition.openRoot]: () => this.#openNavigationItem({ id: ChatType.chat }),
		[BindingsCondition.openExtranetRoot]: () => this.#openNavigationItem({ id: ChatType.chat }),

		[BindingsCondition.openChannelLayout]: () => this.#openNavigationItem({ id: ChatType.channel }),
		[BindingsCondition.openCollabLayout]: () => this.#openNavigationItem({ id: ChatType.collab }),
		[BindingsCondition.openCopilotChatLayout]: () => this.#openNavigationItem({ id: ChatType.copilot }),
	};

	routeLink(url: string): void
	{
		const condition = this.#findMatchingCondition(url);

		if (!this.#conditionHandler[condition])
		{
			return;
		}

		const currentUrl = new URL(url, location.origin);
		const searchParams = currentUrl.searchParams;

		this.#conditionHandler[condition](searchParams);
	}

	#findMatchingCondition(url: string): ?$Values<typeof BindingsCondition>
	{
		for (const regex of Object.values(BindingsCondition))
		{
			const isMatch = regex.exec(url);
			if (isMatch)
			{
				return regex;
			}
		}

		return null;
	}

	#openNavigationItem({ id, asLink = true }: { id: string, asLink: boolean })
	{
		void Messenger.openNavigationItem({ id, asLink });
	}

	#openLinesHistory(params: URLSearchParams)
	{
		const dialogId = params.get(GetParameter.openHistory);
		void Messenger.openLinesHistory(dialogId);
	}

	#openLines(params: URLSearchParams)
	{
		const dialogId = params.get(GetParameter.openLines);
		const messageId = Number(params.get(GetParameter.openMessage)) || 0;

		void Messenger.openLines(dialogId, messageId);
	}

	#openCopilot(params: URLSearchParams)
	{
		const dialogId = params.get(GetParameter.openCopilotChat);
		void Messenger.openCopilot(dialogId);
	}

	#openChannel(params: URLSearchParams)
	{
		const dialogId = params.get(GetParameter.openChannel);
		void Messenger.openChannel(dialogId);
	}

	#openCollab(params: URLSearchParams)
	{
		const dialogId = params.get(GetParameter.openCollab);
		const recentType = params.get(GetParameter.recentType) ?? RecentType.collabDefault;
		void Messenger.openCollab(dialogId, { compactMode: false, recentType });
	}

	#openTaskComments(params: URLSearchParams)
	{
		const dialogId = params.get(GetParameter.openTaskComments);
		const messageId = Number(params.get(GetParameter.openMessage)) || 0;

		void Messenger.openTaskComments(dialogId, messageId);
	}

	// Both handlers below share the address reading with the router: a clicked link and a loaded page
	// carry the same LINK-01 form, and a thread must be resolved the same way from either of them.
	#openThread(params: URLSearchParams)
	{
		// a click on a link inside the portal: the link is the source the open is announced with
		Analytics.getInstance().thread.onOpenFromLink();

		void Router.openThreadLink(params);
	}

	#openChat(params: URLSearchParams)
	{
		const dialogId = params.get(GetParameter.openChat);
		const messageId = Number(params.get(GetParameter.openMessage)) || 0;

		void Router.openChatLink(dialogId, messageId);
	}

	#openChatWithBotContext(params: URLSearchParams)
	{
		const dialogId = params.get(GetParameter.openChat);
		const botContext = params.get(GetParameter.botContext);

		let decodedContext = {};
		try
		{
			decodedContext = JSON.parse(decodeURIComponent(botContext));
		}
		catch (error)
		{
			console.error('Im bindings: incorrect bot context', error);
		}

		void Messenger.openChatWithBotContext(dialogId, decodedContext);
	}

	#openSharedLink(params: URLSearchParams)
	{
		const code = params.get(GetParameter.openSharedLink);
		void Messenger.joinChatByCode(code);
	}
}

import { Core } from 'im.v2.application.core';
import { UserRole, RestMethod, ChatType } from 'im.v2.const';
import { ChannelManager, ThreadManager } from 'im.v2.lib.channel';
import { DemoChatBuilder } from 'im.v2.lib.demo';
import { Logger } from 'im.v2.lib.logger';
import { runAction } from 'im.v2.lib.rest';

import type { ImModelChat } from 'im.v2.model';
import type { PULL as Pull } from 'pull.client';

const MESSAGES_TAG_PREFIX = 'IM_PUBLIC_';
const COMMENTS_TAG_PREFIX = 'IM_PUBLIC_COMMENT_';
// The server drops a watch older than 32 minutes (CPullWatch::CheckExpireAgent), while the pull client
// renews the tags of its queue once in 29 minutes (TagWatcher.watchUpdateInterval) and stops renewing
// a tag as soon as the chat is left. Skipping the request is safe only inside the gap between the two:
// a watch this fresh is guaranteed to outlive the wait for the next renewal of the client.
const WATCH_REQUEST_INTERVAL = 3 * 60 * 1000;

export class PullWatchManager
{
	#dialog: ImModelChat;
	#pullClient: Pull;

	// static: every dialog creates its own manager, but the watch of a chat is one for the whole session
	static #nextWatchRequestAllowedAt: Map<string, number> = new Map();

	constructor(dialogId: string)
	{
		this.#dialog = Core.getStore().getters['chats/get'](dialogId, true);
		this.#pullClient = Core.getPullClient();
	}

	subscribe()
	{
		if (this.#isChannel())
		{
			this.#watchTags({ withMessages: true, withComments: true });

			return;
		}

		if (this.#isCommentsChat() || this.#isDemoChat())
		{
			return;
		}

		// A guest of an open chat has no relation, so messages of the chat reach them by tag only.
		// A thread-capable parent adds the comment tag: thread events travel by the tag of the parent
		// (EVENT-01), and the web client has no delta sync to fall back on.
		const withMessages = this.#isGuest();
		const withComments = ThreadManager.areThreadsAvailable(this.#dialog.dialogId);
		if (!withMessages && !withComments)
		{
			return;
		}

		this.#watchTags({ withMessages, withComments });
	}

	unsubscribe()
	{
		this.#pullClient.clearWatch(`${MESSAGES_TAG_PREFIX}${this.#dialog.chatId}`);
		this.#pullClient.clearWatch(`${COMMENTS_TAG_PREFIX}${this.#dialog.chatId}`);
	}

	#watchTags({ withMessages, withComments }: { withMessages: boolean, withComments: boolean })
	{
		this.#requestWatchStart();

		if (withMessages)
		{
			this.#pullClient.extendWatch(`${MESSAGES_TAG_PREFIX}${this.#dialog.chatId}`);
		}

		if (withComments)
		{
			this.#pullClient.extendWatch(`${COMMENTS_TAG_PREFIX}${this.#dialog.chatId}`);
		}
	}

	#requestWatchStart()
	{
		const { dialogId } = this.#dialog;
		if (Date.now() < (PullWatchManager.#nextWatchRequestAllowedAt.get(dialogId) ?? 0))
		{
			return;
		}

		PullWatchManager.#nextWatchRequestAllowedAt.set(dialogId, Date.now() + WATCH_REQUEST_INTERVAL);

		runAction(RestMethod.imV2ChatExtendPullWatch, {
			data: { dialogId },
		}).catch((error) => {
			// a silent refusal costs the whole session its realtime in threads and open chats, so a
			// failed attempt must not hold the interval
			PullWatchManager.#nextWatchRequestAllowedAt.delete(dialogId);
			Logger.error('PullWatchManager: could not extend the pull watch', dialogId, error);
		});
	}

	#isGuest(): boolean
	{
		return this.#dialog?.role === UserRole.guest;
	}

	#isDemoChat(): boolean
	{
		return DemoChatBuilder.isDemoDialogId(this.#dialog?.dialogId);
	}

	#isChannel(): boolean
	{
		return ChannelManager.isChannel(this.#dialog?.dialogId);
	}

	#isCommentsChat(): boolean
	{
		return this.#dialog?.type === ChatType.comment;
	}
}

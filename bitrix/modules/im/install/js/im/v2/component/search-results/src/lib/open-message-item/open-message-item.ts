import { Messenger } from 'im.public';

import { ChatType } from 'im.v2.const';
import { LayoutManager } from 'im.v2.lib.layout';
import { Logger } from 'im.v2.lib.logger';
import { Notifier } from 'im.v2.lib.notifier';
import { type ImModelLayout } from 'im.v2.model';
import { type MessageSearchItem } from 'im.v2.provider.service.message-search';

/**
 * Opens the chat of a picked row on the found message, under `openLayout` when given: the left column
 * and the results stay where the user searched.
 *
 * The layout branch bypasses `Opener` on purpose: its new-tab and slider routing only matters while the
 * messenger is covered or closed, and then no row of the results can be picked. `lines` never gets the
 * layout: an open line needs the screen of its own section. `tasksTask` takes its own opener without a
 * layout, as `Opener.openChat` does not recognise its `chat{ID}` id. `collab`, `channel`, `openChannel`
 * and `copilot` stay on the chat branch: their openers take no message id and would lose the positioning.
 */
export const openMessageItem = async (
	item: MessageSearchItem,
	openLayout: ImModelLayout | null = null,
): Promise<void> => {
	const { chat, parent, dialogId, messageId } = item;

	try
	{
		if (chat.type === ChatType.comment && parent)
		{
			await Messenger.openChannelComments(parent.dialogId, parent.postId, messageId, openLayout);

			return;
		}

		if (chat.type === ChatType.lines)
		{
			await Messenger.openLines(dialogId, messageId);

			return;
		}

		if (openLayout)
		{
			// Spread whole: personal folders share one layout name and differ by `params` alone.
			// `setLayout` itself checks the history tariff and positions on the message.
			await LayoutManager.getInstance().setLayout({
				...openLayout,
				entityId: dialogId,
				contextId: messageId,
			});

			return;
		}

		if (chat.type === ChatType.taskComments)
		{
			await Messenger.openTaskComments(dialogId, messageId);

			return;
		}

		await Messenger.openChat(dialogId, messageId);
	}
	catch (error)
	{
		// Every branch crosses the network -- the access check of a reply among them -- and a refusal of
		// any leaves the user on the results with no transition at all. Without this the pick answers
		// with nothing but an unhandled rejection in the console.
		Logger.error('SearchResults: opening the chat of a found message failed', error);
		Notifier.onDefaultError();
	}
};

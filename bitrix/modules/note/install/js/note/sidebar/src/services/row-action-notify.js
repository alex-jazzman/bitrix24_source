import { Text } from 'main.core';
import { notify, notifyWithAction } from 'note.ui.notify';

import { type LastAction } from '../application/undo/last-action';
import { rowResultPhrase } from '../utils/row-result';

type NotifyHandle = { close: () => void };

export type RowActionNotify = {
	show: (action: LastAction) => void,
	destroy: () => void,
};

/**
 * The message after an action of a row, with "Undo" while the action can be undone. Only the newest
 * message is live: a new one closes the previous, so an "Undo" left on screen never acts on a stale record.
 * The message going away by any way drops its record.
 */
export function createRowActionNotify({
	undo,
	clear,
	isUndoable,
	showWithAction = notifyWithAction,
	showPlain = notify,
}: {
	undo: (token: number) => mixed,
	clear: (token: number) => void,
	isUndoable: (action: LastAction) => boolean,
	showWithAction?: (params: Object) => NotifyHandle,
	showPlain?: (params: Object) => void,
}): RowActionNotify
{
	let current: NotifyHandle | null = null;

	const closeCurrent = (): void => {
		const previous = current;
		current = null;
		previous?.close();
	};

	return {
		show(action: LastAction): void
		{
			closeCurrent();
			const content = rowDoneContent(action);
			if (content === '')
			{
				return;
			}

			if (!isUndoable(action))
			{
				showPlain({ content, position: 'top-right' });

				return;
			}

			const token = action.token;
			const handle = showWithAction({
				content,
				action: 'undo',
				onAction: () => {
					void undo(token);
				},
				onClose: () => {
					if (current === handle)
					{
						current = null;
					}

					clear(token);
				},
			});
			current = handle;
		},

		destroy(): void
		{
			closeCurrent();
		},
	};
}

// A switch tells which way it went with `after.enabled`; a rename names the new title.
function rowDoneContent(action: LastAction): string
{
	const title = action.type === 'rename' ? action.after?.title : action.title;
	const switchCode = (prefix: string): string => `${prefix}_${action.after?.enabled === true ? 'ON' : 'OFF'}`;
	const code = {
		rename: 'NOTE_SIDEBAR_ROW_DONE_RENAME',
		move: 'NOTE_SIDEBAR_ROW_DONE_MOVE',
		archive: 'NOTE_SIDEBAR_ROW_DONE_ARCHIVE',
		delete: 'NOTE_SIDEBAR_ROW_DONE_DELETE',
		favorite: switchCode('NOTE_SIDEBAR_ROW_DONE_FAVORITE'),
		notify: switchCode('NOTE_SIDEBAR_ROW_DONE_NOTIFY'),
	}[action.type];

	// The balloon takes markup: the title of the article is text.
	return code ? rowResultPhrase(code, Text.encode(String(title ?? ''))) : '';
}

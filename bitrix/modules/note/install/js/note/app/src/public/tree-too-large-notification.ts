import { Loc } from 'main.core';
import { notify } from 'note.ui.notify';

// The knowledge base is too large for the contents panel, and that is all the visitor is told: the
// article he came for is on the screen, and the tab of all articles pages through the same base.
export function showTreeTooLargeNotification()
{
	const content = Loc.getMessage('NOTE_APP_PUBLIC_TREE_TOO_LARGE') || '';
	if (content !== '')
	{
		notify({ content, position: 'top-right' });
	}
}

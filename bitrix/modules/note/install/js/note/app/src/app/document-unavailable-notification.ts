import { Loc } from 'main.core';
import { notify } from 'note.ui.notify';

export function showDocumentUnavailableNotification()
{
	const content = Loc.getMessage('NOTE_SIDEBAR_ERROR_DOCUMENT_NOT_FOUND') || '';
	if (content !== '')
	{
		notify({ content, position: 'top-right' });
	}
}

import { Text } from 'main.core';
import 'ui.notification';
import { notifyError } from 'note.ui.notify';

// Duplicated from note.editor's utils/show-error-toast.js on purpose: the helper depends on no
// editor internals, and duplicating it keeps this extension free of a cross-bundle import back
// into note.editor.
export function showErrorToast(message: string): void
{
	const content = String(message || '').trim();
	if (!content)
	{
		return;
	}

	// The text of a refusal comes from the server, and `ui.notification` renders the content of a
	// balloon as HTML (`Tag.render` in `balloon.ts`): anything angular in a message - a document title,
	// a file name, the text of an error - would be parsed as markup. Escaped before it goes in.
	notifyError({
		content: Text.encode(content),
		position: 'top-right',
		autoHideDelay: 4000,
	});
}

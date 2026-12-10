import { Dom, Loc, Tag } from 'main.core';
import { Dialog } from 'ui.system.dialog';
import { NoteThemeContext } from 'note.ui.theme-context';

// The end of the public circuit: the link no longer gives access, and there is nothing left
// to read behind the window. All three ways out of a `Dialog` are closed explicitly - each of them
// permits closing by default (ui/install/js/ui/system/dialog/src/dialog.js:70,79,80), so a missed
// option would silently leave the visitor in front of a dead interface.
//
// The wording is deliberately the same for every case: a disabled link, an expired one, a re-issued
// one, an unknown token and a switched-off feature flag are indistinguishable from the outside,
// so a visitor cannot tell "there never was such a link" from "the link was closed".
const DIALOG_WIDTH = 420;

// The window stands over an empty shell and not over the article the visitor was reading: a revoke
// arrives while the page is full, and a translucent overlay leaves the text readable underneath.
// The mark is set on the root of the page, so a visitor who has read nothing
// yet sees exactly the same thing as one who was interrupted mid-article.
const CONTENT_HIDDEN_CLASS = 'note-public-access-denied-mode';

let activeDialog: Object | null = null;

export function showAccessDeniedDialog(): void
{
	if (activeDialog)
	{
		return;
	}

	const content = Tag.render`
		<div class="note-public-access-denied" data-testid="note-public-access-denied">
			${Loc.getMessage('NOTE_APP_PUBLIC_ACCESS_DENIED_TEXT') || ''}
		</div>
	`;

	const dialog = new Dialog({
		title: Loc.getMessage('NOTE_APP_PUBLIC_ACCESS_DENIED_TITLE') || '',
		content,
		hasOverlay: true,
		overlay: true,
		width: DIALOG_WIDTH,
		hasCloseButton: false,
		closeByClickOutside: false,
		closeByEsc: false,
	});

	NoteThemeContext.themeDialog(dialog, content);

	activeDialog = dialog;
	document.body?.classList.add(CONTENT_HIDDEN_CLASS);
	dialog.show();

	// `ui.system.dialog` draws the title but leaves the window itself unnamed.
	const container = content.closest('.popup-window');
	if (container)
	{
		Dom.attr(container, 'aria-label', Loc.getMessage('NOTE_APP_PUBLIC_ACCESS_DENIED_TITLE') || '');
	}
}

// Only the mount lifecycle uses this: the window itself is never taken off the screen by a visitor.
export function destroyAccessDeniedDialog(): void
{
	if (!activeDialog)
	{
		return;
	}

	activeDialog.hide();
	activeDialog = null;
	document.body?.classList.remove(CONTENT_HIDDEN_CLASS);
}

export function isAccessDeniedDialogShown(): boolean
{
	return activeDialog !== null;
}

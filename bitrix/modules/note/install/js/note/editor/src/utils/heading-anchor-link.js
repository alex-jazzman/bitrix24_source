import { Loc } from 'main.core';
import { notify } from 'note.ui.notify';
import { copyTextToClipboard } from './clipboard';

// One way to copy a link to a heading, for its own link button and for the menu of the block handle.
// The balloon is announced by `notify` as well.
export function copyHeadingAnchorLink(documentId: number, slug: string): void
{
	if (slug === '' || documentId <= 0)
	{
		return;
	}

	const url = `${window.location.origin}/note/document/${documentId}/#${slug}`;
	void copyTextToClipboard(url).then((copied) => {
		if (copied)
		{
			notify({
				content: Loc.getMessage('NOTE_EDITOR_HEADING_ANCHOR_COPIED'),
				position: 'top-right',
			});
		}
	});
}

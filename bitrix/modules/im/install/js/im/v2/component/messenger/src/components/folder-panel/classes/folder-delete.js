import { FolderDeletePopup } from 'im.v2.lib.folder';
import { Notifier } from 'im.v2.lib.notifier';
import { FolderService } from 'im.v2.provider.service.folder';

// The confirmation and the deletion behind it, shared by the menu of a folder card of the rail and the
// menu of a row of the folder list screen. It lives beside those menus and not in im.v2.lib.folder,
// where the dialog does: the folder service already depends on that library, so a caller of the service
// placed there would close a dependency ring.
export class FolderDeleteAction
{
	static run(folderId: number): void
	{
		const popup = new FolderDeletePopup();

		popup.subscribe(FolderDeletePopup.events.onConfirm, async () => {
			try
			{
				await (new FolderService()).delete(folderId);
			}
			catch
			{
				// Nothing to put back: the service takes the folder out of the model only after the
				// server has answered, so a refused deletion leaves the folder where it stood.
				Notifier.onDefaultError();
			}
		});

		popup.show();
	}
}

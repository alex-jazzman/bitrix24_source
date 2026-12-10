import { Event } from 'main.core';
import { DockedUploader } from 'disk.docked-uploader';

type PortalUploader = Pick<typeof DockedUploader, 'mountOnPortal'>;

/**
 * Brings the widget up on a portal page once the document is ready, so that on the Disk page
 * the folder.list mount and this call meet in the facade in whichever order they come.
 * A framed document gets nothing: the server policy skips the frames it recognises, and this
 * covers the ones it does not.
 */
export function mountOnPortal(view: Window = window, uploader: PortalUploader = DockedUploader): void
{
	if (view.top !== view)
	{
		return;
	}

	Event.ready(() => {
		uploader.mountOnPortal();
	});
}

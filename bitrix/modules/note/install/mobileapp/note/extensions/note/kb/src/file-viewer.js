/**
 * @module note/kb/src/file-viewer
 */
jn.define('note/kb/src/file-viewer', (require, exports, module) => {
	const { Loc } = require('loc');
	const { Icon } = require('assets/icons');
	const { MediaGallery } = require('media-gallery');
	const { Filesystem, utils } = require('native/filesystem');
	const { showErrorToast } = require('toast');
	const {
		getNativeViewerMediaTypeByFileName,
		openNativeViewer,
		NativeViewerMediaTypes,
	} = require('utils/file');
	const { withCurrentDomain } = require('utils/url');

	// The gallery of the app keeps the callbacks of its menu in one map for every screen that opens it,
	// so the ids of ours carry the name of the module.
	const MenuItemId = Object.freeze({
		SAVE: 'note-kb-file-save',
		SHARE: 'note-kb-file-share',
	});

	const MENU_SECTION = 'note-kb-file';

	const GALLERY_ITEM_ID = 'note-kb-file';

	function isMedia(fileType)
	{
		return fileType === NativeViewerMediaTypes.IMAGE || fileType === NativeViewerMediaTypes.VIDEO;
	}

	/**
	 * Brings the file down into the cache of the app.
	 *
	 * Both actions work on the file and never on its address: an attachment is served by an action of
	 * the portal behind the session of the app, so what the system gets handed has to be the bytes —
	 * the address alone leaves the other side with a link it cannot read. The name goes down with them
	 * because the address carries none, and a file the system cannot name it cannot open either.
	 *
	 * @return {Promise<string>} empty string when the file did not arrive
	 */
	async function fetchToCache(url, name)
	{
		dialogs.showLoadingIndicator();

		let path = '';
		try
		{
			path = await Filesystem.downloadFile(withCurrentDomain(url), name || undefined);
		}
		catch (error)
		{
			console.error('[note] kb: the file of the viewer did not download', error);
		}

		dialogs.hideLoadingIndicator();

		return path;
	}

	async function saveToDevice({ url, name, getWidget })
	{
		const path = await fetchToCache(url, name);
		if (path === '')
		{
			showErrorToast({}, getWidget());

			return;
		}

		// A device with nowhere of its own to put the file answers with the share sheet instead, which
		// is where the reader picks a place for it.
		utils.saveFile(path).catch(() => dialogs.showSharingDialog({ uri: path }, getWidget()));
	}

	async function shareFile({ url, name, getWidget })
	{
		const path = await fetchToCache(url, name);
		if (path === '')
		{
			showErrorToast({}, getWidget());

			return;
		}

		dialogs.showSharingDialog({ uri: path }, getWidget());
	}

	function buildMenu(action)
	{
		return {
			items: [
				{
					id: MenuItemId.SAVE,
					testId: MenuItemId.SAVE,
					title: Loc.getMessage('NOTE_KB_FILE_VIEWER_SAVE'),
					sectionCode: MENU_SECTION,
					iconName: Icon.DOWNLOAD.getIconName(),
					onItemSelected: () => {
						void saveToDevice(action);
					},
				},
				{
					id: MenuItemId.SHARE,
					testId: MenuItemId.SHARE,
					title: Loc.getMessage('NOTE_KB_FILE_VIEWER_SHARE'),
					sectionCode: MENU_SECTION,
					iconName: Icon.SHARE.getIconName(),
					onItemSelected: () => {
						void shareFile(action);
					},
				},
			],
			sections: [{ id: MENU_SECTION }],
		};
	}

	/**
	 * A picture and a video open in the gallery of the app and not in the plain player: the player
	 * takes an address and offers nothing but the system share of that address, while the gallery
	 * carries a menu of its own, and only there can the reader be given the file itself.
	 *
	 * An app too old for the gallery falls back, inside `MediaGallery`, to the plain viewer and loses
	 * the menu with it — which is where the screen stood before.
	 */
	async function openInGallery({ url, name, fileType })
	{
		let gallery = null;
		const action = { url, name, getWidget: () => gallery };

		try
		{
			gallery = await MediaGallery.open([
				{
					id: GALLERY_ITEM_ID,
					type: fileType,
					url: withCurrentDomain(url),
					default: true,
					header: { title: name },
					menu: buildMenu(action),
				},
			]);
		}
		catch (error)
		{
			console.error('[note] kb: the gallery of the app did not open the file', error);
		}
	}

	/**
	 * Opens an attachment of the document in the viewer of the app.
	 *
	 * @param {string} url address on the portal, already checked by the caller
	 * @param {string} name file name, already reduced to a name by the caller
	 */
	function openAttachment({ url, name })
	{
		const fileType = getNativeViewerMediaTypeByFileName(name);
		if (isMedia(fileType))
		{
			void openInGallery({ url, name, fileType });

			return;
		}

		openNativeViewer({ url, name, fileType });
	}

	module.exports = { openAttachment };
});

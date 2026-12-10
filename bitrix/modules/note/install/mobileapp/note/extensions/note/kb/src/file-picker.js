/**
 * @module note/kb/src/file-picker
 */
jn.define('note/kb/src/file-picker', (require, exports, module) => {
	const { Loc } = require('loc');
	const { NoteKbFileSource } = require('note/kb/src/const');

	// How many files one visit to the picker may bring back. Nothing else counts them for us: the
	// ceiling of the document and the ceiling of the size live on the server and answer later.
	const MAX_FILES_PER_PICK = 100;

	const PREVIEW_MAX_SIDE = 120;

	// Every kind of file, the same value the neighbours pass for an attachment of any type.
	const MEDIA_TYPE_ANY = 2;

	// The list of Disk is a screen of the app, not ours: the picker opens it by address and brings the
	// chosen object back among its own elements.
	function buildDiskUrl()
	{
		return `/mobile/?mobile_action=disk_folder_list&type=user&path=%2F&entityId=${env.userId}`;
	}

	// The list of Disk as the chat opens it: a modal screen with its title and a search field.
	function buildDiskTableSettings()
	{
		return {
			searchField: true,
			showtitle: true,
			modal: true,
			name: Loc.getMessage('NOTE_KB_FILE_PICKER_DISK_TITLE'),
		};
	}

	/**
	 * The rows of the picker for the sources the page asked for; without any, all of them.
	 *
	 * @param {boolean} multiple
	 * @param {Array<string>|null} sources the known values of `NoteKbFileSource`
	 * @return {Array<object>}
	 */
	function buildAttachItems(multiple, sources = null)
	{
		const items = [
			{
				source: NoteKbFileSource.GALLERY,
				item: { id: 'mediateka', name: Loc.getMessage('NOTE_KB_FILE_PICKER_GALLERY') },
			},
			{
				source: NoteKbFileSource.CAMERA,
				item: { id: 'camera', name: Loc.getMessage('NOTE_KB_FILE_PICKER_CAMERA') },
			},
			{
				source: NoteKbFileSource.DISK,
				item: {
					id: 'disk',
					name: Loc.getMessage('NOTE_KB_FILE_PICKER_DISK'),
					dataSource: {
						multiple,
						url: buildDiskUrl(),
						TABLE_SETTINGS: buildDiskTableSettings(),
					},
				},
			},
		];
		const asked = Array.isArray(sources) && sources.length > 0 ? sources : null;

		return items.filter(({ source }) => asked === null || asked.includes(source)).map(({ item }) => item);
	}

	/**
	 * Shows the picker of the app: the one native call of the file path of the shell.
	 *
	 * The picker answers with two callbacks whose order is not defined and which may stand up to four
	 * seconds apart. Closing means the list left the screen, not that the reader is done, so nothing is
	 * sent from there and nothing waits for it: a cancel is a choice that never arrives.
	 *
	 * @param {object} options
	 * @param {boolean} [options.multiple] whether more than one file may come back
	 * @param {Array<string>|null} [options.sources] the sources to offer; without them, all of them
	 * @param {function(Array): void} options.onPick receives the elements of the picker as they are
	 */
	function showFilePicker({ multiple = true, sources = null, onPick })
	{
		dialogs.showImagePicker(
			{
				settings: {
					resize: {
						// No downscaling of our own: what the reader chose is what goes to the server.
						targetWidth: -1,
						targetHeight: -1,
						sourceType: 1,
						encodingType: 0,
						mediaType: MEDIA_TYPE_ANY,
						allowsEdit: true,
						saveToPhotoAlbum: true,
						cameraDirection: 0,
					},
					editingMediaFiles: false,
					maxAttachedFilesCount: multiple ? MAX_FILES_PER_PICK : 1,
					previewMaxWidth: PREVIEW_MAX_SIDE,
					previewMaxHeight: PREVIEW_MAX_SIDE,
					attachButton: { items: buildAttachItems(multiple, sources) },
				},
			},
			(items) => onPick(Array.isArray(items) ? items : []),
		);
	}

	module.exports = {
		showFilePicker,
		buildAttachItems,
		buildDiskUrl,
		buildDiskTableSettings,
		MAX_FILES_PER_PICK,
	};
});

/**
 * @module note/kb/src/import-source
 */
jn.define('note/kb/src/import-source', (require, exports, module) => {
	const { feature } = require('native/feature');
	const { NoteKbFileSource } = require('note/kb/src/const');
	const { showFilePicker, buildDiskUrl, buildDiskTableSettings } = require('note/kb/src/file-picker');

	// The surface of attachments of the chat: the files of the phone and the list of Disk, each opened
	// straight away, with no gallery and no camera in front of them.
	const ATTACH_SURFACE_FEATURE = 'chat_attach_surface_v1';

	function getDialogs()
	{
		return typeof dialogs === 'undefined' ? null : dialogs;
	}

	function hasSourceMethods()
	{
		const nativeDialogs = getDialogs();

		return typeof nativeDialogs?.openSystemSource === 'function'
			&& typeof nativeDialogs?.openAttachmentPicker === 'function';
	}

	/**
	 * Whether the page may ask the reader where the file comes from. The methods alone are not enough:
	 * the app ships them before it switches the surface on.
	 *
	 * @return {boolean}
	 */
	function hasImportSources()
	{
		if (!hasSourceMethods())
		{
			return false;
		}

		try
		{
			return feature?.isFeatureEnabled?.(ATTACH_SURFACE_FEATURE) === true;
		}
		catch
		{
			return false;
		}
	}

	/**
	 * Listens to the one answer of a native source and lets go of it after that answer.
	 *
	 * @param {object} emitter the source or the picker the app opened
	 * @param {string} emptyEvent the answer of a list closed without a choice
	 * @param {function(Array): void} onPick
	 */
	function listenOnce(emitter, emptyEvent, onPick)
	{
		const release = () => {
			emitter.off('selected', handleSelected);
			emitter.off(emptyEvent, release);
		};

		const handleSelected = (items) => {
			release();
			onPick(Array.isArray(items) ? items : []);
		};

		emitter.on('selected', handleSelected);
		emitter.on(emptyEvent, release);
	}

	/**
	 * Opens the place the file of the import is taken from: the files of the phone or Disk directly,
	 * or, without a place or without the surface, the picker of the app limited to Disk — which still
	 * shows the files of the phone among its own rows.
	 *
	 * A list closed without a choice answers nothing: the page does not wait on it.
	 *
	 * @param {object} options
	 * @param {'files'|'disk'|null} options.source
	 * @param {function(Array): void} options.onPick receives the elements of the picker as they are
	 */
	function openImportSource({ source, onPick })
	{
		const nativeDialogs = getDialogs();
		if (source === NoteKbFileSource.FILES && hasSourceMethods())
		{
			listenOnce(nativeDialogs.openSystemSource({ source: 'files', mediaType: 'any' }), 'cancelled', onPick);

			return;
		}

		if (source === NoteKbFileSource.DISK && hasSourceMethods())
		{
			const picker = nativeDialogs.openAttachmentPicker({
				source: 'disk',
				dataSource: { url: buildDiskUrl(), TABLE_SETTINGS: buildDiskTableSettings() },
				mediaType: 'any',
				maxCount: 1,
			});
			listenOnce(picker, 'closedEmpty', onPick);

			return;
		}

		showFilePicker({ multiple: false, sources: [NoteKbFileSource.DISK], onPick });
	}

	module.exports = { openImportSource, hasImportSources };
});

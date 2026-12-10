/**
 * @module note/kb/src/import-file
 */
jn.define('note/kb/src/import-file', (require, exports, module) => {
	const { getFile } = require('files/entry');

	// A part a little under a megabyte of base64: a 20 MB file crosses the bridge in 27 events, checked
	// on the emulator to arrive whole and without a restart of the web view.
	const IMPORT_CHUNK_BYTES = 786_432;

	// Base64 crosses the bridge as it is; the reader of the app gives it inside a data address.
	const IMPORT_READ_MODE = 'readAsDataURL';

	const BASE64_MARK = 'base64,';

	const IMPORT_FILE_WRONG_TYPE = 'wrong-type';
	const IMPORT_FILE_TOO_LARGE = 'too-large';
	const IMPORT_FILE_UNREADABLE = 'unreadable';

	/**
	 * The format the name belongs to, by the same rule as the page: the end of the name in lower case,
	 * and a name that is only the extension is no file of that format.
	 *
	 * @param {string} name
	 * @param {Array<NoteKbImportFormat>} formats
	 * @return {?NoteKbImportFormat}
	 */
	function findImportFormat(name, formats)
	{
		const lowered = String(name ?? '').toLowerCase();

		return formats.find((format) => format.extensions.some((extension) => {
			return lowered.length > extension.length && lowered.endsWith(extension);
		})) ?? null;
	}

	/**
	 * Refuses a file before anything of it is read. An unknown size passes: it is asked again once the
	 * file is at hand.
	 *
	 * @param {{name: string, size: number}} file
	 * @param {Array<NoteKbImportFormat>} formats
	 * @return {{format: NoteKbImportFormat}|{error: string, maxBytes?: number, label?: string}}
	 */
	function checkImportFile({ name, size }, formats)
	{
		const format = findImportFormat(name, formats);
		if (format === null)
		{
			return { error: IMPORT_FILE_WRONG_TYPE };
		}

		if (size > format.maxBytes)
		{
			return { error: IMPORT_FILE_TOO_LARGE, maxBytes: format.maxBytes, label: format.label };
		}

		return { format };
	}

	/**
	 * The size of an object of Disk as the list of Disk tells it. The picker leaves its own `size` empty
	 * for such an object, and without this the file would be downloaded whole before being refused.
	 *
	 * @param {*} item the element of the picker as the app hands it over
	 * @return {number} 0 when the list did not tell it
	 */
	function readDiskItemSize(item)
	{
		const size = Number(item?.dataAttributes?.SIZE);

		return Number.isFinite(size) && size > 0 ? size : 0;
	}

	async function openEntry(path)
	{
		try
		{
			return await getFile(path);
		}
		catch (error)
		{
			console.error(error);

			throw new Error(IMPORT_FILE_UNREADABLE);
		}
	}

	/**
	 * @param {string} path the place of the file on the device
	 * @return {Promise<number>} rejects with IMPORT_FILE_UNREADABLE and nothing else
	 */
	async function readImportFileSize(path)
	{
		const entry = await openEntry(path);
		try
		{
			return entry.getSize();
		}
		catch (error)
		{
			console.error(error);

			throw new Error(IMPORT_FILE_UNREADABLE);
		}
	}

	function toBase64(content)
	{
		const text = typeof content === 'string' ? content : '';
		const mark = text.indexOf(BASE64_MARK);
		if (mark === -1)
		{
			throw new Error(IMPORT_FILE_UNREADABLE);
		}

		return text.slice(mark + BASE64_MARK.length);
	}

	/**
	 * Reads a file of the device part by part and hands each part over as base64. The next part is read
	 * only once the previous one is handed over: no more than one part is ever held by the shell.
	 *
	 * @param {string} path the place of the file on the device
	 * @param {object} options
	 * @param {function({index: number, data: string}): (void|Promise<void>)} options.onChunk
	 * @return {Promise<{size: number, chunks: number}>} rejects with IMPORT_FILE_UNREADABLE and nothing else
	 */
	async function readImportChunks(path, { onChunk })
	{
		const entry = await openEntry(path);
		let size = 0;
		let index = 0;
		try
		{
			size = entry.getSize();
			entry.chunk = IMPORT_CHUNK_BYTES;
			entry.readMode = IMPORT_READ_MODE;
			while (!entry.isEOF())
			{
				// One part at a time on purpose: the next one is read once the previous one is handed over.
				// eslint-disable-next-line no-await-in-loop
				const { content } = await entry.readNext();
				// eslint-disable-next-line no-await-in-loop
				await onChunk({ index, data: toBase64(content) });
				index++;
			}
		}
		catch (error)
		{
			console.error(error);

			throw new Error(IMPORT_FILE_UNREADABLE);
		}

		return { size, chunks: index };
	}

	module.exports = {
		checkImportFile,
		readImportChunks,
		readImportFileSize,
		readDiskItemSize,
		IMPORT_CHUNK_BYTES,
		IMPORT_FILE_WRONG_TYPE,
		IMPORT_FILE_TOO_LARGE,
		IMPORT_FILE_UNREADABLE,
	};
});

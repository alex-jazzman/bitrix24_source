/**
 * @module note/kb/src/text-file
 */
jn.define('note/kb/src/text-file', (require, exports, module) => {
	const { getFile } = require('files/entry');
	const { Filesystem } = require('native/filesystem');
	const { withCurrentDomain } = require('utils/url');

	// The ceiling of the import on the page, kept here as well: a file over it is refused before it is
	// read, and not after its whole body has crossed the bridge as a string.
	const MAX_TEXT_FILE_SIZE = 1_048_576;

	// The one refusal the page is told about. Which of the ways of reading a file failed is of no use
	// to the reader and belongs in the log.
	const TEXT_FILE_UNREADABLE = 'unreadable';

	// The other refusal: what was chosen is not a file the import takes. Told apart from the one above
	// because the reader can act on it — choose another file — and cannot act on an unreadable one.
	const TEXT_FILE_WRONG_TYPE = 'wrong-type';

	const MARKDOWN_EXTENSION = '.md';

	/**
	 * Tells a name of a markdown file from any other.
	 *
	 * The page checks the extension again on its side and stays the source of truth: the check here
	 * only keeps a file that cannot be imported anyway from being read whole and carried across the
	 * bridge as a string — a photo from the gallery is a megabyte of bytes read as text.
	 *
	 * @param {string} name
	 * @return {boolean}
	 */
	function isMarkdownFileName(name)
	{
		return typeof name === 'string' && name.toLowerCase().endsWith(MARKDOWN_EXTENSION);
	}

	/**
	 * Turns a string of bytes into the text it holds, reading it as UTF-8.
	 *
	 * Written out by hand rather than handed to `TextDecoder`: the runtime of the app is not a browser
	 * and carries no such class, and a reader of markdown is not a place to find that out.
	 *
	 * The file is read whole and in one chunk, so no character is ever split between two reads and the
	 * decoding needs no state of its own. A sequence that is not valid UTF-8 turns into the character
	 * of replacement: a file of another encoding is still shown, not refused - refusing it is the
	 * business of the page, which decides by what it got.
	 *
	 * @param {string} binary bytes as the reader of the app hands them over, one byte per character
	 * @return {string}
	 */
	function decodeUtf8(binary)
	{
		const REPLACEMENT = '\uFFFD';
		const parts = [];
		let text = '';
		let index = 0;

		while (index < binary.length)
		{
			const byte = binary.charCodeAt(index) & 0xFF;

			// Markdown is ASCII almost all the way through, so plain runs are taken whole rather than
			// byte by byte: on a file of a megabyte that is the difference between one slice and a
			// million concatenations, all of them in the single thread of the shell.
			if (byte < 0x80)
			{
				const start = index;
				do
				{
					index++;
				}
				while (index < binary.length && (binary.charCodeAt(index) & 0xFF) < 0x80);

				parts.push(text);
				parts.push(binary.slice(start, index));
				text = '';

				continue;
			}

			index++;

			// The first byte says how many follow it; anything else in its place is a stray byte.
			let length = 0;
			let code = 0;
			if (byte >= 0xC2 && byte <= 0xDF)
			{
				length = 1;
				code = byte & 0x1F;
			}
			else if (byte >= 0xE0 && byte <= 0xEF)
			{
				length = 2;
				code = byte & 0x0F;
			}
			else if (byte >= 0xF0 && byte <= 0xF4)
			{
				length = 3;
				code = byte & 0x07;
			}
			else
			{
				text += REPLACEMENT;

				continue;
			}

			let complete = true;
			for (let step = 0; step < length; step++)
			{
				const next = binary.charCodeAt(index) & 0xFF;
				if (Number.isNaN(binary.charCodeAt(index)) || (next & 0xC0) !== 0x80)
				{
					complete = false;

					break;
				}

				code = (code << 6) | (next & 0x3F);
				index++;
			}

			if (!complete)
			{
				text += REPLACEMENT;

				continue;
			}

			// Beyond the basic plane a character is a pair of halves: the runtime holds strings in
			// UTF-16, and `fromCharCode` of a code above 0xFFFF would lose it.
			if (code > 0xFFFF)
			{
				const rest = code - 0x10000;
				text += String.fromCharCode(0xD800 + (rest >> 10), 0xDC00 + (rest & 0x3FF));

				continue;
			}

			text += String.fromCharCode(code);
		}

		parts.push(text);

		return parts.join('');
	}

	/**
	 * Reads a file of the device whole, as text.
	 *
	 * The file stays on the device: the page is given its body and never its path, the same way a
	 * browser gives a page the contents of a chosen file and not a place on the disk.
	 *
	 * @param {string} path the place of the file on the device, as the picker reported it
	 * @return {Promise<string>} rejects with TEXT_FILE_UNREADABLE and nothing else
	 */
	async function readTextFile(path)
	{
		let entry = null;
		try
		{
			entry = await getFile(path);
		}
		catch (error)
		{
			console.error(error);

			throw new Error(TEXT_FILE_UNREADABLE);
		}

		let size = 0;
		try
		{
			size = entry.getSize();
		}
		catch (error)
		{
			console.error(error);

			throw new Error(TEXT_FILE_UNREADABLE);
		}

		if (size > MAX_TEXT_FILE_SIZE)
		{
			throw new Error(TEXT_FILE_UNREADABLE);
		}

		// The reader of the app answers in bytes and only in bytes: the text mode of the entry
		// (`readAsText`) is declared but not implemented on Android, and asking for it fails the read
		// with `NotImplementedError` — snapped on a device, the reason import of `.md` refused every
		// file. So the bytes are read as they come and decoded here.
		let binary = '';
		try
		{
			while (!entry.isEOF())
			{
				const { content } = await entry.readNext();
				binary += typeof content === 'string' ? content : '';
			}
		}
		catch (error)
		{
			console.error(error);

			throw new Error(TEXT_FILE_UNREADABLE);
		}

		return decodeUtf8(binary);
	}

	// The one address the app downloads an object of Disk by, built out of the id of the object and
	// nothing else — the very address the viewer of the app opens a file of Disk with. The question of
	// rights is answered on the other end, by the session the download goes with.
	function buildDiskDownloadUrl(objectId)
	{
		return `/mobile/ajax.php?mobile_action=disk_download_file&action=downloadFile&fileId=${objectId}`;
	}

	/**
	 * Reads an object of Disk whole, as text.
	 *
	 * Such a file lies on the portal and not on the device, so it is brought down into the cache of the
	 * app first and read from there by the very same reader: the ceiling of the size and the decoding
	 * stay one and the same however the file was chosen.
	 *
	 * The ceiling is therefore checked on the file that arrived and not on what the picker said about
	 * it — an object of Disk does not always come with a size, and a markdown file over a megabyte is
	 * rare enough to pay for with one download.
	 *
	 * @param {number} objectId the object of Disk, as the picker reported it
	 * @return {Promise<string>} rejects with TEXT_FILE_UNREADABLE and nothing else
	 */
	async function readDiskTextFile(objectId)
	{
		return readTextFile(await downloadDiskFile(objectId));
	}

	/**
	 * Brings an object of Disk down into the cache of the app, with the session of the app.
	 *
	 * @param {number} objectId the object of Disk, as the picker reported it
	 * @return {Promise<string>} the path of the copy; rejects with TEXT_FILE_UNREADABLE and nothing else
	 */
	async function downloadDiskFile(objectId)
	{
		try
		{
			return await Filesystem.downloadFile(withCurrentDomain(buildDiskDownloadUrl(objectId)));
		}
		catch (error)
		{
			console.error(error);

			throw new Error(TEXT_FILE_UNREADABLE);
		}
	}

	module.exports = {
		readTextFile,
		readDiskTextFile,
		downloadDiskFile,
		isMarkdownFileName,
		MAX_TEXT_FILE_SIZE,
		TEXT_FILE_UNREADABLE,
		TEXT_FILE_WRONG_TYPE,
	};
});

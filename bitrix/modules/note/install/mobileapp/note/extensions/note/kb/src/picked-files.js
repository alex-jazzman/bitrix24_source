/**
 * @module note/kb/src/picked-files
 */
jn.define('note/kb/src/picked-files', (require, exports, module) => {
	const { Type } = require('type');
	const { Uuid } = require('utils/uuid');

	function readText(value)
	{
		return Type.isStringFilled(value) ? value : '';
	}

	function readSize(value)
	{
		const size = Number(value);

		return Number.isFinite(size) && size > 0 ? size : 0;
	}

	// An identifier of an object of Disk in the shape of a user field: `n42` and not `42`. Taken as it
	// comes it turns into NaN on the page, and the object is dropped on the way to the server.
	function readObjectIdValue(value)
	{
		if (Type.isNumber(value))
		{
			return Number.isInteger(value) && value > 0 ? value : 0;
		}

		const matches = /^n?(\d+)$/.exec(readText(value));

		return matches ? Number(matches[1]) : 0;
	}

	/**
	 * The mark of Disk on an element of the picker. There is no single one: the app answers in four
	 * shapes, and which one arrives depends on the platform and on its version.
	 *
	 * The last resort reads `id`, a field every element carries, a file of the device included, and a
	 * bare number there counts. Requiring the shape of a user field was tried and reverted, and the
	 * shapes the app actually sends say why: a file of the device labels itself `local_0` and is never
	 * a number at all, while an object of Disk picked one at a time arrives as a bare number with no
	 * `dataAttributes` beside it - the stricter rule read it as a file to upload and the reader was
	 * left without an answer. So a number here is a mark of Disk, and a file of the device is safe.
	 *
	 * @see mobile/install/mobileapp/mobile/extensions/bitrix/layout/postform/extension.js
	 */
	function readDiskObjectId(item)
	{
		const attributes = Type.isPlainObject(item.dataAttributes) ? item.dataAttributes : {};

		return readObjectIdValue(attributes.ID)
			|| readObjectIdValue(attributes.VALUE)
			|| readObjectIdValue(item.VALUE)
			|| readObjectIdValue(item.id)
		;
	}

	/**
	 * Splits what the picker brought back into what the page is told and what the shell keeps.
	 *
	 * The page learns of a file of the device by its label of upload, its name, size and type; the path
	 * on the device stays here, because the page has nothing to do with it and the upload is the
	 * business of the shell.
	 *
	 * @param {Array} items elements of the picker, in the shape the app hands them over
	 * @return {{ items: Array<object>, devices: Array<object> }} items go into `note:file:picked`
	 */
	function parsePickedFiles(items)
	{
		const picked = { items: [], devices: [] };
		if (!Array.isArray(items))
		{
			return picked;
		}

		for (const item of items)
		{
			if (!Type.isPlainObject(item))
			{
				continue;
			}

			const name = readText(item.name);
			const size = readSize(item.size);
			const type = readText(item.type);
			const diskObjectId = readDiskObjectId(item);
			// An object of Disk carries a path of its own often enough, so the mark of Disk is asked
			// first: taken for a file of the device it would be uploaded a second time as a copy.
			if (diskObjectId > 0)
			{
				picked.items.push({ diskObjectId, name, size, type });

				continue;
			}

			// A file of the device with no path is nothing anybody can upload, and a label of upload for
			// it would only leave the page with a tile that never moves.
			const url = readText(item.url);
			if (url === '')
			{
				continue;
			}

			const uploadId = Uuid.getV4();
			picked.items.push({ uploadId, name, size, type });
			picked.devices.push({ uploadId, url, name, size, type });
		}

		return picked;
	}

	module.exports = { parsePickedFiles };
});

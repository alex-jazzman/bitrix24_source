import { Type } from 'main.core';
import { type UploaderFile } from 'ui.uploader.core';

import { StickerType } from 'im.v2.const';

const MIME_TYPES = {
	[StickerType.image]: ['image/jpg', 'image/jpeg', 'image/png', 'image/webp'],
	[StickerType.webm]: ['video/webm'],
};

const WEBM_EXTENSION = '.webm';
// EBML signature, the head of every webm container
const EBML_SIGNATURE = [0x1A, 0x45, 0xDF, 0xA3];
// the heads of the pictures the form takes: png, jpeg and webp. A byte of no value is a byte of any value
const RASTER_SIGNATURES = [
	[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A],
	[0xFF, 0xD8, 0xFF],
	[0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50],
];
// bytes of a kind the form does not take at all: neither a webm container nor a picture of the form
const NO_KIND = 'none';
// the kind a file was settled as, kept on the file the verdict belongs to
const STICKER_FORMAT_PROPERTY = 'stickerFormat';

// what is read of a file to name its kind, whatever the file weighs: the longest of the heads above
export const FILE_HEAD_LENGTH = 12;
export const WEBM_MIME_TYPE = 'video/webm';
export const WEBP_MIME_TYPE = 'image/webp';

/**
 * What the form takes. The extension of an animation stands beside its MIME type: a system file picker
 * hands a .webm over with a type of its own - an empty one, or the generic type of any bytes at all -
 * and by the type alone such a file would be refused before the server ever saw it.
 */
export const getStickerMimeTypes = (withAnimatedStickers: boolean): string[] => {
	if (withAnimatedStickers)
	{
		return [...MIME_TYPES[StickerType.image], ...MIME_TYPES[StickerType.webm], WEBM_EXTENSION];
	}

	return [...MIME_TYPES[StickerType.image]];
};

/**
 * @return {?string} kind of sticker the file makes by its MIME type, null for a file that cannot be a sticker
 */
export const getStickerFormat = (mimeType: ?string): string | null => {
	const format = Object.keys(MIME_TYPES).find((stickerType: string) => {
		return MIME_TYPES[stickerType].includes(mimeType);
	});

	return format ?? null;
};

/**
 * The kind of a picked file: its MIME type decides while it names a kind, and the extension answers only
 * for a type that names none. A file taken for an animation this way is not trusted for it - the frame
 * drawn out of it is what tells a WEBM from a file merely named like one, and a file that gives no frame
 * is refused the way an unreadable file is.
 *
 * @return {?string} kind of sticker the file makes, null for a file that cannot be a sticker
 */
export const getFileStickerFormat = (mimeType: ?string, fileName: ?string): string | null => {
	const formatByMimeType = getStickerFormat(mimeType);
	if (formatByMimeType !== null)
	{
		return formatByMimeType;
	}

	return hasWebmExtension(fileName) ? StickerType.webm : null;
};

/**
 * The kind of a picked file, settled for good. The type a picker gives a file and the extension of
 * its name are one guess and not two: a browser reads the type off the extension, so a file renamed
 * from one kind to the other is named the wrong kind by both at once - an animation uploaded with no
 * frame and refused by the server for it, a picture handed to a player that cannot decode it and
 * refused here as unreadable. So the file itself is asked: the head of a webm container names it
 * outright, and every picture the form takes begins with a head of its own. Bytes of neither kind
 * make no sticker whatever the name says - a video of another container under the name of a webm
 * would be uploaded without a frame for a certain refusal of the server. The name answers only for
 * bytes that were not read, and the server, which reads the whole of it, has the last word on that.
 *
 * The verdict is left on the file: the places that cannot wait for bytes take it from there instead
 * of guessing anew.
 *
 * @return {Promise<?string>} kind of sticker the file makes, null for a file that cannot be a sticker
 */
export const resolveFileStickerFormat = async (file: UploaderFile): Promise<string | null> => {
	const namedFormat: string | null = getFileStickerFormat(file.getType(), file.getName());
	if (namedFormat === null)
	{
		return null;
	}

	const contentFormat: string | null = await getContentStickerFormat(file.getBinary());
	if (contentFormat === NO_KIND)
	{
		return null;
	}

	// bytes that never came name no kind, and a file is not sent down the wrong path for a few unread ones
	const format: string = contentFormat ?? namedFormat;
	file.setCustomData(STICKER_FORMAT_PROPERTY, format);

	return format;
};

/**
 * The kind of a file the form already holds, told without opening it. A file that went through the
 * filter carries the verdict of its read, and a file whose bytes never came is named by its type
 * and extension - the only word left about it.
 *
 * @return {?string} kind of sticker the file makes, null for a file that cannot be a sticker
 */
export const getKnownFileStickerFormat = (file: ?UploaderFile): string | null => {
	return file?.getCustomData(STICKER_FORMAT_PROPERTY)
		?? getFileStickerFormat(file?.getType(), file?.getName());
};

const hasWebmExtension = (fileName: ?string): boolean => {
	return Type.isStringFilled(fileName) && fileName.toLowerCase().endsWith(WEBM_EXTENSION);
};

const beginsWith = (head: Uint8Array, signature: Array<number | null>): boolean => {
	return signature.every((byte: number | null, index: number) => byte === null || head[index] === byte);
};

/**
 * The kind the bytes of the file name: a webm container names itself in the four bytes it begins
 * with, and every picture the form takes in a head of its own. Only the head is read, whatever the
 * file weighs.
 *
 * @return {Promise<?string>} kind the content names, NO_KIND for bytes of a kind the form does not
 *   take, null for content that was not read at all
 */
const getContentStickerFormat = async (file: ?Blob): Promise<string | null> => {
	if (!file)
	{
		return null;
	}

	try
	{
		const head = new Uint8Array(await file.slice(0, FILE_HEAD_LENGTH).arrayBuffer());
		if (beginsWith(head, EBML_SIGNATURE))
		{
			return StickerType.webm;
		}

		const isRaster: boolean = RASTER_SIGNATURES.some((signature: Array<number | null>) => {
			return beginsWith(head, signature);
		});

		return isRaster ? StickerType.image : NO_KIND;
	}
	catch
	{
		return null;
	}
};

import { Loc } from 'main.core';
import { formatFileSize, UploaderError } from 'ui.uploader.core';
import { getHtmlViewerMaxSize, isHtmlFileName } from '../extensions/attachments/file-view-commands';
import { normalizeCollectionId, normalizeDocumentId } from '../utils/normalize';
import { isMobileLayout } from '../utils/open-link';
import { DiskFileTooLargeError, DiskPickerService, resolveDiskPickerErrorMessage } from './disk-picker-service';
import { createUploadToken, stagePendingWebError, stagePendingWebFile } from './web-upload-registry';

// A page of Disk as it was read: the file, or why it could not be - each page on its own.
export type HtmlPage = { name: string, file: ?File, error: string };

/**
 * The one rule for an HTML page coming into an article by any way: while the editor can show a page (the viewer
 * has a limit), it becomes the interactive block - the HTML field with the file in it, which checks the page,
 * holds it to the limit and offers "Retry". Without a viewer it stays a file, as any other; so it does on a phone,
 * where the editor has no interactive blocks.
 */
export function isHtmlBlockPage(viewerLimit: number, name: mixed): boolean
{
	return Number(viewerLimit) > 0 && isHtmlFileName(name) && !isMobileLayout();
}

export function routesToHtmlBlock(editor: ?Object, name: mixed): boolean
{
	return isHtmlBlockPage(getHtmlViewerMaxSize(editor), name);
}

// The limit of a block, as the server holds it (HtmlFileImporter::MAX_SIZE); the viewer of Disk may allow more.
export const HTML_BLOCK_MAX_SIZE = 8 * 1024 * 1024;

// One limit for a page put in the HTML field by any way: the block's own, or the viewer's where that is stricter.
export function htmlBlockMaxSize(viewerLimit: number): number
{
	const limit = Number(viewerLimit);

	return limit > 0 ? Math.min(limit, HTML_BLOCK_MAX_SIZE) : 0;
}

export function getHtmlBlockMaxSize(editor: ?Object): number
{
	return htmlBlockMaxSize(getHtmlViewerMaxSize(editor));
}

// The pages of a choice that go to the HTML field, and the rest, both in the order of the choice.
export function splitHtmlPages<T>(
	viewerLimit: number,
	items: Array<T>,
	nameOf: (item: T) => mixed = (item) => item?.name,
): { pages: Array<T>, others: Array<T> }
{
	const pages = [];
	const others = [];
	(Array.isArray(items) ? items : []).forEach((item) => {
		(isHtmlBlockPage(viewerLimit, nameOf(item)) ? pages : others).push(item);
	});

	return { pages, others };
}

function tooLargeMessage(viewerLimit: number): string
{
	return new UploaderError('MAX_FILE_SIZE_EXCEEDED', {
		maxFileSize: formatFileSize(viewerLimit),
		maxFileSizeInBytes: viewerLimit,
	}).getMessage();
}

/**
 * The pages chosen on Disk read on the rights of the reader, to be put through the field as files of the computer.
 * All at once, and each on its own: a page that failed does not take the others with it. A page over the limit by
 * the size the picker gave is not read at all, nor one that has grown past it since.
 */
export function readDiskPages(
	items: Array<{ objectId: number, name: string, size?: number }>,
	viewerLimit: number,
): Promise<Array<HtmlPage>>
{
	const limit = Number(viewerLimit) > 0 ? Number(viewerLimit) : 0;
	const tooLarge = (name: string): HtmlPage => ({ name, file: null, error: tooLargeMessage(limit) });

	return Promise.all(items.map(async (item): Promise<HtmlPage> => {
		if (limit > 0 && Number(item.size) > limit)
		{
			return tooLarge(item.name);
		}

		try
		{
			const blob = await DiskPickerService.download(item.objectId, { maxSize: limit });
			if (limit > 0 && blob.size > limit)
			{
				return tooLarge(item.name);
			}

			return { name: item.name, file: new File([blob], item.name, { type: blob.type || 'text/html' }), error: '' };
		}
		catch (error)
		{
			if (error instanceof DiskFileTooLargeError)
			{
				return tooLarge(item.name);
			}

			return {
				name: item.name,
				file: null,
				error: resolveDiskPickerErrorMessage(error, Loc.getMessage('NOTE_EDITOR_DISK_PICKER_ERROR')),
			};
		}
	}));
}

// The HTML field holding the page: the field takes the file on creation and uploads it, or says why there is none.
export function htmlBlockContent(
	page: File | HtmlPage,
	{ documentId, collectionId }: { documentId?: mixed, collectionId?: mixed } = {},
): Object
{
	const uploadToken = createUploadToken();
	const { file, error } = page instanceof File ? { file: page, error: '' } : page;
	if (file)
	{
		stagePendingWebFile(uploadToken, file);
	}
	else if (error)
	{
		stagePendingWebError(uploadToken, error);
	}

	return {
		type: 'uploadAsset',
		attrs: {
			assetKind: 'html',
			documentId: normalizeDocumentId(documentId),
			collectionId: normalizeCollectionId(collectionId),
			status: 'pending',
			errorMessage: '',
			uploadToken,
		},
	};
}

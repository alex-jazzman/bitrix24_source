import { Type } from 'main.core';
import { Image } from '@tiptap/extension-image';

import { sanitizeUrl } from '../utils/url';
import { FileAttachment, ImageAttachment, UploadAsset, Video } from './attachments';

const SAFE_DATA_IMAGE_PATTERN = /^data:image\/(?:gif|jpeg|png|webp);base64,/i;

function sanitizeImageUrl(url: mixed): string | null
{
	const source = String(url ?? '').trim();

	return SAFE_DATA_IMAGE_PATTERN.test(source) ? source : sanitizeUrl(source);
}

function createSafeImageExtension(): Object
{
	return Image.extend({
		addAttributes()
		{
			return {
				...this.parent?.(),
				src: {
					default: null,
					parseHTML: (element) => sanitizeImageUrl(element.getAttribute('src')),
					renderHTML: (attrs) => {
						const safeSrc = sanitizeImageUrl(attrs.src);

						return safeSrc ? { src: safeSrc } : {};
					},
				},
			};
		},
	});
}

// The largest HTML file the Disk viewer shows in a frame, bytes. Anything that is not a non-negative number
// reads as 0 - no viewer, every HTML file stays a plaque.
export function normalizeHtmlViewerMaxSize(value: mixed): number
{
	if (!Type.isNumber(value) || !Number.isFinite(value) || value < 0)
	{
		return 0;
	}

	return Math.floor(value);
}

export function createMediaExtensions(
	uploadService: Object | null = null,
	documentId: number = 0,
	htmlViewerMaxSize: number = 0,
): Object[]
{
	// SafeImage handles raw markdown `![](url)` images only; inline so they coexist with text in a
	// paragraph and keep the lexer's inline image tokens schema-legal. imageAttachment/video are block.
	const SafeImage = createSafeImageExtension().configure({ inline: true, allowBase64: true });
	// Disk attachments are resolved per reader and kept out of the document, so every attachment node
	// view has to know which document it is drawing for.
	const getDocumentId = () => Number(documentId) || 0;

	return [
		SafeImage,
		UploadAsset,
		FileAttachment.configure({
			getDocumentId,
			htmlViewerMaxSize: normalizeHtmlViewerMaxSize(htmlViewerMaxSize),
		}),
		// uploadService powers the in-place "replace image" action in the node-view overlay.
		ImageAttachment.configure({ uploadService, getDocumentId }),
		Video.configure({ getDocumentId }),
	];
}

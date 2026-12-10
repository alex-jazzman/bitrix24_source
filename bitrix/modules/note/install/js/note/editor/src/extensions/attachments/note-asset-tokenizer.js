import { Node } from '@tiptap/core';
import {
	parseNoteAssetSyntax,
	findNoteAssetStart,
	rememberNoteAssetRun,
	ASSET_TYPE_TO_NODE,
} from './note-asset-parser';

type AssetType = 'image' | 'file' | 'video';

type TokenAttrs = {
	assetType: AssetType,
	fileId: number | null,
	diskObjectId: number | null,
	width: number | null,
	align: string | null,
	view?: 'full' | null,
	height?: number | null,
};

type MarkdownToken = {
	type: 'noteAsset',
	raw: string,
	attrs: TokenAttrs,
};

type ParsedNode = {
	type: 'imageAttachment' | 'fileAttachment' | 'video',
	attrs: {
		fileId: number | null,
		diskObjectId: number | null,
		documentId: null,
		name: null,
		size: null,
		mimeType: null,
		width?: number | null,
		align?: string | null,
		view?: 'full' | null,
		height?: number | null,
	},
};

// Block-level tokenizer for all asset types (image/file/video). Each [[<type> fileId=N ...]] token
// owns its line and becomes a top-level block node — images are block nodes again, so they are no
// longer wrapped in a paragraph nor handled by a separate inline tokenizer.
export const NoteAssetTokenizer: Object = Node.create({
	name: 'noteAsset',

	markdownTokenizer: {
		name: 'noteAsset',
		level: 'block',
		start(src: string): number
		{
			return findNoteAssetStart(src);
		},
		tokenize(src: string, tokens: Array<Object>): MarkdownToken | null
		{
			rememberNoteAssetRun(src, tokens);
			const result = parseNoteAssetSyntax(src, 0);
			if (!result)
			{
				return null;
			}

			return {
				type: 'noteAsset',
				raw: result.raw,
				attrs: {
					assetType: ((result.assetType: any): AssetType),
					fileId: result.fileId,
					diskObjectId: result.diskObjectId,
					width: result.width,
					align: result.align,
					view: result.view,
					height: result.height,
				},
			};
		},
		childTokens: [],
	},

	parseMarkdown(token: MarkdownToken): ParsedNode | null
	{
		const nodeType = ASSET_TYPE_TO_NODE[token.attrs.assetType];
		if (!nodeType)
		{
			return null;
		}

		const attrs: Object = {
			// The source of the attachment travels as "which of the two ids is filled" — the node type
			// itself stays the same for both, so an image from Disk is still an image block.
			fileId: token.attrs.fileId,
			diskObjectId: token.attrs.diskObjectId,
			documentId: null,
			name: null,
			size: null,
			mimeType: null,
		};

		// Resizable media (image, video) carries presentation attributes (resize width, alignment); a file
		// carries its display mode, frame size and alignment, kept in both modes.
		if (nodeType === 'imageAttachment' || nodeType === 'video')
		{
			attrs.width = token.attrs.width ?? null;
			attrs.align = token.attrs.align ?? null;
		}
		else if (nodeType === 'fileAttachment')
		{
			attrs.view = token.attrs.view ?? null;
			attrs.width = token.attrs.width ?? null;
			attrs.height = token.attrs.height ?? null;
			if (token.attrs.align !== undefined)
			{
				attrs.align = token.attrs.align;
			}
		}

		return {
			type: nodeType,
			attrs,
		};
	},
});

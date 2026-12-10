import { Markdown } from '@tiptap/markdown';
import { sharedMarked } from './shared-marked';
import { FileUploadService } from '../services/file-upload-service';
import { MAX_IMAGE_SIZE, MAX_FILE_SIZE } from '../const';
import { createCoreExtensions } from './core-extensions';
import { createFormattingExtensions } from './formatting-extensions';
import { createTableExtensions } from './table-extensions';
import { createMediaExtensions } from './media-extensions';
import { createCollaborationExtensions } from './collaboration-extensions';
import { createFileHandlerExtension } from './file-handler-extension';
import { createClipboardPasteCoordinator } from './clipboard-paste-coordinator';
import { EnrichedAssetTokenizer, NoteAssetTokenizer, VideoEmbed, VideoEmbedAssetTokenizer } from './attachments';
import { VideoEmbedPasteExtension } from './attachments/video-embed-paste-extension.ts';
import { VideoEmbedForm } from './attachments/video-embed-form.ts';
import { MarkdownPasteExtension } from './markdown-paste-extension';
import { FileNodeResolverExtension } from './file-node-resolver-extension';
import { NoteDateNode } from './date/note-date-node';
import { NoteMentionNode } from './mention/note-mention-node';
import { NoteMentionResolverExtension } from './mention/note-mention-resolver-extension';
import { DocumentMentionLabelCache } from './mention/document-mention-label-cache';
import { DiffChangeMark } from './diff-change-mark';
import { TabIndent } from './tab-indent-extension';
import { InsertedBlockFlash } from './inserted-block-flash';
import { BlockHandle } from './block-handle/block-handle-extension';
import { HtmlViewHint } from './attachments/html-view-hint';
import { NoteHotkeys } from './hotkeys-extension';
import { createEmptyTextPlaceholder } from './empty-text-placeholder';
import { DOCUMENT_SOURCE } from '../utils/content-source';

import type { CurrentUser } from '../type';

export function createEditorExtensions({
	uploadService = FileUploadService,
	provider = null,
	user = null,
	documentId = 0,
	onMentionClick = null,
	hotkeyFeatures = [],
	videoEmbedLinkEnabled = false,
	isPublicMode = false,
	contentSource = DOCUMENT_SOURCE,
	routerBase = '/note/',
	showEmptyTextHint = true,
	htmlViewerMaxSize = 0,
	htmlViewHintSeen = true,
	interactiveBlock = null,
}: {
	uploadService?: Object,
	provider?: Object | null,
	user?: CurrentUser | null,
	documentId?: number,
	onMentionClick?: Function | null,
	hotkeyFeatures?: Array<string>,
	videoEmbedLinkEnabled?: boolean,
	isPublicMode?: boolean,
	contentSource?: string,
	routerBase?: string,
	showEmptyTextHint?: boolean,
	htmlViewerMaxSize?: number,
	htmlViewHintSeen?: boolean,
	interactiveBlock?: Object | null,
} = {}): Object[]
{
	// Awareness counts as much as the document: the caret extension binds straight to it, so a provider
	// that stopped halfway through its connect is not one the collaborative extensions can run on.
	const hasCollaborationProvider = Boolean(provider?.document && provider?.awareness);
	const currentUserId = Number(user?.id) || 0;
	const documentMentionLabelCache = new DocumentMentionLabelCache({ userId: currentUserId });

	const extensions = [
		...createCoreExtensions({ hasCollaborationProvider, documentId }),
		...createFormattingExtensions({ routerBase }),
		...createMediaExtensions(uploadService, documentId, htmlViewerMaxSize).map(
			(extension) => (extension.name === 'uploadAsset' ? extension.configure({ interactiveBlock }) : extension),
		),
		...createTableExtensions(),
		createClipboardPasteCoordinator(uploadService),
		createFileHandlerExtension(),
		TabIndent,
		InsertedBlockFlash,
		// Registered unconditionally: it adds no nodes or marks, so the schema does not depend on it; the
		// handle checks the edit mode and the device itself.
		BlockHandle.configure({ documentId }),
		// Adds no nodes or marks; shows itself only to the author on a computer, once.
		HtmlViewHint.configure({ seen: htmlViewHintSeen !== false }),
		// A combo whose feature the portal switched off stays with the browser, so the list travels here.
		NoteHotkeys.configure({ features: hotkeyFeatures }),
		// Adds no nodes or marks; shows itself only while the editor is editable, so a reader and the
		// version preview never see it.
		...(showEmptyTextHint ? [createEmptyTextPlaceholder()] : []),
		Markdown.configure({
			marked: sharedMarked,
			markedOptions: { gfm: true },
		}),
		MarkdownPasteExtension,
		NoteAssetTokenizer,
		EnrichedAssetTokenizer,
		// The player and its `[[video-embed ...]]` round trip are never gated: a document that
		// already carries one keeps rendering, and the knowledge base imported from landing relies
		// on that. Only the in-place source panel follows the flag, and the node-view reads exactly
		// this option to decide whether that panel exists at all.
		VideoEmbed.configure({ sourceEditCommand: videoEmbedLinkEnabled ? 'setVideoEmbedSource' : null }),
		VideoEmbedAssetTokenizer,
		// Both entry points that CREATE a player out of a link: pasting one and the toolbar card.
		// Without them a pasted link stays a link, exactly as before the feature.
		...(videoEmbedLinkEnabled ? [VideoEmbedPasteExtension, VideoEmbedForm] : []),
		FileNodeResolverExtension.configure({
			getDocumentId: () => Number(documentId) || 0,
			getFileSource: () => contentSource,
		}),
		NoteMentionNode.configure({
			onMentionClick: typeof onMentionClick === 'function' ? onMentionClick : null,
			labelCache: documentMentionLabelCache,
			isPublicMode: isPublicMode === true,
		}),
		NoteMentionResolverExtension.configure({
			currentUserId,
			labelCache: documentMentionLabelCache,
			getDocumentId: () => Number(documentId) || 0,
			isPublicMode: isPublicMode === true,
			source: contentSource,
			// The base the address of a document mention is built from - see the resolver.
			routerBase,
		}),
		// Registered unconditionally: the collaborative schema is built with no arguments at all, so a
		// node behind a flag would leave the two schemas disagreeing about the document.
		NoteDateNode,
		// Read-only version-preview diff mark; inert everywhere else (never applied on the live editor).
		DiffChangeMark,
	];

	if (hasCollaborationProvider)
	{
		extensions.push(...createCollaborationExtensions({ provider, user }));
	}

	return extensions;
}

export const editorExtensions = createEditorExtensions();

export { MAX_IMAGE_SIZE, MAX_FILE_SIZE };

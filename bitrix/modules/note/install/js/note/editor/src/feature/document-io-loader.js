import { Runtime, Type } from 'main.core';
import { drawPendingDiagrams } from '../extensions/code-block/mermaid-diagram';
import { formatDateCaption } from '../extensions/date/note-date-node';
import { normalizeDateString } from '../extensions/date/note-date-parser';
import { DiskAttachmentStore } from '../services/disk-attachment-store';
import { isInCollapsedSection } from '../utils/collapsed-section.ts';
import { resolveDiskAttachmentNodes } from '../utils/resolve-disk-attachment-nodes';
import { resolveFileNodes } from '../utils/resolve-file-nodes';
import {
	collectMentions,
	createMentionSnapshot,
	MENTION_BATCH_LIMIT,
	resolveMentionsBatch,
} from '../utils/resolve-mentions';

const EXTENSION = 'note.editor.internal.feature.document-io';

// Described here rather than imported: a static import of the extension would put it back into this bundle.
export type PrintOutcome = 'printed' | 'cancelled';

export type PrintOptions = $ReadOnly<{
	root: Element | null,
	signal?: AbortSignal,
	drawDiagrams?: (signal: AbortSignal) => Promise<void>,
	onPreparing?: () => void,
	onPrepared?: () => void,
	timeoutMs?: number,
	feedbackDelayMs?: number,
	print?: () => void,
}>;

export type ImportNotice = { kind: 'images-skipped', count: number } | { kind: 'approximate' };

export type ImportedFile = {
	markdown: string,
	notices: ImportNotice[],
};

export type ImportProgress = {
	stage: 'transfer' | 'wait' | 'pages',
	percent: number | null,
};

// A file picked on Disk: the server hands it to the article by its id.
export type DiskImportSource = {
	kind: 'disk',
	objectId: number,
	name: string,
	size: number,
};

export type ImportContext = {
	documentId: number,
	signal?: AbortSignal,
	onProgress?: (step: ImportProgress) => void,
};

export type DocumentIo = {
	print: (options: PrintOptions) => Promise<PrintOutcome>,
	exportMarkdown: (editor: Object, documentId: number, mode: 'links' | 'zip') => Promise<string>,
	readMarkdownFile: (file: File) => Promise<string>,
	readImportFile: (source: File | DiskImportSource, context: ImportContext) => Promise<ImportedFile>,
};

// What the export needs of the editor; the extension does not import the editor.
const EXPORT_DEPS = Object.freeze({
	resolveFileNodes,
	diskAttachmentStore: DiskAttachmentStore,
	resolveDiskAttachmentNodes,
	collectMentions,
	createMentionSnapshot,
	resolveMentionsBatch,
	mentionBatchLimit: MENTION_BATCH_LIMIT,
	normalizeDateString,
	formatDateCaption,
});

let ioPromise: Promise<DocumentIo> | null = null;
let ioLoaded = false;

function drawDiagramsOutsideCollapsedSections(signal: AbortSignal): Promise<void>
{
	return drawPendingDiagrams({ signal, isDrawable: (element: Element) => !isInCollapsedSection(element) });
}

function importDocumentIo(): Promise<DocumentIo>
{
	// `loadExtension` hands back the merged namespace of the extensions it was asked for.
	return Runtime.loadExtension(EXTENSION).then((exports: Object) => {
		if (
			!Type.isFunction(exports?.PrintService?.print)
			|| !Type.isFunction(exports?.exportMarkdown)
			|| !Type.isFunction(exports?.readMarkdownFile)
			|| !Type.isFunction(exports?.readImportFile)
		)
		{
			throw new TypeError(`${EXTENSION} extension API is not available`);
		}

		return {
			// Looked up on every call: the loaded object outlives the page that first asked for it.
			print: (options: PrintOptions) => exports.PrintService.print({
				...options,
				drawDiagrams: options.drawDiagrams ?? drawDiagramsOutsideCollapsedSections,
			}),
			exportMarkdown: (editor: Object, documentId: number, mode: 'links' | 'zip') => {
				return exports.exportMarkdown(editor, documentId, mode, EXPORT_DEPS);
			},
			readMarkdownFile: (file: File) => exports.readMarkdownFile(file),
			readImportFile: (file: File, context: ImportContext) => {
				return exports.readImportFile(file, context);
			},
		};
	});
}

/**
 * The code that prints, exports and imports a document, loaded once for the page on the first of these actions.
 *
 * A failed load is dropped instead of kept: the next action asks again.
 */
export function loadDocumentIo(): Promise<DocumentIo>
{
	if (ioPromise === null)
	{
		ioPromise = importDocumentIo().then((io: DocumentIo) => {
			ioLoaded = true;

			return io;
		}).catch((error: Error) => {
			ioPromise = null;

			throw error;
		});
	}

	return ioPromise;
}

export function isDocumentIoLoaded(): boolean
{
	return ioLoaded;
}

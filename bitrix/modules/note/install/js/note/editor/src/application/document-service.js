import { Type } from 'main.core';
import { getNoteClient, readPublicTree as readTreeOfLink } from 'note.client';

type ApiClient = { run(action: string, data?: Object): Promise<mixed> };

type UpdateParams = {
	id: number,
	title: string,
	markdown: string,
	referencedFileIds?: number[],
	contentFormat?: string,
};

type CompactParams = {
	documentId: number,
	markdown: string,
	processedUpToId: number,
	yjsState?: string | null,
};

type FinalizeParams = {
	documentId: number,
	referencedFileIds?: number[],
};

type DuplicateParams = {
	documentId: number,
	markdown: string,
	fileIds: number[],
	diskObjectIds: number[],
	snapshotMode: 'collaborative' | 'editor',
};

type DuplicateResult = {
	id: number,
	collectionId: number,
	parentId: number,
	title: string,
	position: number,
	affectedPositions: Array<{ id: number, position: number }>,
	files: Array<{ originalFileId: number, fileId: number }>,
	skipped: number[],
	markdownChecksum: string,
};

// The reading of document files is the only pair of file actions the public circuit is given:
// the batch of file addresses and the batch of disk attachments. Both answers repeat the
// combat ones field for field, so the calling code parses them by a single path and knows nothing of
// the circuit - the choice of the action name lives here and nowhere else.
//
// The writes (upload, attaching disk objects, the picker configuration, the snapshot finalization)
// are not switched at all: they are unavailable to a visitor, and the permissions dictionary together
// with the public-mode flag is what shuts them, not a different address.
const READ_ACTIONS = {
	fileUrlsBatch: {
		combat: 'note.infrastructure.FileController.resolveFileUrlsBatch',
		public: 'note.external.FileController.resolveFileUrlsBatch',
	},
	diskAttachmentsBatch: {
		combat: 'note.infrastructure.FileController.resolveDiskAttachmentsBatch',
		public: 'note.external.FileController.resolveDiskAttachmentsBatch',
	},
	// The addresses of the frames the HTML files of a document are shown in (C2).
	htmlFramesBatch: {
		combat: 'note.infrastructure.FileController.resolveHtmlFramesBatch',
		public: 'note.external.FileController.resolveHtmlFramesBatch',
	},
	// The two actions differ in what the client is allowed to name: the combat one takes the batch of
	// mentions the document carries, the public one takes the document alone and answers with the
	// mentions the server itself found in it. A visitor naming an identifier would be asking "does
	// this user exist" - so in the public circuit no identifier is sent at all.
	mentions: {
		combat: 'note.infrastructure.MentionController.resolveMentionsBatch',
		public: 'note.external.MentionController.listByDocument',
	},
};

// A visitor holds no edit right at all, so no write of the editor may leave the browser. The refusal
// lives in one place every outgoing write passes through (see DocumentService.#runWrite): a check
// placed at the call sites holds only until the next write is added - the awareness sender alone has
// eight of them.
export const PUBLIC_WRITE_REFUSED_CODE = 'NOTE_PUBLIC_WRITE_REFUSED';

// A read that exists in the combat circuit only. Not every combat read has a public twin, and the
// ones that do not are refused here rather than sent and answered with 401.
export const PUBLIC_READ_UNAVAILABLE_CODE = 'NOTE_PUBLIC_READ_UNAVAILABLE';

function normalizeFileIds(referencedFileIds: mixed): number[]
{
	const ids = Array.isArray(referencedFileIds)
		? referencedFileIds
			.map((fileId) => Number(fileId))
			.filter((fileId) => Number.isInteger(fileId) && fileId > 0)
		: []
	;

	return [...new Set(ids)].sort((left, right) => left - right);
}

export class DocumentService
{
	#client: ApiClient;
	// public-mode.js is the single source of the flag: it is handed down from the mount options through the
	// document feature, and the service derives nothing on its own.
	#isPublicMode: boolean = false;

	constructor(client: ApiClient)
	{
		this.#client = client;
	}

	setPublicMode(isPublicMode: boolean): void
	{
		this.#isPublicMode = isPublicMode === true;
	}

	/**
	 * Whether the circuit is public. Read by the file-address resolver: the addresses saved inside a
	 * collaborative document belong to the circuit that saved them, and the visitor has to ask for
	 * his own (see resolve-file-nodes.js).
	 */
	isPublicMode(): boolean
	{
		return this.#isPublicMode;
	}

	#readAction(name: string): string
	{
		const action = READ_ACTIONS[name];

		return this.#isPublicMode ? action.public : action.combat;
	}

	// The single gate of the outgoing path: every write of the editor - the document update, patches,
	// compaction, materialization, the genesis baseline, awareness, the file snapshot - goes through it.
	#runWrite(action: string, data: Object): Promise<Object>
	{
		if (this.#isPublicMode)
		{
			return Promise.reject(
				new Error(`${PUBLIC_WRITE_REFUSED_CODE}: ${action} is a write and the circuit is public.`),
			);
		}

		return this.#client.run(action, data);
	}

	async update(
		{ id, title, markdown, referencedFileIds = [], contentFormat = null }: UpdateParams,
	): Promise<Object>
	{
		const data: Object = {
			id: Number(id),
			title,
			markdown: JSON.stringify(markdown),
			referencedFileIds: normalizeFileIds(referencedFileIds),
		};

		if (contentFormat)
		{
			data.contentFormat = contentFormat;
		}

		return this.#runWrite('note.infrastructure.DocumentController.update', data);
	}

	async setEmoji(id: number, emoji: ?string): Promise<{ id: number, collectionId: number, emoji: ?string }>
	{
		const documentId = Number(id);
		const data = await this.#runWrite('note.infrastructure.DocumentController.setEmoji', {
			id: documentId,
			emoji: Type.isStringFilled(emoji) ? emoji : null,
		});

		return {
			id: Number(data?.id) || documentId,
			collectionId: Number(data?.collectionId) || 0,
			emoji: Type.isStringFilled(data?.emoji) ? data.emoji : null,
		};
	}

	async loadPatches({ documentId }: { documentId: number }): Promise<Object>
	{
		return this.#client.run('note.infrastructure.CollaborationSyncController.loadPatches', {
			documentId: Number(documentId),
		});
	}

	// The collaboration read has no public counterpart and is not going to get one: a visitor holds no
	// edit right, so an anonymous surface for the path of collaborative editing would be a new
	// anonymous surface for a function nobody outside has. So in the public circuit the request is not
	// sent at all - the combat action would answer a visitor with 401, and a 401 in the console of a
	// public page is a defect of its own. Refused locally and refused here, in the one place the call
	// passes through: callers leave the path quietly (see the checks at their own entries).
	//
	// `withMarkdown` asks for the text next to a collaborative snapshot the editor could not read.
	async loadForCollaboration(
		{ documentId, withMarkdown = false }: { documentId: number, withMarkdown?: boolean },
	): Promise<Object>
	{
		if (this.#isPublicMode)
		{
			return Promise.reject(
				new Error(`${PUBLIC_READ_UNAVAILABLE_CODE}: loadForCollaboration is a collaboration read.`),
			);
		}

		const data: Object = { documentId: Number(documentId) };
		if (withMarkdown === true)
		{
			data.withMarkdown = 'Y';
		}

		return this.#client.run('note.infrastructure.CollaborationSyncController.loadForCollaboration', data);
	}

	async savePatch(
		{ documentId, patch, cursor = null }: { documentId: number, patch: string, cursor?: Object | null },
	): Promise<Object>
	{
		const data: Object = {
			documentId: Number(documentId),
			patch,
		};

		if (cursor !== null)
		{
			data.cursor = JSON.stringify(cursor);
		}

		return this.#runWrite('note.infrastructure.CollaborationSyncController.savePatch', data);
	}

	async compact(
		{ documentId, markdown, processedUpToId, yjsState = null }: CompactParams,
	): Promise<Object>
	{
		const data: Object = {
			documentId: Number(documentId),
			markdown,
			processedUpToId: Number(processedUpToId),
		};

		if (yjsState !== null)
		{
			data.yjsState = yjsState;
		}

		return this.#runWrite('note.infrastructure.CollaborationSyncController.compact', data);
	}

	async materialize(
		{ documentId, markdown, uptoId }: { documentId: number, markdown: string, uptoId: number },
	): Promise<Object>
	{
		return this.#runWrite('note.infrastructure.CollaborationSyncController.materialize', {
			documentId: Number(documentId),
			markdown,
			uptoId: Number(uptoId),
		});
	}

	/**
	 * Creates the copy of an article from the markdown of its snapshot. The attachment sets go as one JSON
	 * string, not as array fields: an article may carry hundreds of attachments, and an urlencoded body of
	 * that many keys is cut by max_input_vars. The server checks the sets against the tokens of the markdown
	 * and answers with the map of copied files the client rewrites its JSON by.
	 */
	async duplicate(
		{ documentId, markdown, fileIds, diskObjectIds, snapshotMode }: DuplicateParams,
	): Promise<DuplicateResult>
	{
		const response: Object = await this.#runWrite('note.infrastructure.DocumentController.duplicate', {
			id: Number(documentId),
			markdown,
			assets: JSON.stringify({
				fileIds: normalizeFileIds(fileIds),
				diskObjectIds: normalizeFileIds(diskObjectIds),
			}),
			snapshotMode,
		});

		const files = Array.isArray(response?.files) ? response.files : [];
		const skipped = Array.isArray(response?.skipped) ? response.skipped : [];

		return {
			...response,
			affectedPositions: Array.isArray(response?.affectedPositions) ? response.affectedPositions : [],
			files: files.map((file) => ({
				originalFileId: Number(file.originalFileId),
				fileId: Number(file.fileId),
			})),
			skipped: skipped.map((fileId) => Number(fileId)),
			markdownChecksum: String(response?.markdownChecksum ?? ''),
		};
	}

	/**
	 * `rebuiltFromMarkdown` states that this baseline was built from the markdown the load response had
	 * just served, not from a Y.Doc this session was already holding. It is what lets a document demoted
	 * by an out-of-band overwrite come back into the collaborative format. Sent as 1/0: the request is
	 * urlencoded, where a plain false would arrive as the string "false".
	 *
	 * `markdownChecksum` names the text that statement is about - crc32 of its UTF-8 bytes as an unsigned
	 * decimal. The server weighs it against the markdown it holds at the moment of the write and refuses
	 * the statement without it, so a claim made for a text a second overwrite has since replaced is not
	 * taken at its word. Omitted from the request when there is nothing to name, which keeps a document
	 * being created exactly as it was.
	 *
	 * `expectedMarkdownChecksum` makes the write conditional: the genesis of a copy is applied only while the
	 * markdown of the copy is still the one the duplicate answer named, so a write that reached the copy
	 * first is not overwritten. Left out of the request when not given.
	 */
	async saveYjsState(
		{
			documentId,
			yjsState,
			rebuiltFromMarkdown = false,
			markdownChecksum = null,
			expectedMarkdownChecksum = null,
		}: {
			documentId: number,
			yjsState: string,
			rebuiltFromMarkdown?: boolean,
			markdownChecksum?: string | null,
			expectedMarkdownChecksum?: string | null,
		},
	): Promise<Object>
	{
		const data: Object = {
			documentId: Number(documentId),
			yjsState,
			rebuiltFromMarkdown: rebuiltFromMarkdown === true ? 1 : 0,
		};

		if (Type.isStringFilled(markdownChecksum))
		{
			data.markdownChecksum = markdownChecksum;
		}

		if (Type.isStringFilled(expectedMarkdownChecksum))
		{
			data.expectedMarkdownChecksum = expectedMarkdownChecksum;
		}

		return this.#runWrite('note.infrastructure.CollaborationSyncController.saveYjsState', data);
	}

	// Part of the collaboration path a visitor has no access to, refused like loadForCollaboration.
	async resetBrokenState(
		{
			documentId,
			yjsStateChecksum,
			operationId = null,
		}: {
			documentId: number,
			yjsStateChecksum: string,
			operationId?: string | null,
		},
	): Promise<{ outcome: 'reset' | 'alreadyMarkdown' | 'stateChanged' }>
	{
		if (this.#isPublicMode)
		{
			return Promise.reject(
				new Error(`${PUBLIC_READ_UNAVAILABLE_CODE}: resetBrokenState belongs to the collaboration path.`),
			);
		}

		const data: Object = {
			documentId: Number(documentId),
			yjsStateChecksum: String(yjsStateChecksum),
		};

		if (Type.isStringFilled(operationId))
		{
			data.operationId = operationId;
		}

		const response = await this.#runWrite(
			'note.infrastructure.CollaborationSyncController.resetBrokenState',
			data,
		);

		return { outcome: String(response?.outcome ?? '') };
	}

	async sendAwareness({ documentId, data }: { documentId: number, data: Object }): Promise<Object>
	{
		return this.#runWrite('note.infrastructure.CollaborationSyncController.sendAwareness', {
			documentId: Number(documentId),
			awareness: JSON.stringify(data),
		});
	}

	async resolveFileUrls(
		{ documentId, fileIds }: { documentId: number, fileIds: number[] },
	): Promise<Object>
	{
		return this.#client.run(this.#readAction('fileUrlsBatch'), {
			documentId: Number(documentId),
			fileIds,
		});
	}

	// The files of the knowledge base description. The description belongs to no document, so this
	// action names none: the server answers only about the files the description itself references,
	// which is what makes a visitor allowed to ask at all. The answer has the shape of the one above,
	// and a refused id comes with `reason: 'not_found'` - "no such file" and "not a file of the
	// description" are deliberately indistinguishable. Only the public circuit has this surface.
	async resolveDescriptionFiles({ fileIds }: { fileIds: number[] }): Promise<Object>
	{
		return this.#client.run('note.external.DescriptionController.resolveFiles', { fileIds });
	}

	// The addresses of the frames for the HTML files of a document: `{ frames: [{ fileId, url }], failed: [{ fileId,
	// reason }] }`, reason one of too_large, not_html, unavailable, deferred - the last one is "not made yet, ask
	// again". At most two hundred ids are answered (see HtmlFrameStore).
	async resolveHtmlFrames(documentId: number, fileIds: number[]): Promise<Object>
	{
		return this.#client.run(this.#readAction('htmlFramesBatch'), {
			documentId: Number(documentId),
			fileIds,
		});
	}

	// The same addresses for the files of the knowledge base description, by the action that names no document.
	async resolveDescriptionHtmlFrames(fileIds: number[]): Promise<Object>
	{
		return this.#client.run('note.external.DescriptionController.resolveHtmlFrames', { fileIds });
	}

	// The Disk attachments of the knowledge base description, for the same reason resolveDescriptionFiles
	// exists: the description belongs to a document a visitor may not name, so the action names none and
	// the server takes the carrier from the link context. An object not attached to that description is
	// answered "unavailable" like any other, so the list is no way to test ids of the portal.
	async resolveDescriptionDiskAttachments({ objectIds }: { objectIds: number[] }): Promise<Object>
	{
		return this.#client.run('note.external.DescriptionController.resolveDiskAttachments', { objectIds });
	}

	// One request per document, never one per node: an article can carry dozens of attachments and
	// each of them costs Disk a permission check.
	async resolveDiskAttachments(
		{ documentId, objectIds }: { documentId: number, objectIds: number[] },
	): Promise<Object>
	{
		return this.#client.run(this.#readAction('diskAttachmentsBatch'), {
			documentId: Number(documentId),
			objectIds,
		});
	}

	// Answers `{ mentions: [...], isCapped }` in both circuits; the public answer carries neither the
	// avatar nor the "this is you" flag, and an unavailable mention comes with no label and no address
	// at all.
	//
	// The public action is asked about the document AND about the batch at hand. The document is what
	// makes the question allowed at all - the server takes the list of mentions from the text it holds
	// and resolves only the intersection with the pairs asked about, so nothing outside that text can
	// be probed. The batch is what makes the question answerable: the answer has a ceiling of two
	// hundred, and a caller that could not name its portion asked the same first two hundred over and
	// over while the rest of the mentions of a long article were left looking unavailable.
	//
	// Nothing is ever sent here that the open document does not hold: the list comes from the nodes of
	// its own text (see collectMentions).
	async resolveMentions(
		{ documentId, items }: { documentId: number, items: { type: string, id: number }[] },
	): Promise<Object>
	{
		if (this.#isPublicMode)
		{
			return this.#client.run(this.#readAction('mentions'), {
				documentId: Number(documentId),
				items,
			});
		}

		return this.#client.run(this.#readAction('mentions'), { items });
	}

	// The mentions of the knowledge base description. Like the files of the description, the action
	// names no document: the id of the hidden carrier is not given out, and the server decides what
	// lies inside the scope of the link. The pairs are the ones the document holds - naming them is
	// not "does this object exist", because the answer refuses everything outside the scope with one
	// and the same word. The answer has the shape of the public list, so one reader parses both.
	async resolveDescriptionMentions(
		{ items }: { items: { type: string, id: number }[] },
	): Promise<Object>
	{
		return this.#client.run('note.external.DescriptionController.listMentions', { items });
	}

	// The tree of the shared scope: the breadcrumb of the public circuit is built from it (see
	// buildAncestorsFromTree), and every document of the scope walks the same tree. Read once for the
	// whole visit, together with the panel and the list of articles. The combat circuit takes its
	// chain from the server answer and never asks.
	async readPublicTree(): Promise<Object[]>
	{
		if (!this.#isPublicMode)
		{
			return [];
		}

		return readTreeOfLink(this.#client);
	}

	async finalizeFileSnapshot({ documentId, referencedFileIds = [] }: FinalizeParams): Promise<Object>
	{
		return this.#runWrite('note.infrastructure.FileController.finalizeSnapshot', {
			documentId: Number(documentId),
			referencedFileIds: normalizeFileIds(referencedFileIds),
		});
	}
}

let currentService: DocumentService | null = null;

/**
 * The one instance of the service the editor works through. The feature builds it with the client at
 * start (see create-document-feature); the collaboration managers and the node resolvers sit too deep
 * in the call chain to be handed it, so they read it here. A test substitutes the whole service.
 */
export function getDocumentService(): DocumentService
{
	if (currentService === null)
	{
		// The client is read on every call, not captured once: the module client is substituted at
		// application start (and by tests), and a service built before that substitution would keep
		// talking through the client that is no longer current.
		currentService = new DocumentService({ run: (action, data) => getNoteClient().run(action, data) });
	}

	return currentService;
}

export function setDocumentService(service: DocumentService): void
{
	currentService = service;
}

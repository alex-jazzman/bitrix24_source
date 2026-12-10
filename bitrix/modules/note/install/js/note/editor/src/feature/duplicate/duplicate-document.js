import { Type } from 'main.core';

import { getDocumentService } from '../../application/document-service';
import { waitForUploadsSettled } from './wait-for-uploads-settled';
import { cleanDuplicateJson, collectDuplicateAssets, rewriteDuplicateJson } from './duplicate-content';
import { buildDuplicateGenesis } from './build-duplicate-genesis';
import { duplicateGenesisRegistry } from './duplicate-genesis-registry';

export type DuplicateGenesisOutcome = 'applied' | 'taken' | 'refused' | 'failed';

type DuplicateDocumentParams = {
	documentId: number,
	editor: Object | null,
	provider: Object | null,
	nonCollaborativeHint: boolean,
	service?: Object,
	isCurrent?: () => boolean,
	signal?: AbortSignal | null,
	onCreated?: ((doc: Object) => void) | null,
	onGenesisDone?: ((doc: Object) => void) | null,
	onSettled?: ((error: Error | null) => void) | null,
};

// The callbacks belong to a page that may be gone by the time they run; one of them failing must not
// cost the copy its genesis.
function callSafely(callback: Function | null | void, ...args: Array<mixed>): void
{
	if (!Type.isFunction(callback))
	{
		return;
	}

	try
	{
		callback(...args);
	}
	catch (error)
	{
		console.error('note.editor: a duplicate callback failed', error);
	}
}

// The snapshot is taken from what this session can vouch for. A live provider vouches once its journal
// is settled; a document that has no collaborative editing and will not get it in this tab is taken as
// the editor holds it. Anything in between - a provider not up yet, gone, or refusing - is not a
// snapshot at all.
export async function resolveSnapshotMode(
	provider: Object | null,
	nonCollaborativeHint: boolean,
): Promise<'collaborative' | 'editor'>
{
	if (provider)
	{
		const readiness = await provider.prepareSnapshot();
		if (readiness?.ok === true)
		{
			return 'collaborative';
		}

		throw new Error('duplicate:not-ready');
	}

	if (nonCollaborativeHint === true)
	{
		return 'editor';
	}

	throw new Error('duplicate:not-ready');
}

export async function writeGenesis(service: Object, json: Object, doc: Object): Promise<DuplicateGenesisOutcome>
{
	try
	{
		const yjsState = buildDuplicateGenesis(rewriteDuplicateJson(json, doc.files, doc.skipped));
		const response = await service.saveYjsState({
			documentId: doc.id,
			yjsState,
			expectedMarkdownChecksum: doc.markdownChecksum,
		});
		if (response?.applied === false)
		{
			// Somebody reached the copy first: its own state stands, and the JSON of this snapshot is not
			// merged into it.
			return Type.isStringFilled(response?.yjsState) ? 'taken' : 'refused';
		}

		return 'applied';
	}
	catch
	{
		// The copy exists and opens from its markdown; the provider of whoever opens it writes a genesis
		// of its own. Nothing to tell the user.
		return 'failed';
	}
}

export type DuplicateSnapshot = {
	json: Object,
	markdown: string,
	fileIds: number[],
	diskObjectIds: number[],
	snapshotMode: 'collaborative' | 'editor',
};

/**
 * The text of the article as a copy takes it - the same for a duplicate and for a template saved from
 * the article: uploads settled first, then the mode the session can vouch for, then one synchronous read.
 */
export async function takeDuplicateSnapshot({
	editor,
	provider = null,
	nonCollaborativeHint = false,
	throwIfCancelled = () => {},
	signal = null,
}: {
	editor: Object,
	provider?: Object | null,
	nonCollaborativeHint?: boolean,
	throwIfCancelled?: () => void,
	signal?: AbortSignal | null,
}): Promise<DuplicateSnapshot>
{
	throwIfCancelled();
	await waitForUploadsSettled(editor, { signal });
	throwIfCancelled();

	const snapshotMode = await resolveSnapshotMode(provider, nonCollaborativeHint);
	throwIfCancelled();

	// Read in one go, with no await in between: this is the snapshot, and the text may move on the
	// next tick.
	const json = cleanDuplicateJson(editor.getJSON());
	const markdown = editor.markdown.serialize(json);
	const { fileIds, diskObjectIds } = collectDuplicateAssets(json);

	return { json, markdown, fileIds, diskObjectIds, snapshotMode };
}

/**
 * Makes a copy of the article open in the editor. Until the request is sent the scenario can be called
 * off (`signal`, `isCurrent`); once the server has answered, the copy exists and its genesis runs to the
 * end whatever happens to the page. `onSettled` reports the request - with the error that stopped the
 * scenario before a copy was made, or with null - `onCreated` the new row, `onGenesisDone` the moment
 * the copy can be opened.
 */
export async function duplicateDocument({
	documentId,
	editor,
	provider = null,
	nonCollaborativeHint = false,
	service = getDocumentService(),
	isCurrent = () => true,
	signal = null,
	onCreated = null,
	onGenesisDone = null,
	onSettled = null,
}: DuplicateDocumentParams): Promise<{ doc: Object, genesis: DuplicateGenesisOutcome }>
{
	const throwIfCancelled = () => {
		if (signal?.aborted || !isCurrent())
		{
			throw new Error('duplicate:aborted');
		}
	};

	let doc = null;
	let json = null;
	try
	{
		if (!editor)
		{
			throw new Error('duplicate:not-ready');
		}

		const snapshot = await takeDuplicateSnapshot({
			editor,
			provider,
			nonCollaborativeHint,
			throwIfCancelled,
			signal,
		});
		json = snapshot.json;
		const { markdown, fileIds, diskObjectIds, snapshotMode } = snapshot;

		doc = await service.duplicate({
			documentId: Number(documentId),
			markdown,
			fileIds,
			diskObjectIds,
			snapshotMode,
		});
	}
	catch (error)
	{
		callSafely(onSettled, error);

		throw error;
	}

	callSafely(onSettled, null);

	let startGenesis = null;
	const genesis = new Promise((resolve) => {
		startGenesis = resolve;
	}).then(async () => {
		try
		{
			return await writeGenesis(service, json, doc);
		}
		finally
		{
			callSafely(onGenesisDone, doc);
		}
	});
	// Tracked before the row appears: a click on it has to find the genesis it waits for.
	duplicateGenesisRegistry.track(doc.id, genesis);
	callSafely(onCreated, doc);
	startGenesis();

	return { doc, genesis: await genesis };
}

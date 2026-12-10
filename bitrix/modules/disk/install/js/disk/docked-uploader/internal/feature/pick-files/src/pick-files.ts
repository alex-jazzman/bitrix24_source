import {
	captureDrop,
	captureFileList,
	type DropCapture,
	type FsDirectoryEntry,
	type FsEntry,
	type FsFileEntry,
	type WalkedFile,
	walkFolder,
} from 'disk.docked-uploader.internal.lib.directory-walk';
import {
	BATCH_CEILING,
	createRowCount,
	Enqueue,
	type EnqueueContext,
	type PickedFile,
	type PickedFolder,
	type PickedTop,
} from 'disk.docked-uploader.internal.feature.enqueue';
import { UploadTransport } from 'disk.docked-uploader.internal.feature.upload-transport';
import { Ownership } from 'disk.docked-uploader.internal.feature.ownership';
import { BizProcGate, bizProcScenario, type OpenBizProcDrawer } from 'disk.docked-uploader.internal.feature.bizproc-gate';
import { isIgnoredFileName } from 'disk.docked-uploader.internal.const.transport';
import { ConflictPolicy, type ConflictPolicyValue } from 'disk.docked-uploader.internal.const.conflict-policy';
import { useQueueStore } from 'disk.docked-uploader.internal.model';

/**
 * Injected folder-conflict policy choice (AC-071): `choice` resolves the policy to apply
 * to every folder of this enqueue, or null when the user declines and nothing is queued.
 * `close` calls the open dialog off from the outside, which declines through `choice`.
 */
export type ConflictPolicyRequest = {
	choice: Promise<ConflictPolicyValue | null>;
	close: () => void;
};

export type AskConflictPolicy = (folderNames: string[]) => ConflictPolicyRequest;

/**
 * Everything between the pick and the `create` request - the traversal and the policy
 * dialog - is a pending enqueue: nothing exists server-side yet, so closing the widget
 * calls it off without a trace. Several picks can be pending at once (a second drop lands
 * while the first is still being walked), hence a set and not a single slot.
 */
type PendingEnqueue = {
	isCancelled: () => boolean;
	// Keeps the handle of the dialog that is up right now, so a cancel can close it.
	holdDialog: (close: (() => void) | null) => void;
	cancel: () => void;
	// The analyzing rows this pick owns (AC-013). The store slot is shared by every
	// pending pick, so a pick only ever puts up and takes back its own names.
	analyzingFolders: () => string[];
	showAnalyzing: (names: string[]) => void;
	releaseAnalyzing: () => void;
};

const pendingEnqueues: Set<PendingEnqueue> = new Set();

// The store holds one flat list of analyzing rows, so it is rewritten from every pending
// pick at once: the names of a pick that ended go, those of a pick still walking stay.
function publishAnalyzing(): void
{
	const names: string[] = [];
	pendingEnqueues.forEach((pending) => {
		names.push(...pending.analyzingFolders());
	});

	useQueueStore().setAnalyzingFolders(names);
}

function beginEnqueue(): PendingEnqueue
{
	let cancelled = false;
	let closeDialog: (() => void) | null = null;
	let analyzing: string[] = [];

	const releaseAnalyzing = (): void => {
		if (analyzing.length === 0)
		{
			return;
		}

		analyzing = [];
		publishAnalyzing();
	};

	const pending: PendingEnqueue = {
		isCancelled: () => cancelled,
		holdDialog: (close) => {
			closeDialog = close;
		},
		cancel: () => {
			cancelled = true;
			closeDialog?.();
			closeDialog = null;
			releaseAnalyzing();
		},
		analyzingFolders: () => analyzing,
		showAnalyzing: (names) => {
			analyzing = [...names];
			publishAnalyzing();
		},
		releaseAnalyzing,
	};
	pendingEnqueues.add(pending);

	return pending;
}

type WebkitFile = File & { webkitRelativePath?: string };

function entryToFile(entry: FsFileEntry): Promise<File>
{
	return new Promise((resolve, reject) => {
		entry.file(resolve, reject);
	});
}

// Fallback for a browser without the entry API: only the flat files of the transfer
// are recoverable there, folders are lost with no way to walk them.
function transferFiles(files: File[]): PickedFile[]
{
	return files.map((file): PickedFile => ({ kind: 'file', file }));
}

// Files of an <input> selection. webkitdirectory selections carry webkitRelativePath
// (root name included, matching ALG-F1); those are grouped back into folders.
function fromFiles(files: File[]): PickedTop[]
{
	const flat: PickedFile[] = [];
	const folders: Map<string, WalkedFile[]> = new Map();

	files.forEach((file) => {
		if (isIgnoredFileName(file.name))
		{
			return;
		}

		const relativePath = (file as WebkitFile).webkitRelativePath ?? '';
		if (relativePath.includes('/'))
		{
			const rootName = relativePath.split('/')[0];
			const list = folders.get(rootName) ?? [];
			list.push({ file, relativePath: relativePath.normalize('NFC') });
			folders.set(rootName, list);

			return;
		}

		flat.push({ kind: 'file', file });
	});

	// A `webkitdirectory` selection only ever lists FILES, so an empty sub-folder of it is
	// invisible here - unlike the drop path, there is nothing to recover.
	const folderPicks: PickedFolder[] = [...folders.entries()].map(([name, folderFiles]) => ({
		kind: 'folder', name: name.normalize('NFC'), files: folderFiles, directories: [],
	}));

	return [...flat, ...folderPicks];
}

// Ask-and-create step of the chain, run inside an already open pending enqueue: the
// policy dialog (AC-071) and then `create` itself, which ends the cancellable window.
async function createFromPicks(
	picks: PickedTop[],
	context: EnqueueContext,
	askConflictPolicy: AskConflictPolicy,
	openBizProcDrawer: OpenBizProcDrawer | undefined,
	pending: PendingEnqueue,
): Promise<string | null>
{
	// Closed while the traversal ran: nothing is asked and nothing is created.
	if (pending.isCancelled())
	{
		return null;
	}

	// Only ignored OS files (.DS_Store & co.) were picked: they are filtered out before
	// this point, so nothing is left to upload. That is a silent no-op, not the empty-batch
	// error a real submit raises further down; surfacing an error modal here would be noise.
	if (picks.length === 0)
	{
		return null;
	}

	// Above the ceiling one create can carry, so the whole pick is refused. Drawn HERE,
	// ahead of the policy dialog: asking the user how to resolve conflicts and then turning
	// their whole gesture down would spend an answer on nothing. The analyzing rows go with
	// it - the pick is over, and nothing of it may be left showing.
	if (createRowCount(picks) > BATCH_CEILING)
	{
		pending.releaseAnalyzing();

		return 'DISK_DOCKED_LIMIT_BATCH';
	}

	const folderNames = picks
		.filter((pick): pick is PickedFolder => pick.kind === 'folder')
		.map((folder) => folder.name);

	let conflictPolicy: ConflictPolicyValue = ConflictPolicy.Skip;
	if (folderNames.length > 0)
	{
		const request = askConflictPolicy(folderNames);
		pending.holdDialog(request.close);
		const chosen = await request.choice;
		pending.holdDialog(null);
		// The rows of the traversal step aside exactly here: they stay up through the
		// dialog (the widget must not blink out while the user chooses) and give way
		// either to the optimistic rows of `create` or to nothing at all. Only this
		// pick's own rows go - a pick walking beside it keeps showing.
		pending.releaseAnalyzing();
		// A choice that lands together with the close loses to it: the last thing the user
		// did was close the widget.
		if (chosen === null || pending.isCancelled())
		{
			return null;
		}

		conflictPolicy = chosen;
	}

	const [error, result] = await Enqueue.execute(picks, context, conflictPolicy);
	if (error !== null || result === null)
	{
		return error ? error.code : 'DISK_DOCKED_UNKNOWN';
	}

	// Blocking BizProc parameter collection before the commit (P3.T4/P8.T4, AC-050/096): the
	// queue exists, but the transport must not start until the required autostart parameters
	// are in force. Declining is not an error and fails nothing: the queue simply stays in
	// waiting with the button available, and the gate holds the wait for its pair alone -
	// queues whose sets are ready are already transferring and are not touched. Skipped when
	// no drawer is injected (bizproc is optional; the drawer is wired by the application).
	if (openBizProcDrawer !== undefined)
	{
		// The wait below may outlive the page. An ownerless pending row is what a restore
		// treats as the live tail of a neighbour's queue and never hands back, so the rows are
		// this tab's first: kept alive by its heartbeat, released on pagehide as needing the
		// file again. Ownership only - nothing is marked in flight.
		await Ownership.acquireForTransferBatch(result.uploadableItems, 0);

		// The target of this very enqueue: the folder its elements are stamped with, which is
		// what the server authorizes the parameter calls by. A context naming none is the
		// user's own upload folder, and the server falls back to their storage root.
		const outcome = await BizProcGate.ensureCollected(
			context.storageId,
			bizProcScenario(),
			openBizProcDrawer,
			{ targetFolderId: context.folderId },
		);
		if (outcome === 'cancelled')
		{
			return null;
		}
	}

	UploadTransport.upload(result.uploadableItems);

	return null;
}

/**
 * File/folder selection use-case (P2.T1) and the public entry of the P2 chain
 * (pick-files -> enqueue -> upload-transport). Sources: an `<input>` FileList (flat
 * or `webkitdirectory`) and a drag&drop DataTransfer (`webkitGetAsEntry`). A lone
 * file becomes a flat element; a folder is traversed path-preserving (ALG-F1) so its
 * structure survives - the legacy get-files-in-directory helper loses it.
 *
 * Both sources come in two entries: one taking the live browser object (snapshotted right
 * here) and one taking an already taken snapshot, for a caller that has to await something
 * between the gesture and the chain.
 */
export class PickFiles
{
	// Live FileList from an <input>: snapshotted, then parsed like any other selection.
	static fromFileList(fileList: FileList): PickedTop[]
	{
		return fromFiles(captureFileList(fileList));
	}

	// Entries of a drop, for a caller that has the live DataTransfer at hand. Empty when
	// the browser has no entry API.
	static readEntries(dataTransfer: DataTransfer): FsEntry[]
	{
		return captureDrop(dataTransfer).entries;
	}

	// Traversal step (ALG-F1): each directory entry becomes a folder pick carrying its
	// whole path-preserving content, each file entry a flat one.
	static async fromEntries(entries: FsEntry[]): Promise<PickedTop[]>
	{
		const picks: PickedTop[] = [];
		// ONE value on both roles, not two calls of the same helper: what the walk counts against
		// the ceiling and what the pick keeps have to be the same rule. This is the seam whose
		// drift once queued a folder minus its tail, and a shared constant is what keeps it shut.
		const countsTowardLimit = (name: string): boolean => !isIgnoredFileName(name);
		// Rows this gesture would put in one create. Once it is past the ceiling the gesture is
		// refused whole ({@see createFromPicks}), so what is left of it is not walked at all -
		// and the folder that took it past the ceiling stopped one file over it.
		let rows = 0;
		for (const entry of entries)
		{
			if (rows > BATCH_CEILING)
			{
				break;
			}

			if (entry.isDirectory)
			{
				// The bound is given the very predicate the filter below uses, so the count that
				// stops the walk and the count that meets the ceiling can never drift apart.
				// eslint-disable-next-line no-await-in-loop
				const walked = await walkFolder(
					entry as FsDirectoryEntry,
					Math.max(0, BATCH_CEILING - rows),
					countsTowardLimit,
				);
				const folder: PickedFolder = {
					kind: 'folder',
					name: entry.name.normalize('NFC'),
					// The OS bookkeeping files a folder drags along are dropped here: the
					// transport refuses them, so queueing them would only add elements that
					// can never finish. The directories they sit in are kept regardless.
					files: walked.files.filter((walkedFile) => countsTowardLimit(walkedFile.file.name)),
					directories: walked.directories,
				};
				picks.push(folder);
				rows += createRowCount([folder]);
			}
			else if (entry.isFile)
			{
				if (isIgnoredFileName(entry.name))
				{
					continue;
				}

				// eslint-disable-next-line no-await-in-loop
				picks.push({ kind: 'file', file: await entryToFile(entry as FsFileEntry) });
				rows += 1;
			}
		}

		return picks;
	}

	// Ties the chain: enqueue the picks, then start the transport for the uploadable
	// items. On a request-level enqueue failure the optimistic elements are already
	// rolled back inside enqueue; the domain error code is returned to the caller.
	//
	// A batch holding at least one folder first asks for the conflict policy (AC-071) -
	// once, before anything is created, so declining leaves the store untouched and is
	// not an error for the caller. The traversal is already done at this point; asking
	// here does not repeat it.
	static async enqueue(
		picks: PickedTop[],
		context: EnqueueContext,
		askConflictPolicy: AskConflictPolicy,
		openBizProcDrawer?: OpenBizProcDrawer,
	): Promise<string | null>
	{
		const pending = beginEnqueue();
		try
		{
			return await createFromPicks(picks, context, askConflictPolicy, openBizProcDrawer, pending);
		}
		finally
		{
			pendingEnqueues.delete(pending);
		}
	}

	/**
	 * Calls off every enqueue that has not created anything yet (P3, close-widget): while
	 * a folder is being walked or the policy dialog is up, closing the widget means "do not
	 * queue this". The open dialog is closed - its promise declines through the same path
	 * as the user's own decline - and the transient rows go with it. Not an error: the user
	 * called their own pick off.
	 */
	static cancelPending(): void
	{
		pendingEnqueues.forEach((pending) => pending.cancel());
	}

	/**
	 * Selection entry taking an already captured snapshot (P17.T1): the File objects
	 * outlive the change event that produced them, so the caller is free to await
	 * anything - a lazy bundle load - between the gesture and this call.
	 */
	static async handleFiles(
		files: File[],
		context: EnqueueContext,
		askConflictPolicy: AskConflictPolicy,
		openBizProcDrawer?: OpenBizProcDrawer,
	): Promise<string | null>
	{
		return this.enqueue(fromFiles(files), context, askConflictPolicy, openBizProcDrawer);
	}

	static async handleInput(
		fileList: FileList,
		context: EnqueueContext,
		askConflictPolicy: AskConflictPolicy,
		openBizProcDrawer?: OpenBizProcDrawer,
	): Promise<string | null>
	{
		return this.handleFiles(captureFileList(fileList), context, askConflictPolicy, openBizProcDrawer);
	}

	/**
	 * Drop entry taking an already captured snapshot (P17.T1). A dropped folder gets its
	 * row as soon as it lands (AC-013): walking it is local work that runs before `create`,
	 * so until the traversal is over there is no element to show and the widget would stay
	 * empty. The state is transient and lives only in this tab - a reload during it leaves
	 * nothing behind.
	 */
	static async handleCapture(
		capture: DropCapture,
		context: EnqueueContext,
		askConflictPolicy: AskConflictPolicy,
		openBizProcDrawer?: OpenBizProcDrawer,
	): Promise<string | null>
	{
		const { entries, files } = capture;
		// The window opens before the traversal: it is the longest part of a folder pick
		// and the whole time the widget shows nothing but the row being analyzed.
		const pending = beginEnqueue();
		pending.showAnalyzing(
			entries
				.filter((entry) => entry.isDirectory)
				.map((entry) => entry.name.normalize('NFC')),
		);

		try
		{
			const picks = entries.length > 0 ? await this.fromEntries(entries) : transferFiles(files);

			return await createFromPicks(picks, context, askConflictPolicy, openBizProcDrawer, pending);
		}
		finally
		{
			pendingEnqueues.delete(pending);
			// enqueue has already released them; this covers a traversal that threw.
			pending.releaseAnalyzing();
		}
	}

	static async handleDrop(
		dataTransfer: DataTransfer,
		context: EnqueueContext,
		askConflictPolicy: AskConflictPolicy,
		openBizProcDrawer?: OpenBizProcDrawer,
	): Promise<string | null>
	{
		return this.handleCapture(captureDrop(dataTransfer), context, askConflictPolicy, openBizProcDrawer);
	}
}

import {
	type FsDirectoryEntry,
	type FsDirectoryHandle,
	type FsDirectoryReader,
	type FsEntry,
	type FsFileEntry,
	type FsFileHandle,
	type WalkedFolder,
} from './types';

// NFC normalization keeps diacritics consistent (parity LBS section 2 U1): a decomposed
// "e + combining acute" and a precomposed "e-acute" must yield the same relative path.
function normalizeName(name: string): string
{
	return name.normalize('NFC');
}

function readBatch(reader: FsDirectoryReader): Promise<FsEntry[]>
{
	return new Promise((resolve, reject) => {
		reader.readEntries(resolve, reject);
	});
}

// readEntries returns the directory in batches and signals the end with an empty
// batch - a single call is not guaranteed to return every child.
async function readAllEntries(reader: FsDirectoryReader): Promise<FsEntry[]>
{
	const all: FsEntry[] = [];
	let batch = await readBatch(reader);
	while (batch.length > 0)
	{
		all.push(...batch);
		batch = await readBatch(reader);
	}

	return all;
}

/**
 * A walk given no limit reads the whole tree, as every walk did before the bound existed.
 */
const NO_FILE_LIMIT = Number.POSITIVE_INFINITY;

/**
 * Which files the bound counts, when the caller names no rule of its own: all of them.
 */
const COUNTS_EVERY_FILE = (): boolean => true;

/**
 * The running count of what the bound measures, the limit it is measured against, and the rule
 * that decides which files are counted at all.
 *
 * The rule comes FROM THE CALLER and is not the walk's to know. The bound serves a ceiling on
 * the caller's gesture, that ceiling is measured in the rows the gesture would create, and only
 * the caller knows which of the files it walked will become one: it is the caller that drops
 * the OS bookkeeping files a folder drags along, so it is the caller that must say they do not
 * count. Deciding it here would make the walk agree with one caller by accident and leave the
 * two counts free to drift apart again - which is exactly how a folder over the ceiling was
 * once queued minus its tail. Passed in, the same predicate does both jobs and they cannot
 * disagree.
 *
 * Uncounted files are still WALKED and still reported; what a caller keeps is its own to decide.
 */
type WalkBudget = { fileLimit: number; counted: number; countsTowardLimit: (name: string) => boolean };

/**
 * Whether the walk has seen enough. It stops ONE file past its limit rather than at it, so
 * the caller can tell a tree that exactly fills the bound from one that overruns it - the
 * difference between a gesture that is queued and a gesture that is refused.
 */
function isOverLimit(budget: WalkBudget): boolean
{
	return budget.counted > budget.fileLimit;
}

// One walked file recorded, and counted only if it is the kind the bound measures.
function keepFile(walked: WalkedFolder, budget: WalkBudget, file: File, relativePath: string): void
{
	walked.files.push({ file, relativePath });
	if (budget.countsTowardLimit(file.name))
	{
		budget.counted += 1;
	}
}

function entryToFile(entry: FsFileEntry): Promise<File>
{
	return new Promise((resolve, reject) => {
		entry.file(resolve, reject);
	});
}

async function walkDirectory(
	dirEntry: FsDirectoryEntry,
	basePath: string,
	walked: WalkedFolder,
	budget: WalkBudget,
): Promise<void>
{
	// The directory is part of the tree whether or not it holds a file: an empty one
	// produces no WalkedFile, so this is the only record of it.
	walked.directories.push(basePath);

	const entries = await readAllEntries(dirEntry.createReader());

	for (const entry of entries)
	{
		// Checked before the entry is touched, so neither a File is materialized nor a
		// sub-tree is descended into once the answer is already decided. The unwalked rest
		// of the tree is the whole point of the bound.
		if (isOverLimit(budget))
		{
			return;
		}

		// basePath is non-empty (>= the root name), so no leading slash appears.
		const path = `${basePath}/${normalizeName(entry.name)}`;
		if (entry.isFile)
		{
			keepFile(walked, budget, await entryToFile(entry as FsFileEntry), path);
		}
		else if (entry.isDirectory)
		{
			await walkDirectory(entry as FsDirectoryEntry, path, walked, budget);
		}
	}
}

/**
 * ALG-F1 (NORMATIVE): path-preserving traversal of a dropped folder.
 *
 * The base path is seeded with the ROOT NAME (not ""), so the root is kept and no
 * leading slash appears - walking `a/b/c.txt` yields relativePath `a/b/c.txt`. The
 * server (API-04) builds the tree from these relative paths under rootFolderId, so
 * the root must be part of the path. Unlike the legacy get-files-in-directory helper
 * (which drops relative paths), the mechanics are the same but the path is preserved.
 *
 * Directories are reported alongside the files: a folder whose sub-tree holds no file
 * at all is a legitimate upload and must reach API-04 too, and only this list carries
 * it (the files are the sole source of paths otherwise).
 *
 * `fileLimit` stops the traversal one file past the bound the caller can still queue, so a
 * pick that is going to be refused wholesale is not walked to its end first, and
 * `countsTowardLimit` says which files that bound counts {@see WalkBudget}. Left out, the whole
 * tree is read and every file counts.
 */
export async function walkFolder(
	rootEntry: FsDirectoryEntry,
	fileLimit: number = NO_FILE_LIMIT,
	countsTowardLimit: (name: string) => boolean = COUNTS_EVERY_FILE,
): Promise<WalkedFolder>
{
	const walked: WalkedFolder = { files: [], directories: [] };
	const budget: WalkBudget = { fileLimit, counted: 0, countsTowardLimit };
	await walkDirectory(rootEntry, normalizeName(rootEntry.name), walked, budget);

	return walked;
}

async function walkHandle(
	dirHandle: FsDirectoryHandle,
	basePath: string,
	walked: WalkedFolder,
	budget: WalkBudget,
): Promise<void>
{
	walked.directories.push(basePath);

	for await (const handle of dirHandle.values())
	{
		if (isOverLimit(budget))
		{
			return;
		}

		const path = `${basePath}/${normalizeName(handle.name)}`;
		if (handle.kind === 'file')
		{
			keepFile(walked, budget, await (handle as FsFileHandle).getFile(), path);
		}
		else if (handle.kind === 'directory')
		{
			await walkHandle(handle as FsDirectoryHandle, path, walked, budget);
		}
	}
}

/**
 * ALG-F1 over a File System Access directory handle - what showDirectoryPicker answers,
 * where the entry API above answers a drop. The contract is the same one: the base path
 * is seeded with the ROOT NAME, so a relativePath keeps the root and carries no leading
 * slash, the directories are reported beside the files, and `fileLimit` with
 * `countsTowardLimit` bounds the traversal the same way.
 */
export async function walkDirectoryHandle(
	rootHandle: FsDirectoryHandle,
	fileLimit: number = NO_FILE_LIMIT,
	countsTowardLimit: (name: string) => boolean = COUNTS_EVERY_FILE,
): Promise<WalkedFolder>
{
	const walked: WalkedFolder = { files: [], directories: [] };
	const budget: WalkBudget = { fileLimit, counted: 0, countsTowardLimit };
	await walkHandle(rootHandle, normalizeName(rootHandle.name), walked, budget);

	return walked;
}

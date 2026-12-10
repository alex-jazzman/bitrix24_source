/**
 * Uploads of the web uploader running on this page, keyed by the token of their tile.
 *
 * The tile of the web uploader is inserted before a file is chosen and its attributes stay the same
 * whether a file is uploading, the upload failed or nothing was chosen at all: only the uploader of the
 * tile knows. It is deliberately kept out of the node: the node lives in the collaborative model, and a
 * co-editor has no uploader of its own to wait for.
 *
 * A token is running while at least one tile holds it: a tile copied within the document carries the
 * token of its source.
 */

const ownersByToken: Map<string, Set<Object>> = new Map();
const listeners: Set<() => void> = new Set();

function notify(): void
{
	[...listeners].forEach((listener) => listener());
}

export function markWebUploadStarted(token: ?string, owner: Object): void
{
	if (!token)
	{
		return;
	}

	const owners = ownersByToken.get(token) ?? new Set();
	if (owners.has(owner))
	{
		return;
	}

	owners.add(owner);
	ownersByToken.set(token, owners);
	notify();
}

export function markWebUploadFinished(token: ?string, owner: Object): void
{
	const owners = token ? ownersByToken.get(token) : null;
	if (!owners?.delete(owner))
	{
		return;
	}

	if (owners.size === 0)
	{
		ownersByToken.delete(token);
	}

	notify();
}

export function isWebUploadRunning(token: ?string): boolean
{
	return Boolean(token) && ownersByToken.has(token);
}

/**
 * Called whenever an upload starts or finishes.
 *
 * @return {function} unsubscribe
 */
export function onWebUploadsChange(listener: () => void): () => void
{
	listeners.add(listener);

	return () => {
		listeners.delete(listener);
	};
}

// A file chosen before its tile existed (the "+" of the phone): the tile takes it on creation, within the
// insertion that makes it; what no tile took is dropped right after (see insertUploadAssetNode).
const pendingFiles: Map<string, File> = new Map();

export function createUploadToken(): string
{
	return `upload-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function stagePendingWebFile(token: ?string, file: File): void
{
	if (token)
	{
		pendingFiles.set(token, file);
	}
}

export function takePendingWebFile(token: ?string): ?File
{
	const file = token ? pendingFiles.get(token) : null;
	if (file)
	{
		pendingFiles.delete(token);
	}

	return file ?? null;
}

// Why a tile made for a file has no file (a page of Disk over the limit or not read): said by the tile, in this tab.
const pendingErrors: Map<string, string> = new Map();

export function stagePendingWebError(token: ?string, message: string): void
{
	if (token && message)
	{
		pendingErrors.set(token, message);
	}
}

export function takePendingWebError(token: ?string): string
{
	const message = token ? pendingErrors.get(token) : '';
	if (token)
	{
		pendingErrors.delete(token);
	}

	return message ?? '';
}

// The step of the history that put a tile in (a page pasted or dropped): its upload, once done, joins that step.
// The step is kept for its editor: one whose tile went away before the upload ended is forgotten with the editor.
const insertSteps: Map<string, { step: Object, owner: Object }> = new Map();

export function rememberInsertStep(token: ?string, step: Object, owner: Object): void
{
	if (token && step)
	{
		insertSteps.set(token, { step, owner });
	}
}

export function takeInsertStep(token: ?string): ?Object
{
	const entry = token ? insertSteps.get(token) : null;
	if (token)
	{
		insertSteps.delete(token);
	}

	return entry?.step ?? null;
}

export function forgetInsertSteps(owner: Object): void
{
	for (const [token, entry] of insertSteps)
	{
		if (entry.owner === owner)
		{
			insertSteps.delete(token);
		}
	}
}

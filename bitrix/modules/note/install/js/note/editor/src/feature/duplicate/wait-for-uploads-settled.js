import { Event } from 'main.core';
import { isWebUploadRunning, onWebUploadsChange } from '../../services/web-upload-registry';

const FILE_NODE_TYPES = new Set(['imageAttachment', 'fileAttachment', 'video']);
const NATIVE_UPLOAD_IN_PROGRESS_STATUSES = new Set(['pending', 'uploading']);

const DEFAULT_TIMEOUT_MS = 120_000;

// An upload still in the air is either a tile whose upload runs or a pasted file node that waits for its id.
// Neither has a file the copy could carry yet. A tile of the web uploader keeps the status it was inserted
// with whatever happens, so only its uploader tells a running upload from an empty or a failed one; those
// are not waited for, and the copy drops them.
function isUploadInProgress(node: ?Object): boolean
{
	if (!node)
	{
		return false;
	}

	if (node.type.name === 'uploadAsset')
	{
		return node.attrs.uploadMode === 'native'
			? NATIVE_UPLOAD_IN_PROGRESS_STATUSES.has(node.attrs.status)
			: isWebUploadRunning(node.attrs.uploadToken)
		;
	}

	return FILE_NODE_TYPES.has(node.type.name) && node.attrs.uploadStatus === 'pending';
}

// Position of the first upload in progress, or -1 when there is none.
function findUploadInProgress(doc: Object): number
{
	let found = -1;
	doc.descendants((node, pos) => {
		if (found !== -1)
		{
			return false;
		}

		if (isUploadInProgress(node))
		{
			found = pos;
		}

		return found === -1;
	});

	return found;
}

// While the upload found last time is still where the transactions moved it, nothing has settled: typing in
// the original during the wait costs a lookup, not a walk over the whole document.
function findUploadAfter(doc: Object, transactions: Array<Object>, lastFound: number): number
{
	let pos = lastFound;
	for (const transaction of transactions)
	{
		const mapped = transaction?.mapping?.mapResult(pos);
		if (!mapped || mapped.deleted)
		{
			return findUploadInProgress(doc);
		}

		pos = mapped.pos;
	}

	if (transactions.length > 0 && pos < doc.content.size && isUploadInProgress(doc.nodeAt(pos)))
	{
		return pos;
	}

	return findUploadInProgress(doc);
}

/**
 * Resolves once no upload is running in the editor. The copy of an article is taken after the files
 * being uploaded have landed: an upload placeholder has nothing to copy, and the copy would lose it.
 * Every outcome - settled, timed out, aborted - takes the listeners with it.
 */
export async function waitForUploadsSettled(
	editor: Object,
	{ timeoutMs = DEFAULT_TIMEOUT_MS, signal = null }: { timeoutMs?: number, signal?: AbortSignal | null } = {},
): Promise<void>
{
	if (signal?.aborted)
	{
		throw new Error('duplicate:aborted');
	}

	let lastFound = findUploadInProgress(editor.state.doc);
	if (lastFound === -1)
	{
		return;
	}

	await new Promise((resolve, reject) => {
		let timer = null;
		let onUpdate = null;
		let onAbort = null;
		let unsubscribeUploads = null;

		const finish = (error: Error | null) => {
			clearTimeout(timer);
			editor.off('update', onUpdate);
			unsubscribeUploads();
			if (signal)
			{
				Event.unbind(signal, 'abort', onAbort);
			}

			if (error)
			{
				reject(error);

				return;
			}

			resolve();
		};

		onUpdate = ({ transaction = null, appendedTransactions = [] } = {}) => {
			const transactions = transaction ? [transaction, ...appendedTransactions] : [];
			lastFound = findUploadAfter(editor.state.doc, transactions, lastFound);
			if (lastFound === -1)
			{
				finish(null);
			}
		};
		onAbort = () => finish(new Error('duplicate:aborted'));

		editor.on('update', onUpdate);
		// A failed upload leaves the document as it was: no update comes, only the uploader says it is over.
		unsubscribeUploads = onWebUploadsChange(() => {
			lastFound = findUploadInProgress(editor.state.doc);
			if (lastFound === -1)
			{
				finish(null);
			}
		});
		if (signal)
		{
			Event.bind(signal, 'abort', onAbort);
		}
		timer = setTimeout(() => finish(new Error('duplicate:uploads-timeout')), timeoutMs);
	});
}

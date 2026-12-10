import { isRestoreDirtyWindowError } from 'note.ui.document-history';

/**
 * How long the result of a restore waits for the push that reports it.
 *
 * The answer of the action says whether a push was sent at all; this bounds the wait for one that was
 * sent and got lost on the way. When it runs out, the document is read again: the restore is announced
 * only once its text is on screen.
 */
export const RESTORE_CONTENT_WAIT_MS = 10000;

/**
 * One restore, from the compaction before it to the single retry after it.
 *
 * The window of pending patches is compacted before every attempt, unconditionally: the command
 * refuses to run over a non-empty window, and compacting an empty one costs nothing. A patch that
 * lands in the gap between the compaction and the attempt is reported by the error CODE, not by the
 * status - an archived document answers with the same status - and it is the only failure worth a
 * second try. Exactly one: the race with a co-author can repeat, and a loop of retries would keep
 * the document moving under the reader instead of telling them.
 *
 * @return the answer of the action that went through: it says whether a push will report the result.
 */
export async function runRestoreAttempt({ compact, restore }: {
	compact: () => Promise<void>,
	restore: () => Promise<Object>,
}): Promise<Object>
{
	await compact();

	try
	{
		return await restore();
	}
	catch (error)
	{
		if (!isRestoreDirtyWindowError(error))
		{
			throw error;
		}

		await compact();

		return restore();
	}
}

/**
 * Whether a finished restore takes the reader out of the version they are looking at.
 *
 * It does not when they opened another one while it ran: that choice is later than the restore and
 * outlives it. Only the preview the restore was started from is closed by its own result.
 */
export function restoreLeavesPreview(restoredVersionId: number, previewVersionId: number): boolean
{
	const restored = Number(restoredVersionId);

	return restored > 0 && restored === Number(previewVersionId);
}

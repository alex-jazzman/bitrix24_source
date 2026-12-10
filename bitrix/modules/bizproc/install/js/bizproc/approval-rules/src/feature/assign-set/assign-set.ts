import { Backend } from '../../infrastructure/service/backend/backend';
import { notifyError } from '../../lib/notify/notify';

/**
 * Handing the own set to direct subordinates. Who the set may be handed to is decided by the server,
 * and the same subordination is checked again when a task of the subordinate is parsed: a hand-out
 * made today stops acting by itself once the employee leaves the head.
 *
 * Every call answers only whether the server wrote the change. The list itself is kept by the editor:
 * hand-outs made one after another answer in any order, and each of them is applied to the list as it
 * stands at the answer rather than to the list the head saw when they pressed.
 */

export async function loadAssignable(): Promise<number[]>
{
	try
	{
		return await Backend.getAssignable();
	}
	catch (error)
	{
		notifyError(error instanceof Error ? error.message : '');

		return [];
	}
}

/** A set that was never saved has no id to be handed out by, so the server is not asked at all. */
export async function assignTo(setId: number | null, userId: number): Promise<boolean>
{
	if (setId === null || userId <= 0)
	{
		return false;
	}

	try
	{
		await Backend.assign(setId, [userId]);

		return true;
	}
	catch (error)
	{
		notifyError(error instanceof Error ? error.message : '');

		return false;
	}
}

/**
 * Takes the set back from an employee. Subordination is not asked about here either: a hand-out that
 * lost it is exactly the one the head comes to remove.
 */
export async function unassignFrom(setId: number | null, userId: number): Promise<boolean>
{
	if (setId === null || userId <= 0)
	{
		return false;
	}

	try
	{
		await Backend.unassign(setId, [userId]);

		return true;
	}
	catch (error)
	{
		notifyError(error instanceof Error ? error.message : '');

		return false;
	}
}

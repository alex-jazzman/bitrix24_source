import { Type } from 'main.core';

import { TaskStatus } from 'tasks.v2.const';
import { type CheckListItemLink } from 'tasks.v2.model.check-list';

export const LinkChipState = Object.freeze({
	Overdue: 'overdue',
	NoAccess: 'no-access',
});

const knownStatuses = new Set(Object.values(TaskStatus));

/**
 * The statuses of a task work is still expected of. Only such a task can be late, and only such a task is told by
 * its deadline: for the rest the status is the whole answer.
 */
export const statusesExpectingWork = new Set([TaskStatus.Pending, TaskStatus.InProgress]);

/**
 * Both link.deadlineTs and nowTs are seconds.
 */
export function resolveLinkChipState(link: ?CheckListItemLink, nowTs: number): ?LinkChipState
{
	if (!link)
	{
		return null;
	}

	// An empty status on a live link is the whole sign of a closed access: the identifier of the derived task
	// reaches everyone who sees the checklist, its status only the one allowed to read the task.
	if (!Type.isStringFilled(link.status))
	{
		return LinkChipState.NoAccess;
	}

	const deadlineTs = link.deadlineTs ?? null;
	if (statusesExpectingWork.has(link.status) && deadlineTs !== null && deadlineTs < nowTs)
	{
		return LinkChipState.Overdue;
	}

	if (knownStatuses.has(link.status))
	{
		return link.status;
	}

	// A status outside the dictionary names no state the chip could show, so it shows none.
	return null;
}

import { Type } from 'main.core';

import { QueueAction } from 'disk.docked-uploader.internal.const.action';
import { QueueDisplayStatus } from 'disk.docked-uploader.internal.const.status';

import type { QueueView } from './types';

/**
 * What a queue puts into the single stack of attention blocks. The three status kinds are
 * read off the contract (queue displayStatus + quota classification + action tokens, never
 * a recomposition of them - DTO-01); the two parameter kinds come from the bizproc gate,
 * which publishes its queue sets into the store.
 */
export const QueueIssueKind = Object.freeze({
	QuotaTariff: 'quota_tariff',
	QuotaStorage: 'quota_storage',
	Error: 'error',
	BizProcFill: 'bizproc_fill',
	BizProcChange: 'bizproc_change',
});

export type QueueIssueKindValue = typeof QueueIssueKind[keyof typeof QueueIssueKind];

/** One block of the stack: what it is about and which queue it belongs to. */
export type QueueIssue = {
	key: string;
	kind: QueueIssueKindValue;
	queue: QueueView;
	// Position of the queue in the list, the caption falls back on when the destination
	// carries no names.
	position: number;
};

/** Queue sets the bizproc gate publishes; membership decides the parameter blocks. */
export type BizProcQueueSets = {
	// A file of the queue failed for missing autostart parameters (error_bizproc_params).
	needing: Set<string>;
	// The transfer is held back until a set is ready (a declined collection, a refused
	// restore - AC-051/096).
	waiting: Set<string>;
	// A set is in force for a pair of the queue (AC-078).
	active: Set<string>;
};

/**
 * A queue stopped for space, in either sense: the portal-wide cloud tariff limit raises the
 * stored stop, while a storage running out is DISPLAYED requires_action and told from an
 * ordinary decision-awaiting queue by the contract classification alone (the client composes
 * nothing). Both mean the same thing to the user.
 */
export function isQueueStoppedForSpace(queue: QueueView | null): boolean
{
	if (queue === null)
	{
		return false;
	}

	return queue.displayStatus === QueueDisplayStatus.StoppedByQuota
		|| (queue.displayStatus === QueueDisplayStatus.RequiresAction
			&& Type.isStringFilled(queue.quotaScenario));
}

/**
 * The status block the queue raises, if any. The scenario follows the PAIR "queue status +
 * quota classification", never the classification alone: `requires_action` reaches the client
 * both as the stored status of a queue stopped for space and as a display the server composed
 * over a working queue that merely holds elements awaiting a decision. Telling the second user
 * that the disk is full would be the same defect seen from the other side.
 */
export function queueStatusIssueKind(queue: QueueView | null): QueueIssueKindValue | null
{
	if (queue === null)
	{
		return null;
	}

	if (queue.displayStatus === QueueDisplayStatus.StoppedByQuota)
	{
		// quotaScenario is a contract safety net here, not a fork: the server raises this
		// status for the portal-wide cloud tariff limit alone (AC-064).
		return QueueIssueKind.QuotaTariff;
	}

	if (queue.displayStatus === QueueDisplayStatus.RequiresAction
		&& Type.isStringFilled(queue.quotaScenario))
	{
		return QueueIssueKind.QuotaStorage;
	}

	// A retriable failure surfaces the queue-level retry token (contract). A composed
	// `requires_action` falls through to here - it is an ordinary queue.
	if (queue.availableActions.includes(QueueAction.RetryFailed))
	{
		return QueueIssueKind.Error;
	}

	return null;
}

/**
 * Whether the queue is in a state its section paints in the alert accent - the same condition
 * that puts it into the stack of attention blocks. The section header and the stack must never
 * disagree about it, hence the single predicate.
 */
export function hasQueueProblem(queue: QueueView | null): boolean
{
	return queueStatusIssueKind(queue) !== null;
}

/**
 * Whether the queue is held back for a parameter set that is not ready: a file failed for
 * missing autostart parameters, or the pair has no checked set at all (AC-051/063/096).
 */
export function needsBizProcParams(queueId: string, needing: Set<string>, waiting: Set<string>): boolean
{
	return needing.has(queueId) || waiting.has(queueId);
}

/**
 * The blocks of the whole widget, in the order they are stacked (MD-10): queue by queue, and
 * within a queue the stop or the failure first - it is one click away from a way out - then
 * the process parameters. A queue can raise both.
 */
export function collectQueueIssues(queues: QueueView[], bizProc: BizProcQueueSets): QueueIssue[]
{
	const issues: QueueIssue[] = [];
	queues.forEach((queue: QueueView, position: number) => {
		const statusKind = queueStatusIssueKind(queue);
		if (statusKind !== null)
		{
			issues.push({ key: `${queue.queueId}:${statusKind}`, kind: statusKind, queue, position });
		}

		const bizProcKind = resolveBizProcIssueKind(queue.queueId, bizProc);
		if (bizProcKind !== null)
		{
			issues.push({ key: `${queue.queueId}:${bizProcKind}`, kind: bizProcKind, queue, position });
		}
	});

	return issues;
}

// Something missing outranks the offer to change what is already there: a queue that is both
// waiting and holding a set of another pair asks to fill in first.
function resolveBizProcIssueKind(queueId: string, bizProc: BizProcQueueSets): QueueIssueKindValue | null
{
	if (needsBizProcParams(queueId, bizProc.needing, bizProc.waiting))
	{
		return QueueIssueKind.BizProcFill;
	}

	return bizProc.active.has(queueId) ? QueueIssueKind.BizProcChange : null;
}

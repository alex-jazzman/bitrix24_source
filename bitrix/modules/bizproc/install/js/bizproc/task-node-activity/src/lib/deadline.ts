import { DEADLINE_MODE_DATE, DEADLINE_MODE_DURATION } from '../constants';
import { type TaskNodeDeadline, type TaskNodeDuration } from '../types';
import { createEmptyDuration, isFilledDuration } from './duration';

export function isDateDeadline(deadline: TaskNodeDeadline): boolean
{
	return deadline.mode === DEADLINE_MODE_DATE;
}

/** A deadline nothing was typed into: an interval from the moment the task is created is the usual one. */
export function createDeadline(): TaskNodeDeadline
{
	return {
		mode: DEADLINE_MODE_DURATION,
		duration: createEmptyDuration(),
		date: '',
	};
}

/**
 * Changes how the deadline is set. The other half is kept as it was: taking the choice back must not
 * lose what the author had typed before (only the half the mode names is saved).
 */
export function setDeadlineMode(deadline: TaskNodeDeadline, mode: string): TaskNodeDeadline
{
	if (mode !== DEADLINE_MODE_DURATION && mode !== DEADLINE_MODE_DATE)
	{
		return deadline;
	}

	return { ...deadline, mode };
}

export function setDeadlineDuration(
	deadline: TaskNodeDeadline,
	duration: TaskNodeDuration,
): TaskNodeDeadline
{
	return { ...deadline, duration };
}

export function setDeadlineDate(deadline: TaskNodeDeadline, date: string): TaskNodeDeadline
{
	return { ...deadline, date };
}

/**
 * Whether the deadline says anything at all. A task with the deadline on and nothing filled in is
 * refused by the save, so the constructor says it before the save does: an interval has to be a
 * positive one, and a date - any text, because a bizproc expression is a legitimate deadline too.
 */
export function isFilledDeadline(deadline: TaskNodeDeadline): boolean
{
	return isDateDeadline(deadline) ? deadline.date.trim() !== '' : isFilledDuration(deadline.duration);
}

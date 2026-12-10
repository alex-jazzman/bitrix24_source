import { OVERDUE_ACTION_AUTO_REJECT, OVERDUE_ACTION_REASSIGN } from '../constants';
import { type TaskNodeButton, type TaskNodeDeadline, type TaskNodeOverdueAction } from '../types';
import { createDeadline } from './deadline';

export function isReassignAction(action: TaskNodeOverdueAction): boolean
{
	return action.type === OVERDUE_ACTION_REASSIGN;
}

export function isAutoRejectAction(action: TaskNodeOverdueAction): boolean
{
	return action.type === OVERDUE_ACTION_AUTO_REJECT;
}

/** Nothing is chosen yet: the action is mandatory for a task with a deadline, and the save says so. */
export function createOverdueAction(): TaskNodeOverdueAction
{
	return {
		type: '',
		buttonId: '',
		newDeadline: null,
	};
}

export function setOverdueActionType(
	action: TaskNodeOverdueAction,
	type: string,
): TaskNodeOverdueAction
{
	if (type !== OVERDUE_ACTION_AUTO_REJECT && type !== OVERDUE_ACTION_REASSIGN)
	{
		return action;
	}

	return { ...action, type };
}

export function setOverdueButton(
	action: TaskNodeOverdueAction,
	buttonId: string,
): TaskNodeOverdueAction
{
	return { ...action, buttonId };
}

/**
 * A new deadline of the reassignment is optional (AC-037): until the author asks for one, the task the
 * new executor gets keeps the deadline it already had.
 */
export function setOverdueNewDeadlineEnabled(
	action: TaskNodeOverdueAction,
	enabled: boolean,
): TaskNodeOverdueAction
{
	if (enabled === (action.newDeadline !== null))
	{
		return action;
	}

	return { ...action, newDeadline: enabled ? createDeadline() : null };
}

export function setOverdueNewDeadline(
	action: TaskNodeOverdueAction,
	newDeadline: TaskNodeDeadline,
): TaskNodeOverdueAction
{
	return action.newDeadline === null ? action : { ...action, newDeadline };
}

/** The exit of an automatic rejection is a button of this very node, chosen by the author (AC-035). */
export function isOverdueExitMissing(
	action: TaskNodeOverdueAction,
	buttons: TaskNodeButton[],
): boolean
{
	return isAutoRejectAction(action) && !buttons.some((button) => button.id === action.buttonId);
}

/**
 * A reassignment without a recipient is refused by the save (AC-036). The recipients themselves are
 * edited by the standard control of a user property and are not part of the value, so whether anything
 * was chosen is answered by the control.
 */
export function areOverdueRecipientsMissing(
	action: TaskNodeOverdueAction,
	hasRecipients: boolean,
): boolean
{
	return isReassignAction(action) && !hasRecipients;
}

/**
 * The same action without an exit the node no longer has: a button that left the node cannot stay the
 * exit of an automatic rejection (ERR-012). Cleaned where the value is read out instead of on the
 * deletion of the button, so it stays clean whichever way a button disappears.
 */
export function pruneOverdueButton(
	action: TaskNodeOverdueAction,
	buttons: TaskNodeButton[],
): TaskNodeOverdueAction
{
	if (action.buttonId === '' || buttons.some((button) => button.id === action.buttonId))
	{
		return action;
	}

	return { ...action, buttonId: '' };
}

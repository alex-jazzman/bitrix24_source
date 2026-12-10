import { Type } from 'main.core';
import {
	type PerformerTask,
	type PerformerTaskButton,
} from 'bizproc.task.performer';

// the values of the panel items the server builds (`fillGridActions`): a status is `CBPTaskUserStatus`
export const ACTION_PERFORM_GROUP = 'perform_group';
export const ACTION_SET_STATUS_PREFIX = 'set_status_';
// the items the browser adds for the answers of tasks of one kind: the index of the button of the task
export const ACTION_DECISION_PREFIX = 'decision_';

const USER_STATUS_YES = 1;
const USER_STATUS_NO = 2;

// the buttons an approval posts (`ApproveActivity`, `RpaApproveActivity`): a task node answers Yes/No too, by
// the slots of its buttons, but under a control of its own and with the captions of its author
const APPROVAL_BUTTON_STATUSES = Object.freeze({
	approve: USER_STATUS_YES,
	nonapprove: USER_STATUS_NO,
});

export const ACTION_APPROVE = `${ACTION_SET_STATUS_PREFIX}${USER_STATUS_YES}`;
const ACTION_REJECT = `${ACTION_SET_STATUS_PREFIX}${USER_STATUS_NO}`;

export type PanelItem = {
	NAME: string,
	VALUE: string,
	ONCHANGE?: Array<Object>,
};

export type GroupOffer = {
	items: Array<PanelItem>,
	// none: nothing is chosen for the person, the answer is theirs to pick
	action: ?string,
};

/**
 * The action the panel starts with for the checked tasks. Tasks that all ask for an approval are
 * approved - the decision is the item itself and nothing else is asked; anything else is performed,
 * and the pass finds the way through the tasks on its own.
 */
export function pickGroupAction(tasks: Array<PerformerTask>): string
{
	return Type.isArrayFilled(tasks) && tasks.every((task) => isApprovalTask(task))
		? ACTION_APPROVE
		: ACTION_PERFORM_GROUP
	;
}

/**
 * What the dropdown of the panel offers for the checked tasks, and the item it stands on.
 *
 * Tasks of one kind with a choice of answers are decided right in the dropdown: performing them would
 * decide nothing - the pass repeats a decision for such a set and never asks for one - so performing is
 * not offered at all. Approvals keep the items of the statuses the server built; any other answers come
 * as items of their own, named the way the task names its buttons, and none of them is chosen up front:
 * the person picks the answer. Everything else is offered the items of the server as they are.
 *
 * @param baseItems The items of the server. A panel without performing is not the own list of the
 *   person, and nothing is offered in it beside what the server built.
 */
export function buildGroupOffer(tasks: Array<PerformerTask>, baseItems: Array<PanelItem>): GroupOffer
{
	const action = pickGroupAction(tasks);
	const performItem = baseItems.find((item) => item.VALUE === ACTION_PERFORM_GROUP);
	const buttons = readDecisionButtons(tasks);
	if (Type.isNil(performItem) || buttons.length < 2)
	{
		return { items: baseItems, action };
	}

	const otherItems = baseItems.filter((item) => item.VALUE !== ACTION_PERFORM_GROUP && !isStatusItem(item));
	if (action === ACTION_APPROVE)
	{
		return {
			items: [...baseItems.filter((item) => isStatusItem(item)), ...otherItems],
			action,
		};
	}

	return {
		items: [
			...buttons.map((button, index) => ({
				NAME: button.TEXT,
				VALUE: `${ACTION_DECISION_PREFIX}${index}`,
				ONCHANGE: performItem.ONCHANGE,
			})),
			...otherItems,
		],
		action: null,
	};
}

/** The decision an item added for an answer stands for, while the tasks still offer that answer. */
export function readOfferedDecision(tasks: Array<PerformerTask>, action: string): ?Object
{
	if (!action.startsWith(ACTION_DECISION_PREFIX))
	{
		return null;
	}

	const button = readDecisionButtons(tasks)[Number(action.slice(ACTION_DECISION_PREFIX.length))];

	return Type.isNil(button) ? null : toDecision(button);
}

/**
 * The item of the new items of the dropdown that stands for the item picked among the old ones, if the
 * new items still offer it. An item is matched by its value and its caption both: an answer of tasks is
 * valued by the place of its button, so the same value under another caption is another answer.
 */
export function findKeptItem(newItems: Array<PanelItem>, oldItems: Array<PanelItem>, value: ?string): ?PanelItem
{
	const picked = oldItems.find((item) => String(item.VALUE) === value);
	if (Type.isNil(picked))
	{
		return null;
	}

	return newItems.find((item) => String(item.VALUE) === value && item.NAME === picked.NAME) ?? null;
}

function isStatusItem(item: PanelItem): boolean
{
	return item.VALUE === ACTION_APPROVE || item.VALUE === ACTION_REJECT;
}

/**
 * The decision a status of the panel stands for: the button of that status, when the tasks are of one
 * kind and so one request is enough for all of them. Tasks of different kinds have no single button,
 * and the status is then set without a pass.
 */
export function readStatusDecision(tasks: Array<PerformerTask>, status: number): ?Object
{
	const button = readDecisionButtons(tasks).find((decision) => Number(decision.TARGET_USER_STATUS) === status);

	return Type.isNil(button) ? null : toDecision(button);
}

/**
 * The decision a selection is performed by without asking: the only one its tasks offer. Where there
 * is a choice, the person makes it inside the pass - a first item of a list is no decision.
 */
export function readSingleDecision(tasks: Array<PerformerTask>): ?Object
{
	const buttons = readDecisionButtons(tasks);

	return buttons.length === 1 ? toDecision(buttons[0]) : null;
}

/**
 * A selection one decision is enough for: every task of it goes without a form and they all carry one
 * and the same hash. This is the very condition the batch rule of the mechanics applies, and the panel
 * has to know it up front - to offer the decisions of the task at all.
 */
export function isSingleDecisionSelection(tasks: Array<PerformerTask>): boolean
{
	const hash = tasks[0]?.hash;

	return Type.isStringFilled(hash) && tasks.every((task) => task.isInline === true && task.hash === hash);
}

/**
 * A task decided right in the list by approving or rejecting it: an approval, which posts the buttons of
 * approving and rejecting and nothing else. Statuses alone tell nothing - any task node with buttons in the
 * slots of Yes and No has them - so the buttons are known by the names an approval posts them under.
 */
function isApprovalTask(task: PerformerTask): boolean
{
	const buttons = readTaskButtons(task);
	const names = new Set(buttons.map((button) => button.NAME));

	return (
		task.isInline === true
		&& names.size === Object.keys(APPROVAL_BUTTON_STATUSES).length
		&& buttons.every((button) => APPROVAL_BUTTON_STATUSES[button.NAME] === Number(button.TARGET_USER_STATUS))
	);
}

/** The decisions the selection offers: the buttons of its task, since every task of it is the same. */
function readDecisionButtons(tasks: Array<PerformerTask>): Array<PerformerTaskButton>
{
	return isSingleDecisionSelection(tasks) ? readTaskButtons(tasks[0]) : [];
}

/** A button with nothing to send or nothing to read is not a decision the person can be offered. */
function readTaskButtons(task: ?PerformerTask): Array<PerformerTaskButton>
{
	const buttons = task?.controls?.buttons;

	return Type.isArrayFilled(buttons)
		? buttons.filter((button) => Type.isStringFilled(button?.NAME) && Type.isStringFilled(button?.TEXT))
		: []
	;
}

function toDecision(button: PerformerTaskButton): Object
{
	return { [button.NAME]: button.VALUE };
}

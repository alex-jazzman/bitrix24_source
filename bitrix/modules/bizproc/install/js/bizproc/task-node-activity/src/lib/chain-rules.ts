import { type TaskNodeButton, type TaskNodeChainRules } from '../types';
import { toStringValue, toStructure } from './wire-format';

/** Nothing is chosen yet: both buttons are mandatory for a sequential node, and the save says so. */
export function createChainRules(): TaskNodeChainRules
{
	return {
		continueButtonId: '',
		emptyChainButtonId: '',
	};
}

/**
 * The property travels through the form as a JSON string with the PascalCase keys of C2 and is read the
 * way every structured property of the node is ({@see lib/wire-format}): broken JSON degrades to "not
 * set", the way the activity reads it, so the dialog opens with an empty setting instead of failing to
 * open.
 */
export function parseChainRules(value: unknown): TaskNodeChainRules
{
	const raw = toStructure(value);
	if (raw === null)
	{
		return createChainRules();
	}

	return {
		continueButtonId: toStringValue(raw.ContinueButtonId),
		emptyChainButtonId: toStringValue(raw.EmptyChainButtonId),
	};
}

/**
 * A half-filled rule travels as it is: the save has to refuse it and say which button is missing, the
 * way it does for an overdue action, instead of silently dropping the choice the author already made.
 * Nothing chosen at all goes to the form as an empty value - that is how the activity reads "not set".
 */
export function serializeChainRules(rules: TaskNodeChainRules): string
{
	if (rules.continueButtonId === '' && rules.emptyChainButtonId === '')
	{
		return '';
	}

	return JSON.stringify({
		ContinueButtonId: rules.continueButtonId,
		EmptyChainButtonId: rules.emptyChainButtonId,
	});
}

function keepKnownButton(buttonId: string, buttons: TaskNodeButton[]): string
{
	return buttonId === '' || buttons.some((button) => button.id === buttonId) ? buttonId : '';
}

/**
 * A button that left the node cannot keep driving the chain (ERR-012). Cleaned where the value is read
 * out instead of on the deletion of the button, so it stays clean whichever way a button disappears.
 */
export function pruneChainButtons(
	rules: TaskNodeChainRules,
	buttons: TaskNodeButton[],
): TaskNodeChainRules
{
	const continueButtonId = keepKnownButton(rules.continueButtonId, buttons);
	const emptyChainButtonId = keepKnownButton(rules.emptyChainButtonId, buttons);

	if (continueButtonId === rules.continueButtonId && emptyChainButtonId === rules.emptyChainButtonId)
	{
		return rules;
	}

	return { continueButtonId, emptyChainButtonId };
}

/**
 * Both buttons are mandatory while the sequential mode is on: without the continuing one the chain has
 * no answer to move on by, without the other an empty chain has no port to leave the node by. The choice
 * is compared with the buttons of the node and not with an empty line alone, exactly as the exit of an
 * automatic rejection is ({@see isOverdueExitMissing} of `lib/overdue-action`): the value reaches the
 * constructor unpruned - the pruning happens where the form value is read out - so a button that left
 * the node is a choice that has to be made again, and the author is told so before the save refuses it.
 */
export function isContinueButtonMissing(
	rules: TaskNodeChainRules,
	buttons: TaskNodeButton[],
): boolean
{
	return !buttons.some((button) => button.id === rules.continueButtonId);
}

export function isEmptyChainButtonMissing(
	rules: TaskNodeChainRules,
	buttons: TaskNodeButton[],
): boolean
{
	return !buttons.some((button) => button.id === rules.emptyChainButtonId);
}

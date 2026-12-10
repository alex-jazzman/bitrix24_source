/**
 * Bitrix Messenger
 * Conference constants
 *
 * @package bitrix
 * @subpackage im
 * @copyright 2001-2020 Bitrix
 */

export const ConferenceFieldState = Object.freeze({
	view: 'view',
	edit: 'edit',
	create: 'create',
});

export const ConferenceStateType = Object.freeze({
	preparation: 'preparation',
	call: 'call',
});

export const ConferenceErrorCode = Object.freeze({
	userLimitReached: 'userLimitReached',
	detectIntranetUser: 'detectIntranetUser',
	bitrix24only: 'bitrix24only',
	kickedFromCall: 'kickedFromCall',
	unsupportedBrowser: 'unsupportedBrowser',
	missingMicrophone: 'missingMicrophone',
	unsafeConnection: 'unsafeConnection',
	wrongAlias: 'wrongAlias',
	notStarted: 'notStarted',
	finished: 'finished',
	userLeftCall: 'userLeftCall',
	noSignalFromCamera: 'noSignalFromCamera',
});

export const ConferenceRightPanelMode = Object.freeze({
	hidden: 'hidden',
	chat: 'chat',
	users: 'users',
	split: 'split',
});

// BX.Call.UserState sync
export const ConferenceUserState = Object.freeze({
	Idle: 'Idle',
	Busy: 'Busy',
	Calling: 'Calling',
	Unavailable: 'Unavailable',
	Declined: 'Declined',
	Ready: 'Ready',
	Connecting: 'Connecting',
	Connected: 'Connected',
	Failed: 'Failed',
});

/**
 * A guest rename has three outcomes, not two. Folding them into a boolean is what made the callers
 * roll a name back over what pull had just applied, and leave the tile spinning forever:
 *
 *   accepted — the server answered and holds the new name;
 *   refused  — the server answered and turned the rename down;
 *   unknown  — no answer in time, or the transport failed. The request is NOT cancelled, so the
 *              server may hold the new name already; claiming either outcome would be a guess.
 */
export const RenameOutcome = Object.freeze({
	accepted: 'accepted',
	refused: 'refused',
	unknown: 'unknown',
});

/**
 * Rejections that say nothing about the server's decision: the request may well have been applied.
 */
const TRANSPORT_ERROR_CODES = Object.freeze([
	'ERROR_NETWORK',
	'BLANK_ANSWER',
	'BLANK_ANSWER_WITH_ERROR_CODE',
	'ERROR_UNEXPECTED_ANSWER',
]);

/**
 * `rest.client` rejects with an `ajaxResult`, and the code is not where it looks: `error` there is a
 * prototype method, while the code sits under `answer.ex`. Reading `ex.error` off the rejection
 * itself picked up the method as the code, so every failure — a broken transport included — was
 * reported as a refusal and `unknown` was unreachable from this path.
 *
 * The decoder lives next to the contract it decodes into: both callers kept their own copy, and
 * both copies carried the same defect. `answer` is read rather than the `error()` accessor because
 * this extension is built without `main.core`, so `Type` is not available for the callable check.
 */
export const classifyRenameFailure = (error: any): string => {
	const restError = error?.answer?.ex ?? error;
	const code = restError?.ex?.error ?? restError?.error ?? restError?.code;

	return TRANSPORT_ERROR_CODES.includes(code) ? RenameOutcome.unknown : RenameOutcome.refused;
};

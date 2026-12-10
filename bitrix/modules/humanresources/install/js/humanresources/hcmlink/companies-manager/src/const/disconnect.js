// A success confirms what the user already sees and goes away on its own; a failure carries an
// action and has to stay long enough to be used.
export const NOTIFY_SUCCESS_HIDE_DELAY_MS = 4000;
export const NOTIFY_ERROR_HIDE_DELAY_MS = 10000;

// The integration is already gone: removed by a parallel action or by a call from 1C. This is
// contract behavior, not an implementation detail - the tile goes away and no technical failure is shown.
export const COMPANY_NOT_FOUND_CODE = 'COMPANY_NOT_FOUND';

// A refused access, an expired session and a user from outside the intranet answer the same way
// however many times they are asked, so the failure notification offers no retry action for them.
// Codes: HcmLinkController::makeAccessDeniedError(), ActionFilter\Authentication,
// Intranet\ActionFilter\IntranetUser.
export const PERMANENT_ERROR_CODES = [
	'HCMLINK_ACCESS_DENIED',
	'invalid_authentication',
	'allowed_only_intranet_user',
];

// What a finished attempt says about the integration. Both Done and Gone mean the tile goes away;
// they differ only in what the user is told.
export const DisconnectOutcome = Object.freeze({
	Done: 'done',
	Gone: 'gone',
	Failed: 'failed',
});

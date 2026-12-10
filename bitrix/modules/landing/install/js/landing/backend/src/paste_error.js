// Maps a failed block paste (Landing::copyBlock / Landing::moveBlock) to an ErrorManager action.
// A reject with BLOCK_INCOMPATIBLE_SITE_TYPE gets its own message without a support link;
// any other error keeps the source action. Only the item of the pasted action and the top-level
// result are inspected, so a foreign error of a compound batch cannot replace the message.

const PASTE_ACTIONS = new Set(['Landing::copyBlock', 'Landing::moveBlock']);
const INCOMPATIBLE_SITE_TYPE_CODE = 'BLOCK_INCOMPATIBLE_SITE_TYPE';

function hasIncompatibleSiteTypeCode(response): boolean
{
	const result = response && response.result;

	return Array.isArray(result) && result.some((item) => Boolean(item) && item.error === INCOMPATIBLE_SITE_TYPE_CODE);
}

/**
 * @param {*} error - rejected batch/action response (or {type: 'error'} for a string reject)
 * @param {string} action - requested action
 * @return {{action: string, hideSupportLink: boolean}}
 */
export function resolvePasteErrorAction(error, action: string): {action: string, hideSupportLink: boolean}
{
	if (
		PASTE_ACTIONS.has(action)
		&& (hasIncompatibleSiteTypeCode(error && error[action]) || hasIncompatibleSiteTypeCode(error))
	)
	{
		return { action: INCOMPATIBLE_SITE_TYPE_CODE, hideSupportLink: true };
	}

	return { action, hideSupportLink: false };
}

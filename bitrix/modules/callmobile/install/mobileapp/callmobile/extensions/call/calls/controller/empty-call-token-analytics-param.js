/**
 * @module call/calls/controller/empty-call-token-analytics-param
 */
jn.define('call/calls/controller/empty-call-token-analytics-param', (require, exports, module) => {
	const EMPTY_CALL_TOKEN_MESSAGE = 'Empty callToken';
	// The text the token manager gives the failure: `Empty callToken: unexpectedAnswer, attempts 3`. The reasons
	// are the ones agreed with analytics (TokenLoadFailureReason of call/calls/call-token-manager), so a word no one
	// agreed on never reaches the dashboard; a new reason is added here as well.
	const TOKEN_MANAGER_MESSAGE = new RegExp(
		'^Empty callToken: '
		+ '(network|offline|unexpectedAnswer|accessDenied|portalError|clientError|emptyResponse|noChatId)'
		+ ', attempts \\d+$',
	);

	/**
	 * Value of the `p3` field of an EMPTY_CALL_TOKEN failure event: `msg_` and the text of the failure,
	 * which names why the token load came back empty — the web sends the text of a failure the same way
	 * (call.lib.analytics `buildErrorMessageParam`). The format is agreed with analytics.
	 *
	 * Only a text the token manager wrote is sent: the same code is also derived from an exception whose
	 * text merely mentions the missing token, and free text of an exception does not belong in the query
	 * string. Such a failure, or one with no text at all, gets the bare web text. The accepted text has
	 * no underscore, so the value keeps the single one the validator of analytics allows.
	 *
	 * Pure (no globals, no requires) so the rule stays unit-testable.
	 *
	 * @param {*} errorMessage text of the failure
	 * @return {string} `msg_<text>`
	 */
	function buildEmptyCallTokenParam(errorMessage)
	{
		const isOwnText = typeof errorMessage === 'string' && TOKEN_MANAGER_MESSAGE.test(errorMessage);

		return `msg_${isOwnText ? errorMessage : EMPTY_CALL_TOKEN_MESSAGE}`;
	}

	module.exports = { buildEmptyCallTokenParam };
});

/**
 * @module ai/mcp-selector/src/plan-restriction-text
 */
jn.define('ai/mcp-selector/src/plan-restriction-text', (require, exports, module) => {
	const DEFAULT_TEXT_ID = 'MCP_SELECTOR_PLAN_RESTRICTION_DESCRIPTION';

	// The condition the screen names has to be the one the region of the portal really has: the west
	// branch is unlocked by the Vibe+ plan, the russian one by the store subscription, and a lock set
	// by the administrator is not unlocked by a plan at all - so it names no plan to buy.
	const TEXT_ID_BY_LOCK_REASON = new Map([
		['disabled', 'MCP_SELECTOR_PLAN_RESTRICTION_DESCRIPTION_DISABLED'],
		['tariff', DEFAULT_TEXT_ID],
		['no-subscription', DEFAULT_TEXT_ID],
		['tariff-vibe', 'MCP_SELECTOR_PLAN_RESTRICTION_DESCRIPTION_TARIFF_VIBE'],
	]);

	/**
	 * Phrase id of the restriction screen for the reason the server sent. A reason the answer does
	 * not carry keeps the phrase the screen showed before: a portal of an earlier version
	 * reports the lock by its flags alone and names no reason.
	 *
	 * @param {MCPSelectorLockReason} [lockReason]
	 * @return {string}
	 */
	const getPlanRestrictionTextId = (lockReason) => TEXT_ID_BY_LOCK_REASON.get(lockReason) ?? DEFAULT_TEXT_ID;

	module.exports = { getPlanRestrictionTextId };
});

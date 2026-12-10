/**
 * @module tariff-plan-table/src/scenario
 */
jn.define('tariff-plan-table/src/scenario', (require, exports, module) => {
	// Allowlists of the tariff table address: the web table reads these values from the query,
	// so anything outside them never reaches the address.
	const TARIFF_SELECTIONS = Object.freeze([
		'first-compatible-if-restricted',
		'first-compatible',
		'next-compatible',
		'current-or-first-compatible',
	]);
	const PURCHASE_ACTIONS = Object.freeze(['buy', 'upgrade', 'renew']);
	const TARIFF_FOCUS_UPSELL = 'upsell';

	/**
	 * @param {unknown} value
	 * @param {ReadonlyArray<string>} allowed
	 * @return {string|null}
	 */
	function pickAllowed(value, allowed)
	{
		return typeof value === 'string' && allowed.includes(value) ? value : null;
	}

	/**
	 * @param {{ tariffSelection?: unknown, purchaseAction?: unknown, tariffFocus?: unknown }} [options]
	 * @return {{
	 *     tariffSelection: import('../types').TariffSelection|null,
	 *     purchaseAction: import('../types').PurchaseAction|null,
	 *     tariffFocus: 'upsell'|null,
	 * }}
	 */
	function normalizeTableScenario({ tariffSelection, purchaseAction, tariffFocus } = {})
	{
		const selection = pickAllowed(tariffSelection, TARIFF_SELECTIONS);
		// An explicit tariff selection already tells the table what to show, so the legacy focus is dropped.
		const focus = selection === null && tariffFocus === TARIFF_FOCUS_UPSELL ? TARIFF_FOCUS_UPSELL : null;

		return {
			tariffSelection: selection,
			purchaseAction: pickAllowed(purchaseAction, PURCHASE_ACTIONS),
			tariffFocus: focus,
		};
	}

	/**
	 * @param {string} themeId
	 * @param {{ tariffSelection?: unknown, purchaseAction?: unknown, tariffFocus?: unknown }} [options]
	 * @return {string}
	 */
	function buildTableQuery(themeId, options = {})
	{
		const { tariffSelection, purchaseAction, tariffFocus } = normalizeTableScenario(options);
		let query = `theme=${encodeURIComponent(themeId)}`;
		if (tariffSelection)
		{
			query += `&tariffSelection=${encodeURIComponent(tariffSelection)}`;
		}
		else if (tariffFocus)
		{
			query += `&tariffFocus=${encodeURIComponent(tariffFocus)}`;
		}

		if (purchaseAction)
		{
			query += `&purchaseAction=${encodeURIComponent(purchaseAction)}`;
		}

		return query;
	}

	module.exports = {
		TARIFF_SELECTIONS,
		PURCHASE_ACTIONS,
		TARIFF_FOCUS_UPSELL,
		normalizeTableScenario,
		buildTableQuery,
	};
});

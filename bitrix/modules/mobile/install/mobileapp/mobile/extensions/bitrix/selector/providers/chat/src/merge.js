/**
 * @module selector/providers/chat/src/merge
 */
jn.define('selector/providers/chat/src/merge', (require, exports, module) => {
	const toNumber = (value) => {
		const number = Number(value);

		return Number.isFinite(number) ? number : 0;
	};

	const compareByActivity = (first, second) => {
		const bySort = toNumber(second.sort) - toNumber(first.sort);
		if (bySort !== 0)
		{
			return bySort;
		}

		return toNumber(second.customData?.secondSort) - toNumber(first.customData?.secondSort);
	};

	/**
	 * @param {Array<{status: string, value?: Object[], reason?: any}>} results
	 * @param {{limit?: number}} [options]
	 * @return {{items: Object[], failed: boolean}}
	 */
	const mergeSectionResults = (results, { limit } = {}) => {
		const fulfilled = results.filter(({ status }) => status === 'fulfilled');
		const failed = results.length > 0 && fulfilled.length === 0;

		const itemsById = new Map();
		fulfilled
			.flatMap(({ value }) => (Array.isArray(value) ? value : []))
			.forEach((item) => {
				const id = String(item.id);
				const known = itemsById.get(id);
				if (!known || (known.hidden === true && item.hidden !== true))
				{
					itemsById.set(id, item);
				}
			});

		const items = [...itemsById.values()].sort(compareByActivity);

		return {
			items: Number.isInteger(limit) && limit >= 0 ? items.slice(0, limit) : items,
			failed,
		};
	};

	module.exports = { mergeSectionResults };
});

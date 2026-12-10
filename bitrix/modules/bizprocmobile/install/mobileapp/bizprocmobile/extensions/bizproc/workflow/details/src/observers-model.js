/**
 * @module bizproc/workflow/details/src/observers-model
 */
jn.define('bizproc/workflow/details/src/observers-model', (require, exports, module) => {
	/**
	 * @typedef {{ id: number, name: string, avatar: ?string, profileUrl: ?string }} ObserverItem
	 * @typedef {{ items: ObserverItem[], canEdit: boolean }} ObserversPayload
	 * @typedef {{ id: number, name: string, avatarUri: ?string, testId: string }} ObserverRow
	 */

	const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

	/**
	 * @param {unknown} data
	 * @return {ObserversPayload|null}
	 */
	const readPayload = (data) => {
		if (!isPlainObject(data) || !Array.isArray(data.items))
		{
			return null;
		}

		return {
			items: data.items,
			canEdit: data.canEdit === true,
		};
	};

	/**
	 * @param {object} responseData
	 * @return {ObserversPayload|null}
	 */
	const readObserversPayload = (responseData) => readPayload(responseData?.observers);

	/**
	 * @param {ObserverItem} item
	 * @return {ObserverRow}
	 */
	const buildRow = (item) => ({
		id: item.id,
		name: item.name,
		avatarUri: typeof item.avatar === 'string' && item.avatar !== '' ? item.avatar : null,
		testId: `workflow-observers-row-${item.id}`,
	});

	/**
	 * @param {ObserversPayload|null} observers
	 * @return {{ rows: ObserverRow[], canEdit: boolean }|null}
	 */
	const buildObserversBlockModel = (observers) => {
		if (!observers || !Array.isArray(observers.items))
		{
			return null;
		}

		const canEdit = observers.canEdit === true;
		if (observers.items.length === 0 && !canEdit)
		{
			return null;
		}

		return {
			rows: observers.items.map((item) => buildRow(item)),
			canEdit,
		};
	};

	/**
	 * @param {unknown} value
	 * @return {number|null}
	 */
	const toUserId = (value) => {
		let id = null;
		if (typeof value === 'number')
		{
			id = value;
		}
		else if (typeof value === 'string' && /^\d+$/.test(value))
		{
			id = Number(value);
		}

		return Number.isInteger(id) && id > 0 ? id : null;
	};

	/**
	 * Ids of the selected users that are not observers yet, in the selection order.
	 *
	 * @param {unknown[]} selected
	 * @param {ObserverItem[]} items
	 * @return {number[]}
	 */
	const selectNewObserverIds = (selected, items) => {
		const known = new Set((Array.isArray(items) ? items : []).map((item) => toUserId(item?.id)));
		const result = [];

		(Array.isArray(selected) ? selected : []).forEach((entry) => {
			const id = toUserId(entry?.id);
			if (id !== null && !known.has(id))
			{
				known.add(id);
				result.push(id);
			}
		});

		return result;
	};

	module.exports = {
		readPayload,
		readObserversPayload,
		buildObserversBlockModel,
		selectNewObserverIds,
	};
});

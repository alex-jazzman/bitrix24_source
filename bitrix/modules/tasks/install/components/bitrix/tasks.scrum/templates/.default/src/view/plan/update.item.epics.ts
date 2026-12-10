import { Text } from 'main.core';

export function updateItemEpics(params)
{
	const {
		epic,
		targetItems: selectedItems,
		groupId,
		requestSender,
		pullItem,
		itemEpicUpdateRequestIds,
		onSuccess,
		onError,
	} = params;
	const targetItems = Array.from(selectedItems);
	const itemIds = targetItems.map((targetItem) => targetItem.getId());
	const itemUpdateRevisions = new Map(
		targetItems.map((targetItem) => [
			String(targetItem.getId()),
			pullItem.getItemUpdateRevision(targetItem.getId()),
		]),
	);
	const epicId = epic ? epic.id : 0;
	const requestId = Text.getRandom();

	targetItems.forEach((targetItem) => {
		const itemId = targetItem.getId();

		itemEpicUpdateRequestIds.set(String(itemId), requestId);
		pullItem.addRequestIdToSkipUpdating(itemId, requestId);
	});

	return requestSender.updateItemEpics({
		itemIds,
		epicId,
		requestId,
	})
		.then(() => {
			const itemsToApply = [];
			let hasCurrentRequest = false;
			targetItems.forEach((targetItem) => {
				const itemId = targetItem.getId();
				const itemKey = String(itemId);
				if (itemEpicUpdateRequestIds.get(itemKey) !== requestId)
				{
					pullItem.cleanRequestIdToSkipUpdating(itemId, requestId);

					return;
				}

				hasCurrentRequest = true;
				itemEpicUpdateRequestIds.delete(itemKey);
				if (pullItem.getItemUpdateRevision(itemId) === itemUpdateRevisions.get(itemKey))
				{
					itemsToApply.push(targetItem);
				}
			});

			pullItem.onItemsUpdated(itemIds.map((id) => ({ id, groupId })));
			itemsToApply.forEach((item) => item.setEpic(epic));

			if (hasCurrentRequest)
			{
				onSuccess?.();
			}
		})
		.catch((response) => {
			let hasCurrentRequest = false;

			targetItems.forEach((targetItem) => {
				const itemId = targetItem.getId();
				const itemKey = String(itemId);
				if (itemEpicUpdateRequestIds.get(itemKey) === requestId)
				{
					hasCurrentRequest = true;
					itemEpicUpdateRequestIds.delete(itemKey);
				}

				pullItem.cleanRequestIdToSkipUpdating(itemId, requestId);
			});

			pullItem.onItemsUpdated(itemIds.map((id) => ({ id, groupId })));

			if (hasCurrentRequest)
			{
				requestSender.showErrorAlert(response);
				onError?.();
			}
		})
	;
}

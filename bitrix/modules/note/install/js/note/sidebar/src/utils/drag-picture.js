const PICKED_ROW = '.tree-row, .collection-row, .favorite-row';

/**
 * Marks the row a drag picks up for the picture the browser takes of it once `dragstart` is over, and only
 * for that picture. An attribute and not a class: the class list of the row is rewritten in the same turn,
 * when it becomes the source of the drag.
 */
export function markDragPicture(event: DragEvent): void
{
	const target = event.target;
	if (event.defaultPrevented || !(target instanceof Element))
	{
		return;
	}

	const row = target.closest(PICKED_ROW);
	if (row === null)
	{
		return;
	}

	row.dataset.dragPicture = '';
	setTimeout(() => {
		delete row.dataset.dragPicture;
	});
}

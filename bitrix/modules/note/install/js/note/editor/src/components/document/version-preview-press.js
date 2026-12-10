/**
 * Whether a press on a timeline row is a press on the row whose version is already open — the one
 * gesture that means "leave the preview" rather than "show me this".
 *
 * The question is about the ROW, not the version behind it. Rows do not map one-to-one onto
 * snapshots: a rename, an archiving or a permission change writes no snapshot of its own and opens
 * the state the document stood on at that moment, so one version answers for several rows. A press
 * on another row of the open version moves the preview over to that row rather than closing it.
 *
 * A row that names no key falls back to the version, which is what a preview started from outside
 * the panel has to rely on.
 *
 * @param {{previewVersionId: number, previewRowKey: string, versionId: number, rowKey: string}} press
 */
export function isSamePreviewPress(press: Object): boolean
{
	const openVersionId = Number(press?.previewVersionId);
	const pressedVersionId = Number(press?.versionId);

	if (!Number.isInteger(openVersionId) || openVersionId <= 0 || openVersionId !== pressedVersionId)
	{
		return false;
	}

	const openRowKey = typeof press?.previewRowKey === 'string' ? press.previewRowKey : '';
	const pressedRowKey = typeof press?.rowKey === 'string' ? press.rowKey : '';

	if (openRowKey === '' || pressedRowKey === '')
	{
		return true;
	}

	return openRowKey === pressedRowKey;
}

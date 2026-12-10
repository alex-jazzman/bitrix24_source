import { findTableAtSelection } from './table-alignment';

export function hasTableHeaderRow(tableNode)
{
	const firstRow = tableNode.firstChild;
	if (!firstRow || firstRow.childCount === 0)
	{
		return false;
	}

	let allHeaders = true;
	firstRow.forEach((cell) => {
		if (cell.type.name !== 'tableHeader')
		{
			allHeaders = false;
		}
	});

	return allHeaders;
}

export function isTableHeaderRowActive(state)
{
	const table = findTableAtSelection(state.selection);

	return table ? hasTableHeaderRow(table.node) : false;
}

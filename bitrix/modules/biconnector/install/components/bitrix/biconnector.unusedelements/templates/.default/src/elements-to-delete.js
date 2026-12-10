export type ElementToDelete = {
	elementId: number,
	elementType: 'chart' | 'dataset',
};

type GridRowEditableData = {
	TITLE: string,
	EXTERNAL_ID: number,
	TYPE: string,
};

/**
 * main.ui.grid keeps the data of a row it has read once, and on a reload the rows come before their data:
 * a row read in between would give the element that stood in its place before.
 */
export const collectElementsToDelete = (rows: Array<BX.Grid.Row>): ElementToDelete[] => {
	return rows.map((row: BX.Grid.Row): ElementToDelete => {
		row.resetEditData();
		const rowData: GridRowEditableData = row.getEditData();

		return {
			elementId: rowData.EXTERNAL_ID,
			elementType: rowData.TYPE,
		};
	});
};

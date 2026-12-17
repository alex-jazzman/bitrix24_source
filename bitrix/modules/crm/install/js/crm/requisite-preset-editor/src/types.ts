export type EditorMode = 'create' | 'edit';
export type EditorSource = 'blank' | 'sample';

export type SampleItem = { id: number, title: string };
export type SampleGroup = { countryId: number, title: string, items: SampleItem[] };

export type EditorData = {
	preset: null | {
		id: number,
		name: string,
		active: 'Y' | 'N',
		sort: number,
		countryId: number,
	},
	defaults: { name: string, active: 'Y' | 'N', sort: number, countryId: number },
	sampleGroups: SampleGroup[],
};

export type SaveValues = {
	name: string,
	active: boolean,
	sort: string,
	source: EditorSource,
	sampleId: number,
};

export type CloseResult = { reason: 'saved' | 'failed' | 'cancel', error?: unknown };
export type EditorOptions = {
	mode: EditorMode,
	data: EditorData,
	onSave: (values: SaveValues) => Promise<void>,
	onClose?: (result: CloseResult) => void,
};
export type EditorHandle = { close: () => void, destroy: () => void };

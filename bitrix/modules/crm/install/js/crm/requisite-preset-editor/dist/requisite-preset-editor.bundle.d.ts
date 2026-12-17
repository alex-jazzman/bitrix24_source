/* eslint-disable */
type EditorOptions = {
	mode: EditorMode;
	data: EditorData;
	onSave: (values: SaveValues) => Promise<void>;
	onClose?: (result: CloseResult) => void;
};

type EditorMode = 'create' | 'edit';

type EditorData = {
	preset: null | {
		id: number;
		name: string;
		active: 'Y' | 'N';
		sort: number;
		countryId: number;
	};
	defaults: {
		name: string;
		active: 'Y' | 'N';
		sort: number;
		countryId: number;
	};
	sampleGroups: SampleGroup[];
};

type SampleGroup = {
	countryId: number;
	title: string;
	items: SampleItem[];
};

type SampleItem = {
	id: number;
	title: string;
};

type SaveValues = {
	name: string;
	active: boolean;
	sort: string;
	source: EditorSource;
	sampleId: number;
};

type EditorSource = 'blank' | 'sample';

type CloseResult = {
	reason: 'saved' | 'failed' | 'cancel';
	error?: unknown;
};

type EditorHandle = {
	close: () => void;
	destroy: () => void;
};

declare namespace BX.Crm {
	class RequisitePresetEditor {
		static open(options: EditorOptions): EditorHandle;
	}
}

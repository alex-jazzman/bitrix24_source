/* eslint-disable */
type FieldsViewOptions = {
	dataSource: RelatedFieldsDataSource;
	entityKey: string;
	onOpenField: (request: OpenFieldRequest) => void;
	onValueClick: (request: ValueClickRequest) => void;
	getNameNode?: () => HTMLElement | null;
	communicationsEnabled?: boolean;
};

type RelatedFieldsDataSource = {
	getEntities(): RelatedEntity[];
	getSet(typeId: number): string[];
	getSelectable(typeId: number): FieldInfo[];
	loadDescriptors(entityKey: string): Promise<FieldDescriptor[]>;
	saveField(entityKey: string, values: Record<string, unknown>): Promise<RelatedEntity>;
	saveSet(sets: Record<number, string[] | null>): Promise<void>;
};

type RelatedEntity = {
	key: string;
	typeId: number;
	id: number;
	title: string;
	canEdit: boolean;
	hidden: boolean;
	values: RelatedValue[];
	multifields: Record<string, MultifieldValue[]>;
};

type RelatedValue = {
	name: string;
	title: string;
	type: string;
	value: unknown;
	display: string;
	editable: boolean;
	head?: boolean;
	settings?: Record<string, unknown>;
	href?: string;
};

type MultifieldValue = {
	id: number;
	value: string;
	valueType: string;
};

type FieldInfo = {
	name: string;
	title: string;
	type: string;
	isDefault: boolean;
};

type FieldDescriptor = {
	name: string;
	title: string;
	type: string;
	editable: boolean;
	required: boolean;
	multiple: boolean;
	settings: Record<string, unknown>;
	value: unknown;
};

type OpenFieldRequest = {
	entityKey: string;
	fieldName: string;
	title: string;
	valueId?: number;
	valueIds?: number[];
	anchor: HTMLElement;
};

type ValueClickRequest = {
	entityKey: string;
	fieldName: string;
	valueId: number;
	anchor: HTMLElement;
};

type FieldsSetPopupOptions = {
	dataSource: RelatedFieldsDataSource;
	typeIds: number[];
	titles: Record<number, string>;
	scopeCaption: ViewScope;
};

type ViewScope = 'P' | 'C' | 'CUSTOM';

type FieldWindowOptions = {
	dataSource: RelatedFieldsDataSource;
	entityKey: string;
	fieldName: string;
	title: string;
	valueId?: number;
	returnFocusTo: HTMLElement;
};

type DataSourceRefusal = {
	errors: Array<{
		message: string;
		code?: string;
	}>;
};

type MultifieldItem = {
	id?: number;
	value: string;
	valueType: string;
	countryCode?: string;
};

type Relation = {
	typeIds: number[];
	titles: Record<number, string>;
};

declare namespace BX.Crm.RelatedFields {
	/**
	 * The view "Groups by type" of the values of a related entity: the head values under the name, the marks
	 * (list values), the values with an icon (multifields, users), the other fields "label value", the address
	 * block of the card, then "+ Add information" with the empty fields. The view opens nothing itself: a click
	 * goes to the caller.
	 */
	class FieldsView {
		constructor(options: FieldsViewOptions);
		static findLive(entityKey: string): FieldsView | null;
		render(): HTMLElement;
		refresh(): void;
		getRowNode(fieldName: string, valueId?: number): HTMLElement | null;
		getAddInfoNode(): HTMLElement | null;
		getNameNode(): HTMLElement | null;
		destroy(): void;
	}

	/**
	 * The popup "Which fields to show" on the native BX.UI.CheckboxList: a section for each type of the
	 * relation, the search, "Default", "Save" and "Cancel", the caption of the place of the set above the
	 * footer. "Save" writes the changed sections in one call; the popup waits for the answer and shows a
	 * refusal in itself. One popup on the page: opening a new one closes the former.
	 */
	class FieldsSetPopup {
		/**
		 * Fulfilled after "Save" has written the set, or when no section has changed (nothing is written).
		 * "Cancel", the cross, Esc and a click outside leave it pending.
		 */
		static open(options: FieldsSetPopupOptions): Promise<void>;
		constructor(options: FieldsSetPopupOptions);
	}

	/**
	 * The window of one field: the AIR dialog with the control of the field by its descriptor. "Save" writes the
	 * field with saveField of the source and redraws the live view of the entity; "Cancel", the cross and Esc write
	 * nothing. One window on the page: while it is open, another open gives the focus back to it; a click outside
	 * does not close it. The width of the window follows its control. The window stays in the visible area: a high or a
	 * wide control scrolls in its body.
	 */
	class FieldWindow {
		constructor(options: FieldWindowOptions);
		static open(options: FieldWindowOptions): FieldWindow;
		close(): void;
	}
}

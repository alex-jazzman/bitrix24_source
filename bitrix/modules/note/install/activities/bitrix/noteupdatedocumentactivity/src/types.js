// @flow

/** A document field the action may write, as `getDocumentFields()` of the document type declares it. */
export type DocumentField = {
	Name: string;
	Type: string;
	Editable?: boolean;
	Multiple?: boolean;
	Required?: boolean;
	Options?: { [key: string]: mixed };
	Settings?: { [key: string]: mixed };
};

export type FieldsOptions = {
	documentType: Array<string>;
	fields: { [code: string]: DocumentField };
	addFieldCaption: string;
};

export type FieldsProperty = {
	Name: string;
	FieldName: string;
	Type: string;
	CustomType: string;
	Required?: boolean;
	Options: FieldsOptions;
};

/** What the settings panel hands a custom control renderer: the map entry plus its saved value. */
export type FieldsControl = {
	controlId: string;
	fieldName: string;
	property: FieldsProperty;
	value: { [code: string]: mixed } | null;
};

/** A field that is not on the list yet, so the add menu may offer it. */
export type AvailableField = {
	code: string;
	field: DocumentField;
};

/** The part of a main.popup MenuItem a picked item needs: closing the menu it belongs to. */
export type PickedMenuItem = {
	getMenuWindow: () => { close: () => void };
};

// The values of BX.UI.EntityConfigScope: personal, common, custom view
export type ViewScope = 'P' | 'C' | 'CUSTOM';

// An element of the block data values; an empty one has value null and display ''
export type RelatedValue = {
	name: string,
	title: string,
	// a value of the field type dictionary; a type outside it makes the value read-only
	type: string,
	value: unknown,
	display: string,
	editable: boolean,
	// shown under the name of the entity
	head?: boolean,
	// the settings of the view of the value: the address types of an address ({types: {<ID>: {ID, DESCRIPTION}}})
	settings?: Record<string, unknown>,
	// the address of the link of the value where the view of the card shows a link: http(s) or a path from the root
	href?: string,
};

// A multifield value of the view: value is the text to show
export type MultifieldValue = {
	id: number,
	value: string,
	valueType: string,
};

// A multifield value of a descriptor and of a write; without id it is a new value
export type MultifieldItem = {
	id?: number,
	value: string,
	valueType: string,
	countryCode?: string,
};

export type RelatedEntity = {
	key: string,
	typeId: number,
	id: number,
	title: string,
	canEdit: boolean,
	hidden: boolean,
	values: RelatedValue[],
	// a key exists only if the multifield type is available to the entity
	multifields: Record<string, MultifieldValue[]>,
};

// An item of the set popup; isDefault marks an item of the start set
export type FieldInfo = {
	name: string,
	title: string,
	type: string,
	isDefault: boolean,
};

export type FieldDescriptor = {
	name: string,
	title: string,
	type: string,
	editable: boolean,
	required: boolean,
	multiple: boolean,
	settings: Record<string, unknown>,
	value: unknown,
};

export type Relation = {
	typeIds: number[],
	titles: Record<number, string>,
};

// The rejection of loadDescriptors, saveField and saveSet: the shape of a BX.ajax.runAction failure
export type DataSourceRefusal = {
	errors: Array<{ message: string, code?: string }>,
};

// The caller gives the data and does the requests; the core makes none itself
export type RelatedFieldsDataSource = {
	getEntities(): RelatedEntity[],
	getSet(typeId: number): string[],
	getSelectable(typeId: number): FieldInfo[],
	loadDescriptors(entityKey: string): Promise<FieldDescriptor[]>,
	saveField(entityKey: string, values: Record<string, unknown>): Promise<RelatedEntity>,
	// the changed sections only, in one write; null brings the start set back (the key of the set is removed)
	saveSet(sets: Record<number, string[] | null>): Promise<void>,
};

import { type HeaderElementValue } from '../../const/element';

export type ObjectType = 'document' | 'board';

export type CompositionMode = 'view' | 'edit';

export type CompositionObject = {
	id: number,
	name: string,
	uniqueCode: string,
	extension: string,
};

export type CompositionUrls = {
	unifiedLink: string,
	/** Empty when the opening hands out no downloading at all. */
	download: string,
};

export type CompositionAccess = {
	controlType: string,
};

export type EditorItem = {
	code: string,
	name: string,
	isDefault: boolean,
};

/**
 * Why the portal keeps a viewing from turning into editing: a restricted format or an exhausted
 * personal quota. The words come from the server together with the code the transports read.
 */
export type EditRefusal = {
	code: string,
	message: string,
};

export type CompositionModel = {
	elements: HeaderElementValue[],
	objectType: ObjectType,
	mode: CompositionMode,
	object: CompositionObject,
	urls: CompositionUrls,
	access: CompositionAccess,
	editors: EditorItem[],
	/** `null` while nothing of the portal itself stands in the way of editing. */
	editRefusal?: EditRefusal | null,
	fileChat?: { fileId: number } | null,
};

export type CompositionState = {
	composition: CompositionModel | null,
};

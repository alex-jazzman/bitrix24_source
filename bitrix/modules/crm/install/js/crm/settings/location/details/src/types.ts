export type LocationFields = {
	code: string,
	sort: string,
	parentId: string,
	typeId: string,
	latitude: string,
	longitude: string,
};

export type LocationName = { name: string, shortName: string };
export type LocationOption = { id: string | number, title: string };
export type ServiceOption = { id: string | number, code: string };
export type ExternalRow = {
	id?: string | number,
	key: string,
	serviceId: string,
	xmlId: string,
	removed?: boolean,
};

export type LocationBootstrap = {
	id?: string | number,
	fields: LocationFields,
	names: Record<string, LocationName>,
	languages: Array<LocationOption>,
	typeOptions: Array<LocationOption>,
	serviceOptions: Array<ServiceOption>,
	external: Array<{ id: string | number, serviceId: string | number, xmlId: string }>,
	urls: { listUrl: string, editUrlTemplate: string, returnUrl: string },
};

export type LocationDraft = {
	id?: string | number,
	fields: LocationFields,
	names: Record<string, LocationName>,
	external: ExternalRow[],
};

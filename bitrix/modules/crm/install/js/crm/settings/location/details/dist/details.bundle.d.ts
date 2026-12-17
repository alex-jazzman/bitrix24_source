/* eslint-disable */
type LocationBootstrap = {
	id?: string | number;
	fields: LocationFields;
	names: Record<string, LocationName>;
	languages: Array<LocationOption>;
	typeOptions: Array<LocationOption>;
	serviceOptions: Array<ServiceOption>;
	external: Array<{
		id: string | number;
		serviceId: string | number;
		xmlId: string;
	}>;
	urls: {
		listUrl: string;
		editUrlTemplate: string;
		returnUrl: string;
	};
};

type LocationFields = {
	code: string;
	sort: string;
	parentId: string;
	typeId: string;
	latitude: string;
	longitude: string;
};

type LocationName = {
	name: string;
	shortName: string;
};

type LocationOption = {
	id: string | number;
	title: string;
};

type ServiceOption = {
	id: string | number;
	code: string;
};

type NativeParentSelectorOptions = {
	containerId: string;
	controlId: string;
};

declare namespace BX.Crm.Settings.Location.Details {
	function mount(container: HTMLElement, bootstrap: LocationBootstrap, selector: NativeParentSelectorOptions): void;
}

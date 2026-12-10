export type RightsTaskDto = {
	ID: string,
	NAME: string,
	TITLE: string,
};

export type RightOnObjectDto = {
	ACCESS_CODE: string,
	TASK_ID: string,
	READ_ONLY?: boolean,
	TASK: RightsTaskDto | null,
};

/**
 * Every access code carries a list of its rights; the legacy popup took the last one.
 */
export type RightsByAccessCodeDto = Record<string, RightOnObjectDto[] | Record<string, RightOnObjectDto>>;

export type AccessCodeNameDto = {
	provider?: string,
	name: string,
};

export type AccessCodeNamesDto = Record<string, AccessCodeNameDto>;

export type RightsTasksDto = Record<string, RightsTaskDto>;

export type StorageRightsDto = {
	storage: {
		id: number,
		name: string,
	},
	systemFolders: {
		show: boolean,
		names: string[],
	},
	showExtendedRights: boolean,
	rights: RightsByAccessCodeDto,
	accessCodeNames: AccessCodeNamesDto,
	tasks: RightsTasksDto,
};

export type ObjectRightsDto = {
	object: {
		name: string,
	},
	rights: RightsByAccessCodeDto,
	accessCodeNames: AccessCodeNamesDto,
	tasks: RightsTasksDto,
};

/**
 * The server reads `right.id` only; the rest is kept for format compatibility with the legacy popup.
 */
export type RightsEntryDto = {
	item: {
		id: string,
		name: string,
		avatar: null,
	},
	type: 'group',
	right: {
		id: string,
		title: string,
	},
};

export type RightsMapDto = Record<string, RightsEntryDto>;

export type SaveStorageDto = {
	storageId: number,
	isChangedRights: 0 | 1,
	showExtendedRights: 0 | 1,
	setRightsOnPseudoSystemFolders: 0 | 1,
	storageNewRights: RightsMapDto,
};

export type SaveObjectDto = {
	objectId: number,
	objectNewRights: RightsMapDto,
	detachedRights: RightsMapDto,
};

export type RightsRawError = {
	message?: string,
	code?: string | number,
};

export type RightsRawResponse = {
	status?: string,
	message?: string,
	errors?: RightsRawError[],
};

export type RightsResult<Data> =
	| { status: 'success', data: Data }
	| { status: 'error' | 'denied', errorMessage: string };

export type AuditStateDto =
	| 'ok'
	| 'empty'
	| 'disabled'
	| 'license_unavailable'
	| 'access_denied'
	| 'temporary_error'
;

export type AuditInitiatorDto = {
	type: string,
	id: string,
	name: string,
	avatar?: string | null,
};

export type AuditContextDto = {
	type: string,
	entityType: string | null,
	entityId: string | null,
	entityName: string | null,
};

export type AuditTargetDto = {
	type: string,
	id: string,
	name: string,
};

export type AuditStorageDto = {
	id: number | null,
	name: string | null,
};

export type AuditListItemDto = {
	id: number,
	eventCode: string,
	occurredAt: string,
	initiator: AuditInitiatorDto,
	channel: string,
	context: AuditContextDto,
	target: AuditTargetDto,
	result: string,
	storage: AuditStorageDto,
};

export type AuditPageDto = {
	state: AuditStateDto,
	items: AuditListItemDto[],
	page: number,
	pageSize: number,
	total: number,
	hasNext: boolean,
};

export type AuditInitiatorFilterDto = {
	initiatorType: string,
	initiatorId: string,
};

export type AuditListRequestDto = {
	from?: string | null,
	to?: string | null,
	initiator?: AuditInitiatorFilterDto[],
	eventCode?: string[],
	targetType?: string[],
	storageId?: number[],
	channel?: string[],
	result?: string[],
	search?: string | null,
	page?: number,
	pageSize?: number,
};

export type AuditEndpointMap = {
	list?: string,
	get?: string,
	recordPageOpened?: string,
};

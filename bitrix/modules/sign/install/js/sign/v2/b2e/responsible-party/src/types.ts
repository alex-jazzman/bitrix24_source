export type ResponsiblePartyOptions = {
	context?: string,
};

export type ResponsiblePartyValue = {
	entityType: string | null,
	entityId: number | null,
	taskEnabled: boolean,
	taskDeadlineDays: number | null,
};

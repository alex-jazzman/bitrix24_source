import { type UpdateResult } from 'tasks.v2.provider.service.task-service';

export type GanttLinksDto = { [ganttParentId: number]: GanttLinkType };

export type GanttLinkType = 'start_start' | 'start_finish' | 'finish_start' | 'finish_finish';

// A template parent travels through Template.update, so its rejection is readable only in the save result.
export type SetParentResult = {
	error?: ?string,
	result?: ?UpdateResult,
};

export type RelationMeta = {
	id: string,
	idsField: string,
	statusesField: string,
	containsField: string,
	relationToField: string,
	showCompletedField: string,
	controller: string,
	uniqueRight: string,
	addError: string,
	addErrorMany: string,
	overrideError: string,
	overrideErrorMany: string,
};

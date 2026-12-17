import type { StageDto } from 'tasks.v2.provider.service.group-service';

export type PushData = {
	USER_ID: number,
	TASK_ID: number,
	FROM_AI?: boolean,
	FROM_GROUP_ACTION?: boolean,
	AFTER: TaskPush,
	BEFORE: TaskPush,
};

// The sprint lifecycle names a group, never a task: PushService::sendUpdateSprintEvent puts the
// sprint and its group into the params, and the push travels on the CPullWatch tag of the group.
export type SprintPush = {
	id: number,
	groupId: number,
};

export type UserOptionPush = {
	TASK_ID: number,
	USER_ID: number,
	OPTION: number,
	ADDED: boolean,
};

// The add push has no BEFORE, and its AFTER may carry only a part of the fields.
export type TaskAddPush = {
	TASK_ID: number,
	AFTER: Partial<TaskPush>,
};

export type TaskPush = {
	TITLE: string,
	PRIORITY: number,
	// Partial updates may omit the creator id.
	CREATED_BY?: number,
	RESPONSIBLE_ID: number,
	DEADLINE: number,
	START_DATE_PLAN: number,
	END_DATE_PLAN: number,
	GROUP_ID: number,
	FLOW_ID: number,
	STAGE: number,
	STAGE_INFO: StageDto,
	STATUS: number,
	ACCOMPLICES: string,
	AUDITORS: string,
	TAGS: string,
	UF_TASK_WEBDAV_FILES: string | false,
	UF_CRM_TASK_ADDED: string | false,
	UF_CRM_TASK_DELETED: string | false,
	TIME_ESTIMATE: number,
	PARENT_ID: number,
	MARK: string,
	TASK_CONTROL: boolean,
	taskRequireResult: string,
	taskChecklistAutonumbering?: 'Y' | 'N',
	taskRequireDeadlineChangeReason: boolean,
};

export type StartTimerPush = {
	taskId: number,
	timeElapsed: number,
	timerStartedAtTs: number,
	timeSpentInLogs: number,
	timeEstimate: number,
};

export type StopTimerPush = {
	taskId: number,
	timeElapsed: {[key: number]: number},
	userId: number,
};

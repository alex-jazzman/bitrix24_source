import { type UserDto } from 'tasks.v2.provider.service.user-service';
import { type TaskModel } from 'tasks.v2.model.tasks';

export type HideCompleted = {
	task: boolean,
	template: boolean,
};

export type InterfaceModelParams = {
	currentUser: UserDto,
	stateFlags: StateFlags,
	templateStateFlags: StateFlags,
	deadlineUserOption: DeadlineUserOption,
	userOptions: {
		fullCard: FullCardOptions | false,
		filesViewMode?: FilesViewMode | false,
		hideCompleted?: HideCompleted,
	},
	taskUserFieldScheme: UserFieldScheme[],
	templateUserFieldScheme: UserFieldScheme[],
};

export type InterfaceModelState = {
	currentUserId: number,
	titleFieldOffsetHeight: ?number,
	stateFlags: StateFlags,
	templateStateFlags: StateFlags,
	deadlineUserOption: DeadlineUserOption,
	deletingCheckListIds: { [key: number | string ]: number | string },
	disableCheckListAnimations: boolean,
	checkListCompletionCallbacks: CheckListCompletionCallbacks,
	draggedCheckListId: ?number | ?string,
	taskUserFieldScheme: UserFieldScheme[],
	templateUserFieldScheme: UserFieldScheme[],
	taskWithActiveTimer: ?TaskModel,
	fullCardWidth: ?number,
	taskListOptions: TaskListOptions,
	filesViewMode: FilesViewMode,
	hideCompleted: HideCompleted,
};

export type DeadlineUserOption = {
	id: number,
	userId: number,
	defaultDeadlineInSeconds: number,
	isExactDeadlineTime: boolean,
	defaultDeadlineDate: string,
	canChangeDeadline: boolean,
	maxDeadlineChangeDate: string,
	maxDeadlineChanges: number,
	requireDeadlineChangeReason: boolean,
};

type FullCardOptions = {
	cardWidth?: number,
	taskListOptions?: TaskListOptions,
}

export type CheckListCompletionCallbacks = { [id: string]: CheckListCompletionCallback };

export type CheckListCompletionCallback = () => void;

export type StateFlags = {
	needsControl: boolean,
	matchesWorkTime: boolean,
	allowsTimeTracking: boolean,
	defaultRequireResult: boolean,
};

export type FilesViewMode = 'tile' | 'list';

export type TaskListOptions = {
	showCompletedSubTasks: boolean,
	showCompletedRelatedTasks: boolean,
	showCompletedGantt: boolean,
	showSubTasks: boolean,
	showSubTemplates: boolean,
};

export type UserFieldScheme = {
	id: number,
	entityId: string,
	fieldName: string,
	userTypeId: string,
	multiple: boolean,
	mandatory: boolean,
	editFormLabel: string,
	value: any,
	hidden: boolean,
};

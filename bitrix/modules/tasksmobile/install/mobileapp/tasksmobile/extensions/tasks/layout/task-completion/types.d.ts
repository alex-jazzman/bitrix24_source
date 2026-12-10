import type { ChecklistOnCompleteVariant } from 'tasks/layout/checklist-on-complete';

export type TaskCompletionCallbacks = {
	focusChecklist?: () => Promise<void> | void,
	onCompletionStarted?: () => Promise<void> | void,
	refreshTask?: () => Promise<void> | void,
};

export type TaskCompletionCoordinatorOptions = {
	actionId: string,
	showCompletionFeedback: (layoutWidget?: LayoutWidget) => void,
	showParentTaskAlert: (parentTask: TaskReduxModel) => void,
};

type TaskCompletionAnalyticsLabel = Record<string, unknown>;

type TaskCompletionActionPayload = {
	taskId: number,
	completeWithChecklist: boolean,
	analyticsLabel: TaskCompletionAnalyticsLabel,
};

export type TaskCompletionResponse = {
	meta?: {
		requestStatus?: string,
	},
	payload?: {
		status?: string,
		data?: {
			isSuccess?: boolean,
			areAllSubtasksCompleted?: boolean,
			parentTask?: TaskReduxModel,
			task?: TaskReduxModel,
		},
		errors?: unknown[],
	},
	errors?: unknown[],
};

export type TaskCompletionOutcome =
	| Readonly<{ action: 'complete', response: TaskCompletionResponse }>
	| Readonly<{ action: 'return' }>
	| Readonly<{
		action: 'failed',
		response?: TaskCompletionResponse,
		error?: unknown,
	}>
;

type ChecklistRequest = {
	action: 'tasksmobile.Task.get',
	options: {
		taskId: number,
		params: {
			MARKED_AS_VIEWED: 'N',
			WITH_CHECKLIST_DATA: 'Y',
		},
	},
};

type ChecklistResponse = {
	status?: string,
	data?: {
		checklist?: {
			tree?: unknown,
		},
	},
};

type DodOptions = {
	userId: number,
	taskId: number,
	groupId: number,
	parentWidget?: LayoutWidget,
	dodTypes: unknown[],
	activeTypeId?: number | null,
	onClose: () => void,
	onComplete: () => Promise<void>,
};

type ChecklistOnCompleteApi = {
	open: (options: {
		projection: ChecklistProjection,
		parentWidget?: LayoutWidget,
		onReturn: () => Promise<void> | void,
		onComplete: (
			variant?: ChecklistOnCompleteVariant,
			drawerWidget?: LayoutWidget | null,
		) => Promise<TaskCompletionResponse | null>,
	}) => Promise<TaskCompletionOutcome>,
};

type ToastOptions = {
	code?: string,
	message?: string,
};

export type TaskCompletionCoordinatorDependencies = {
	AppRatingClient: {
		increaseTaskCompletedCounter: () => Promise<void>,
		tryOpenAppRatingAfterTaskCompleted: (options: { parentWidget?: LayoutWidget }) => void,
	},
	Dod: {
		show: (options: DodOptions) => Promise<void>,
	},
	Loc: {
		getMessage: (messageId: string) => string,
	},
	complete: (payload: TaskCompletionActionPayload) => unknown,
	dispatch: (action: unknown) => Promise<TaskCompletionResponse>,
	env: {
		isAdmin: boolean,
		userId: number | string,
	},
	executeIfOnline: <T>(callback: () => Promise<T>, layoutWidget?: LayoutWidget) => Promise<T>,
	executeTaskAction: (request: ChecklistRequest) => Promise<ChecklistResponse>,
	loadChecklistOnComplete: () => Promise<ChecklistOnCompleteApi | undefined>,
	logError: (error: unknown) => void,
	notifyFailure: () => void,
	projectChecklistTree: (checklistTree: ChecklistTreeInput) => ChecklistProjection,
	selectIsCreator: (task: TaskReduxModel) => boolean,
	showErrorToast: (options: ToastOptions, layoutWidget?: LayoutWidget) => void,
	showSafeToast: (options: ToastOptions, layoutWidget?: LayoutWidget) => void,
	tasksUpserted: (payload: {
		tasks: TaskReduxModel[],
		ownerId?: number,
	}) => unknown,
};

export type TaskCompletionExecutionParams = {
	task: TaskReduxModel,
	layoutWidget?: LayoutWidget,
	analyticsLabel: TaskCompletionAnalyticsLabel,
	completeWithChecklist: boolean,
	showGenericErrorOnFailure: boolean,
};

export type TaskCompletionExecutorDependencies = Pick<
	TaskCompletionCoordinatorDependencies,
	'AppRatingClient' | 'complete' | 'dispatch' | 'logError' | 'showErrorToast' | 'tasksUpserted'
> & Pick<
	TaskCompletionCoordinatorOptions,
	'showCompletionFeedback' | 'showParentTaskAlert'
>;

export type DodCompletionGateParams = {
	task: TaskReduxModel,
	layoutWidget?: LayoutWidget,
	onComplete: () => Promise<TaskCompletionOutcome>,
};

export type DodCompletionGateDependencies = Pick<
	TaskCompletionCoordinatorDependencies,
	'Dod' | 'env' | 'logError'
>;

export type TaskCompletionCoordinatorServices = Pick<
	TaskCompletionCoordinatorDependencies,
	| 'Loc'
	| 'env'
	| 'executeIfOnline'
	| 'executeTaskAction'
	| 'loadChecklistOnComplete'
	| 'logError'
	| 'notifyFailure'
	| 'projectChecklistTree'
	| 'selectIsCreator'
	| 'showErrorToast'
	| 'showSafeToast'
> & {
	completionExecutor: {
		execute: (params: TaskCompletionExecutionParams) => Promise<TaskCompletionOutcome>,
	},
	dodCompletionGate: {
		run: (params: DodCompletionGateParams) => Promise<TaskCompletionOutcome>,
	},
};

export type TaskCompletionRequest = {
	task: TaskReduxModel,
	layoutWidget?: LayoutWidget,
	callbacks?: TaskCompletionCallbacks,
	analyticsLabel?: TaskCompletionAnalyticsLabel,
};

export class TaskCompletionCoordinator
{
	constructor(
		options: TaskCompletionCoordinatorOptions,
		dependencies?: TaskCompletionCoordinatorDependencies,
	);

	complete(request: TaskCompletionRequest): Promise<TaskCompletionOutcome>;
}

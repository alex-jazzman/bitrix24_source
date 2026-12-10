import {
	PushScheduleActionResponse,
	PushScheduleDto,
	PushScheduleSaveParams,
	PushScheduleSaveRuleDto,
} from './api';
import {
	IVacationClaimClient,
	PushScheduleVacationClaimResult,
} from './vacation-runtime';

export type { PushScheduleVacationClaimResult } from './vacation-runtime';

export type PushScheduleDraft = {
	automaticEnabled: boolean;
	rules: Array<PushScheduleSaveRuleDto>;
	exceptionSourceIds: Array<string>;
};

export type PushScheduleConflict = {
	currentRevision: number;
};

export type PushScheduleStateValue = {
	snapshot: PushScheduleDto | null;
	draft: PushScheduleDraft | null;
	draftBaseRevision: number | null;
	conflict: PushScheduleConflict | null;
	isSynchronized: boolean;
	shouldClose: boolean;
	lastErrorCode: string | number | null;
};

export type PushScheduleStateChange =
	'hydrate'
	| 'refresh'
	| 'startEditing'
	| 'draft'
	| 'save'
	| 'conflict'
	| 'automaticUnavailable'
	| 'featureDisabled'
	| 'saveFailure'
	| 'rebase'
	| 'discard'
	| 'unknown'
;

export type PushScheduleStateListener = (
	state: PushScheduleStateValue,
	changeType: PushScheduleStateChange,
) => void;

export interface INotificationScheduleStorage
{
	getSnapshot(): PushScheduleDto | null;
	setSnapshot(snapshot: PushScheduleDto): void;
	isValidSnapshot(snapshot: unknown): boolean;
}

export interface INotificationScheduleState
{
	getValue(): PushScheduleStateValue;
	getSnapshot(): PushScheduleDto | null;
	getDraft(): PushScheduleDraft | null;
	hydrate(snapshot: PushScheduleDto | null): boolean;
	applyRefreshSuccess(snapshot: PushScheduleDto): boolean;
	applyRefreshFailure(errorCode: string | number): boolean;
	startEditing(): PushScheduleDraft | null;
	setDraft(draft: PushScheduleDraft): boolean;
	getSaveParams(): PushScheduleSaveParams | null;
	getRetrySaveParams(): PushScheduleSaveParams | null;
	applySaveSuccess(snapshot: PushScheduleDto, preserveDraft?: boolean): boolean;
	applyConflict(snapshot: PushScheduleDto): boolean;
	applyAutomaticModeUnavailable(snapshot: PushScheduleDto): boolean;
	applyFeatureDisabled(): boolean;
	applySaveFailure(errorCode: string | number): boolean;
	rebase(options?: { pendingDeleteRuleId?: number | null }): boolean;
	discard(): boolean;
	canSave(): boolean;
	subscribe(listener: PushScheduleStateListener): () => void;
}

export interface INotificationScheduleExecutor
{
	enableJson(): INotificationScheduleExecutor;
	setTimeoutHandler(timeout: number, callback: () => void): INotificationScheduleExecutor;
	setNetworkErrorHandler(callback: () => void): INotificationScheduleExecutor;
	setSkipDuplicateRequests(): INotificationScheduleExecutor;
	call(useCache?: boolean): Promise<PushScheduleActionResponse<unknown>>;
}

export type NotificationScheduleExecutorFactory = (
	action: string,
	options: Record<string, unknown>,
) => INotificationScheduleExecutor;

export type NotificationScheduleServiceOptions = {
	state?: INotificationScheduleState;
	storage?: INotificationScheduleStorage;
	executorFactory?: NotificationScheduleExecutorFactory;
	requestTimeout?: number;
	vacationClaimClient?: IVacationClaimClient;
};

export type ScopedNotificationScheduleServiceOptions = {
	scopeResolver: () => string | null;
	serviceFactory: (scope: string | null) => INotificationScheduleService;
};

export interface INotificationScheduleService
{
	getState(): INotificationScheduleState;
	open(): NotificationScheduleOpenResult;
	refreshAvailability(): Promise<boolean>;
	refresh(): Promise<PushScheduleOperationResult>;
	startEditing(): PushScheduleDraft | null;
	setDraft(draft: PushScheduleDraft): boolean;
	save(): Promise<PushScheduleOperationResult>;
	saveParams(params: PushScheduleSaveParams): Promise<PushScheduleOperationResult>;
	retrySave(): Promise<PushScheduleOperationResult>;
	rebaseAndSave(): Promise<PushScheduleOperationResult>;
	claimVacationPopup(): Promise<PushScheduleVacationClaimResult>;
	confirmVacationPopup(absenceId: number): Promise<boolean>;
	discard(): void;
}

export type PushScheduleOperationResult = {
	success: boolean;
	errorCode: string | number | null;
	snapshot: PushScheduleDto | null;
};

export type NotificationScheduleOpenResult = {
	state: INotificationScheduleState;
	refreshPromise: Promise<PushScheduleOperationResult>;
};

import {
	PushScheduleActionResponse,
	PushScheduleVacationClaimDto,
} from './api';

export type PushScheduleVacationClaimResult = {
	success: boolean;
	errorCode: string | number | null;
	claim: PushScheduleVacationClaimDto | null;
};

export interface IVacationClaimExecutor
{
	enableJson(): IVacationClaimExecutor;
	setTimeoutHandler(timeout: number, callback: () => void): IVacationClaimExecutor;
	setNetworkErrorHandler(callback: () => void): IVacationClaimExecutor;
	setSkipDuplicateRequests(): IVacationClaimExecutor;
	call(useCache?: boolean): Promise<PushScheduleActionResponse<unknown>>;
}

export type VacationClaimExecutorFactory = (
	action: string,
	options: Record<string, unknown>,
) => IVacationClaimExecutor;

export type VacationClaimClientOptions = {
	executorFactory?: VacationClaimExecutorFactory;
	requestTimeout?: number;
};

export interface IVacationClaimClient
{
	claimVacationPopup(): Promise<PushScheduleVacationClaimResult>;
	confirmVacationPopup(absenceId: number): Promise<boolean>;
}

export type VacationJournalScope = {
	key: string;
	legacyKey: string;
};

export type VacationJournalRecord =
	| { absenceId: number; state: 'pending'; dateTo: string; serverConfirmed?: never }
	| { absenceId: number; state: 'presenting'; dateTo?: never; serverConfirmed?: never }
	| { absenceId: number; state: 'shown'; dateTo?: never; serverConfirmed: boolean };

export type VacationJournalRecords = Record<string, VacationJournalRecord>;

export type VacationJournalEnvelope = {
	version: 1;
	records: VacationJournalRecords;
};

export type VacationJournalAdapterSnapshot =
	| { status: 'empty' }
	| { status: 'available'; envelope: unknown }
	| { status: 'unavailable' };

export interface IVacationJournalAdapter
{
	read(key: string): Promise<VacationJournalAdapterSnapshot>;
	write(key: string, envelope: VacationJournalEnvelope): Promise<boolean>;
}

export type VacationJournalStorage = {
	get(key: string): unknown;
	set(key: string, value: string): unknown;
};

export type VacationJournalAdapterOptions = {
	storageFactory?: () => VacationJournalStorage;
};

export type LegacyClaimSnapshot =
	| { status: 'empty' }
	| { status: 'available'; claim: unknown }
	| { status: 'unavailable' };

export interface ILegacyClaimReader
{
	read(key: string): Promise<LegacyClaimSnapshot>;
}

export type LegacyClaimReaderOptions = {
	storageFactory?: () => Pick<VacationJournalStorage, 'get'>;
};

export type VacationJournalOptions = {
	adapter?: IVacationJournalAdapter;
	legacyReader?: ILegacyClaimReader;
	scopeResolver?: () => VacationJournalScope | null;
};

export type VacationJournalSnapshot =
	| { status: 'empty' | 'available'; records: VacationJournalRecords }
	| { status: 'unavailable' };

export interface IVacationJournal
{
	resolveScope(): VacationJournalScope | null;
	read(scope: VacationJournalScope | null): Promise<VacationJournalSnapshot>;
	ensurePending(scope: VacationJournalScope, claim: PushScheduleVacationClaimDto): Promise<boolean>;
	markPresenting(scope: VacationJournalScope, absenceId: number): Promise<boolean>;
	markShown(scope: VacationJournalScope, absenceId: number): Promise<boolean>;
	markConfirmed(scope: VacationJournalScope, absenceId: number): Promise<boolean>;
}

export type VacationPopupClass = new (props: {
	dateTo: string;
	onDismiss: () => unknown;
	onConfigure: () => Promise<void>;
}) => LayoutComponent;

export type VacationPopupPresentation = {
	ready: Promise<void>;
	show(): Promise<void>;
	close(): Promise<void> | void;
};

export type VacationPopupOpenParams = {
	rootContext: PageManager;
	scope: VacationJournalScope;
	claim: PushScheduleVacationClaimDto;
};

export type VacationPopupCoordinatorDependencies = {
	claimClient: IVacationClaimClient;
	journal: IVacationJournal;
	getRootContext: () => PageManager | null;
	openPopup: (params: VacationPopupOpenParams) => VacationPopupPresentation;
	isSupported: () => boolean;
	cooldownStore?: IVacationCooldownStore;
	now?: () => number;
	negativeCooldownMs?: number;
};

export type VacationCooldownStoreOptions = {
	storageFactory?: () => VacationJournalStorage;
	now?: () => number;
	/** Cap of a refusal cooldown; NO_ACTIVE_VACATION and ALREADY_CLAIMED also end at the device midnight. */
	negativeCooldownMs?: number;
};

export type VacationCooldown = {
	blocked: boolean;
	record: { reason?: string; attempt?: number; until?: number } | null;
	/** The stored value seen by read, undefined when the storage failed. */
	serialized?: string | null;
};

export interface IVacationCooldownStore
{
	read(scope: VacationJournalScope): Promise<VacationCooldown>;
	write(
		scope: VacationJournalScope,
		reason: string | null,
		receivedAt: number,
		cooldown: VacationCooldown,
	): Promise<void>;
	reset(scope: VacationJournalScope): Promise<void>;
}

export type VacationPopupCoordinatorOptions = Partial<Omit<VacationPopupCoordinatorDependencies, 'getRootContext'>> & {
	getRootContext: () => PageManager | null;
};

export type VacationPopupMessage = {
	type: 'ready' | 'show' | 'shown' | 'failed' | 'closed' | 'close';
	requestId: string;
	scopeKey: string;
};

export type VacationPopupEvents = {
	addCustomEvent(name: string, callback: (message?: VacationPopupMessage) => void): void;
	removeCustomEvent(name: string, callback: (message?: VacationPopupMessage) => void): void;
	postComponentEvent(name: string, args: VacationPopupMessage[], componentCode?: string): void;
};

export type VacationPopupRequestStore = {
	set(key: string, value: string | null): Promise<void>;
	getSync(key: string): string | null;
};

export type VacationPopupPresenterOptions = VacationPopupOpenParams & {
	store: VacationPopupRequestStore;
	events?: VacationPopupEvents;
	requestId?: string;
};

export type VacationPopupScreenOptions = {
	widget: LayoutWidget;
	params: { requestId: string; scopeKey: string; dateTo: string };
	events: VacationPopupEvents;
	store: VacationPopupRequestStore;
	loadPopup: () => Promise<VacationPopupClass | null>;
	getTitle: () => string;
	resolveScope: () => VacationJournalScope | null;
	loadSettingsPage: () => Promise<{
		title: string;
		componentFactory(props: { layout: LayoutWidget; scrollToExceptions: boolean }): LayoutComponent;
	} | null>;
};

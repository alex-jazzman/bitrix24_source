export type PushDeviceTimeContextDto = {
	timeZoneId: string | null;
	timeZoneOffsetMinutes: number | null;
};

export type PushDeviceTimeContextSyncState = {
	observedTimeZoneId: string | null;
	confirmedTimeZoneId: string | null;
	observedTimeZoneOffsetMinutes: number | null;
	confirmedTimeZoneOffsetMinutes: number | null;
	confirmedAt: number | null;
	hasConfirmation: boolean;
	pending: boolean;
};

export type PushDeviceTimeContextRetry = {
	context: PushDeviceTimeContextDto;
	stateKey: string | null;
	failures: number;
	startedAt: number;
	interval: number;
};

export interface IPushDeviceTimeContextStorage
{
	getObject(key: string, fallback?: object | null): object | null;
	setObject(key: string, value: object): void;
}

export type PushDeviceTimeContextResolver = () => PushDeviceTimeContextDto;

export type PushDeviceTimeContextSyncOptions = {
	storage?: IPushDeviceTimeContextStorage;
	resolver?: PushDeviceTimeContextResolver;
	now?: () => number;
	userId?: string | number | null;
	userIdResolver?: () => string | number | null | undefined;
};

export interface IPushDeviceTimeContextSync
{
	observe(): PushDeviceTimeContextDto;
	getContextForSynchronization(): PushDeviceTimeContextDto | null;
	markAttempt(context: PushDeviceTimeContextDto): void;
	appendToRequest(
		requestData: Record<string, unknown>,
		context: PushDeviceTimeContextDto,
	): Record<string, unknown>;
	handleResponse(context: PushDeviceTimeContextDto, response: PushDeviceRegistrationResponse): void;
	markPending(context?: PushDeviceTimeContextDto | null): boolean;
}

export type PushDeviceRegistrationResponse = {
	time_zone_status?: 'stored' | 'cleared';
	register_token?: string;
	data?: {
		time_zone_status?: 'stored' | 'cleared';
		register_token?: string;
	};
};

export type PushTokenRegistrationOptions = {
	force?: boolean;
	timeContext?: PushDeviceTimeContextDto | null;
};

export type PushTokenRegistrationResult = {
	skipped: boolean;
};

export type PushTokenRegistrationCoordinatorOptions = {
	application: {
		getPlatform(): string;
		registerPushNotifications(callback: (data: unknown) => void): void;
		registerVoipNotifications?: () => Promise<{ token?: string }>;
	};
	device: {
		uuid: string;
		model: string;
	};
	sync: IPushDeviceTimeContextSync;
	request(data: Record<string, unknown>): Promise<PushDeviceRegistrationResponse>;
	getAppId(): string;
	isRegistered(): boolean;
	markRegistered(): void;
	registrationTimeout?: number;
	setTimeout?: (callback: () => void, timeout: number) => unknown;
	clearTimeout?: (timeoutId: unknown) => void;
};

import { MediaKind, MediaLogLevel } from './const';

export type MediaLogLevelType = typeof MediaLogLevel[keyof typeof MediaLogLevel];
export type MediaKindType = typeof MediaKind[keyof typeof MediaKind];

export type MediaTrace = {
	source: string,
	reason?: string,
};

export type MediaLogRecord = {
	event: string,
	level: string,
	kind?: string,
	source?: string,
	reason?: string,
	ts?: number,
	message?: string,
	[field: string]: unknown,
};

export type MediaLogEntry = {
	event: string,
	level?: string,
	kind?: string,
	source?: string,
	reason?: string,
	ts?: number,
	message?: string,
	[field: string]: unknown,
};

export type MediaLogContext = {
	callUuid: string,
	userId: number,
	engine: 'bitrix' | 'serverPlain' | 'legacy',
	isDesktop: boolean,
	desktopApi: number | null,
};

export type MediaLogSink = {
	deliver(record: MediaLogRecord): void,
};

export type DeviceDescription = {
	label: string,
	deviceId: string,
	groupId: string,
	readyState?: string,
	enabled?: boolean,
	muted?: boolean,
};

export type ErrorDescription = {
	name: string,
	message: string,
	constraint: string | null,
};

type UploadWatchRequestId = number;

type UploadErrorCodeType = 'UPLOAD_NO_RESPONSE';

type UploadIdleWatchdogLogger = {
	info: (...args: unknown[]) => void,
	warn: (...args: unknown[]) => void,
};

type UploadIdleWatchdogOptions = {
	timeoutMs?: number,
	lateToleranceMs?: number,
	logger?: UploadIdleWatchdogLogger,
};

type UploadStallReport = {
	taskId: string,
	// "<first byte>-<last byte>" of the chunk
	range: string,
	sent: number,
	total: number,
	agentIdleMs: number,
	taskIdleMs: number,
	stalledCount: number,
};

type UploadIdleWatchdogWatchParams = {
	taskId: string,
	start: number,
	end: number,
	total: number,
	onStall: (report: UploadStallReport) => void,
};

type UploadWatchedRequest = UploadIdleWatchdogWatchParams & {
	sentAt: number,
	loaded: number,
	lastProgressAt: number,
};

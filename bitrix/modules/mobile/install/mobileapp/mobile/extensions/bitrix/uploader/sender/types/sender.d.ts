type UploadProgressEvent = {
	loaded: number,
	total?: number,
};

type FileDataSenderResponse = {
	status: string,
	data?: {
		token?: string,
		[key: string]: unknown,
	},
	errors?: Array<{ code: string | number, message?: string }>,
};

type FileDataSenderError = {
	code: number,
	message: string,
	response: FileDataSenderResponse,
};

// sent instead of the commit of a Disk file when the auto commit is disabled
type DiskCommitDeferredPayload = {
	commitConfig: Record<string, unknown>,
	rollbackConfig: Record<string, unknown>,
	token: string,
};

type FileDataSenderXhr = {
	abort: () => void,
};

type FileDataSenderEvents = {
	progress: [UploadProgressEvent],
	// the first response of the request, a success or a failure
	chunkResponse: [],
	chunkUploaded: [FileDataSenderResponse],
	committed: [FileDataSenderResponse | DiskCommitDeferredPayload],
	newToken: [string],
	error: [FileDataSenderError],
	failed: [FileDataSenderResponse],
};

declare interface IFileDataSender {
	on<T extends keyof FileDataSenderEvents>(
		eventName: T,
		handler: (...args: FileDataSenderEvents[T]) => void,
	): this;
	send(): void;
	abort(): boolean;
}

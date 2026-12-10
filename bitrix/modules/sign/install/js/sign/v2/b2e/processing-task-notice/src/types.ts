export type ProcessingTaskNoticeOptions = {
	documentId: number,
	container: HTMLElement | null,
};

export type ProcessingTaskFailedParams = {
	documentId?: number,
	documentUid?: string,
	title?: string,
	description?: string,
};

export type PullSubscriber = {
	subscribe(options: {
		moduleId: string,
		command: string,
		callback: (params: ProcessingTaskFailedParams) => void,
	}): Function,
};

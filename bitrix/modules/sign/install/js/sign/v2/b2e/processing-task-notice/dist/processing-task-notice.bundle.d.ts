/* eslint-disable */
type ProcessingTaskNoticeOptions = {
	documentId: number;
	container: HTMLElement | null;
};

type ProcessingTaskFailedParams = {
	documentId?: number;
	documentUid?: string;
	title?: string;
	description?: string;
};

declare namespace BX.Sign.V2.B2e {
	class ProcessingTaskNotice {
		constructor(options: ProcessingTaskNoticeOptions);
		destroy(): void;
	}
}

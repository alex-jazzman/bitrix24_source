export type BatchMethod = [string, Record<string, unknown>] | {
	method: string,
	params: Record<string, unknown>,
};

export type BatchMethods = Record<string, BatchMethod>;

export type BatchAnswer = {
	data: () => unknown,
	answer: { error?: { error_description: string } },
};

export type BatchResult = Record<string, BatchAnswer>;

export type RestGateway = {
	callBatch: (methods: BatchMethods, callback: (result: BatchResult) => void) => void,
};

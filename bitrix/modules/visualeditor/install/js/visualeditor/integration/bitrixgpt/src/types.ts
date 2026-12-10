export type ContextKey = {
	namespace: string,
	name: string,
};

export type BitrixGptIntegrationOptions = {
	getChatIdForOpen?: () => Promise<number> | number,
	contextKey?: ContextKey,
};

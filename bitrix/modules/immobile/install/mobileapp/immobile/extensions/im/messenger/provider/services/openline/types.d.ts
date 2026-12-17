declare type OpenlineServerConfirmedField = keyof OpenlinesSessionModelState | 'owner';

declare type OpenlineDialogResolveErrorCode =
	| 'ACCESS_DENIED'
	| 'CHAT_NOT_FOUND'
	| 'NETWORK_ERROR'
	| 'LOADING_ERROR'
	| 'INVALID_ARGUMENT';

declare type OpenlineDialogResolveError = {
	code: OpenlineDialogResolveErrorCode,
	text: string,
};

declare type OpenlineChatFinalizerOptions = {
	finalizedChats?: { mark(chatId: number, sessionId: number): void } | null,
	getStore?: () => MessengerCoreStore,
	getService?: (name: string) => unknown,
	createRecentProvider?: () => { delete(params: { dialogId: DialogId }): Promise<unknown> },
	createChatProvider?: () => { delete(params: { dialogId: DialogId }): Promise<unknown> },
};

declare type OpenlineFinalizedChatsOptions = {
	now?: () => number,
	graceMs?: number,
	echoMs?: number,
	getUserId?: () => number,
};

declare type OpenlineFinalizedChatEventSession = {
	id?: number,
	status?: string | number,
	statusGroup?: string,
	operatorId?: number,
	isClosed?: boolean,
	isClosedForOperator?: boolean,
};

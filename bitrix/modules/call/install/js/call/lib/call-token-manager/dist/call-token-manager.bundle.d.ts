/* eslint-disable */
type RestClient = {
	callMethod: (method: string, params: Record<string, unknown>) => PromiseLike<TokenResponse>;
};

type TokenResponse = {
	data: () => {
		callToken?: string;
		userToken?: string;
	} | null | undefined;
};

type GetTokenOptions = {
	timeoutMs?: number;
};

declare namespace BX.Call.Lib {
	const CALL_TOKEN_TIMEOUT_ERROR_CODE = "CallTokenTimeout";

	class CallTokenTimeoutError extends Error {
		code: string;
		constructor(chatId: number, timeoutMs: number);
	}

	const CallTokenManager: TokenManager;

	class TokenManager {
		constructor();
		setRestClient(restClient: RestClient | null): void;
		getRestClient(): RestClient;
		getTokenCached(chatId: number): string | undefined;
		getToken(chatId: number, options?: GetTokenOptions): Promise<string | null | undefined>;
		setToken(chatId: number, token: string): void;
		getUserToken(chatId: number): Promise<string | null | undefined>;
		invalidateUserToken(): void;
		getUserTokenEpoch(): number;
		setUserToken(token: string, mintedAtEpoch?: number | null): void;
		clearTokenList(): void;
	}
}

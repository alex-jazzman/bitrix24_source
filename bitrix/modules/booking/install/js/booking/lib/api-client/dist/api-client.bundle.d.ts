/* eslint-disable */
type RequestParams = Record<string, unknown>;

type PostOptions = {
	navigation?: {
		page: string | number;
	};
};

type ActionResponse = {
	data?: unknown;
	error?: unknown;
};

type BatchMethods = Record<string, BatchMethod>;

type BatchMethod = [string, Record<string, unknown>] | {
	method: string;
	params: Record<string, unknown>;
};

type BatchResult = Record<string, BatchAnswer>;

type BatchAnswer = {
	data: () => unknown;
	answer: {
		error?: {
			error_description: string;
		};
	};
};

declare namespace BX.Booking.Lib {
	class ApiClient {
		constructor(baseUrl?: string);
		get<T>(endpoint: string, params?: RequestParams): Promise<T>;
		post<T>(endpoint: string, data?: RequestParams, options?: PostOptions): Promise<T>;
		put<T>(endpoint: string, data?: RequestParams): Promise<T>;
		delete<T>(endpoint: string, params?: RequestParams): Promise<T>;
		buildUrl(endpoint: string, params?: RequestParams): string;
		handleResponse<T>(response: ActionResponse): T;
	}

	const apiClient: ApiClient;

	const restClient: RestClient;

	class RestClient {
		callBatch(methods: BatchMethods): Promise<BatchResult>;
	}
}

import { ajax } from 'main.core';

type RequestParams = Record<string, unknown>;

type PostOptions = {
	navigation?: { page: string | number },
};

type ActionResponse = {
	data?: unknown,
	error?: unknown,
};

export class ApiClient
{
	#baseUrl: string;

	constructor(baseUrl: string = 'booking.api_v1.')
	{
		this.#baseUrl = baseUrl;
	}

	async get<T>(endpoint: string, params: RequestParams = {}): Promise<T>
	{
		const response = await ajax.runAction(this.buildUrl(endpoint), {
			json: { method: 'GET', ...params },
		});

		return this.handleResponse<T>(response);
	}

	async post<T>(endpoint: string, data: RequestParams = {}, options: PostOptions = {}): Promise<T>
	{
		const config: { json: RequestParams, navigation?: PostOptions['navigation'] } = { json: data };

		if (options.navigation)
		{
			config.navigation = options.navigation;
		}

		const response = await ajax.runAction(this.buildUrl(endpoint), config);

		return this.handleResponse<T>(response);
	}

	async put<T>(endpoint: string, data: RequestParams = {}): Promise<T>
	{
		const response = await ajax.runAction(this.buildUrl(endpoint), {
			method: 'PUT',
			json: data,
		});

		return this.handleResponse<T>(response);
	}

	async delete<T>(endpoint: string, params: RequestParams = {}): Promise<T>
	{
		const response = await ajax.runAction(this.buildUrl(endpoint, params), {
			method: 'DELETE',
		});

		return this.handleResponse<T>(response);
	}

	buildUrl(endpoint: string, params: RequestParams = {}): string
	{
		let url = `${this.#baseUrl}${endpoint}`;
		if (Object.keys(params).length > 0)
		{
			url += `?${new URLSearchParams(params as Record<string, string>).toString()}`;
		}

		return url;
	}

	handleResponse<T>(response: ActionResponse): T
	{
		const { data, error } = response;
		if (error)
		{
			throw error;
		}

		return data as T;
	}
}

export const apiClient: ApiClient = new ApiClient();

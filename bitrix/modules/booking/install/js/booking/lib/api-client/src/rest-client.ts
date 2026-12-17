import { type BatchMethods, type BatchResult, type RestGateway } from './types';

// The REST gateway of the portal is a different transport from the module controllers
// behind ApiClient: it speaks crm.* methods in batches, not booking.api_v1 actions.
export class RestClient
{
	async callBatch(methods: BatchMethods): Promise<BatchResult>
	{
		if (Object.keys(methods).length === 0)
		{
			return {};
		}

		return new Promise((resolve: (result: BatchResult) => void) => {
			this.#gateway().callBatch(methods, resolve);
		});
	}

	#gateway(): RestGateway
	{
		return (window as unknown as { BX: { rest: RestGateway } }).BX.rest;
	}
}

export const restClient: RestClient = new RestClient();

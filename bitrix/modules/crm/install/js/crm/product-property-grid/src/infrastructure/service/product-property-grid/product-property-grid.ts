import { ajax } from 'main.core';

import { mapActionResponse, mapStepResponse } from './mappers';
import {
	type CancelResult,
	type DeleteRowResult,
	type RetryResult,
	type StartResult,
	type StartScope,
	type StatusResult,
	type StepResult,
} from './types';

const CONTROLLER = 'crm.v2.ProductPropertyGrid';

export class ProductPropertyGridApi
{
	async deleteRow(id: number): Promise<DeleteRowResult>
	{
		return mapActionResponse<DeleteRowResult>(await this.#post('deleteRow', { id }));
	}

	async start(scope: StartScope): Promise<StartResult>
	{
		return mapActionResponse<StartResult>(await this.#post('start', scope));
	}

	async step(token: string, stepNo: number): Promise<StepResult>
	{
		return mapStepResponse(await this.#post('step', { token, stepNo }));
	}

	async retry(token: string): Promise<RetryResult>
	{
		return mapActionResponse<RetryResult>(await this.#post('retry', { token }));
	}

	async status(token: string): Promise<StatusResult>
	{
		const response = await ajax.runAction(`${CONTROLLER}.status`, {
			method: 'GET',
			getParameters: { token },
		});

		return mapActionResponse<StatusResult>(response);
	}

	async cancel(token: string): Promise<CancelResult>
	{
		return mapActionResponse<CancelResult>(await this.#post('cancel', { token }));
	}

	#post(action: string, data: Record<string, unknown>): Promise<unknown>
	{
		return ajax.runAction(`${CONTROLLER}.${action}`, { method: 'POST', data });
	}
}

export const productPropertyGridApi = new ProductPropertyGridApi();

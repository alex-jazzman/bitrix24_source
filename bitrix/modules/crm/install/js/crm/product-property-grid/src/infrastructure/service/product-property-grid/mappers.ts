import { Type } from 'main.core';

import {
	type CancelResult,
	type DeleteRowResult,
	type RetryResult,
	type StartResult,
	type StatusResult,
	type StepResult,
} from './types';

type ResponseData = StartResult | StepResult | StatusResult | RetryResult | CancelResult | DeleteRowResult;

export function mapActionResponse<T extends ResponseData>(response: unknown): T
{
	if (!Type.isPlainObject(response) || !('data' in response))
	{
		throw new TypeError('Invalid product property operation response.');
	}

	const { data } = response;
	if (!Type.isPlainObject(data) || !('result' in data || 'token' in data))
	{
		throw new TypeError('Invalid product property operation data.');
	}

	return data as T;
}

export function mapStepResponse(response: unknown): StepResult
{
	const data = mapActionResponse<StepResult>(response);
	if (
		!['PROGRESS', 'COMPLETED'].includes(data.STATUS)
		|| !['running', 'done', 'failed'].includes(data.result)
		|| !Number.isInteger(data.NEXT_STEP_NO)
	)
	{
		throw new TypeError('Invalid product property step response.');
	}

	return data;
}

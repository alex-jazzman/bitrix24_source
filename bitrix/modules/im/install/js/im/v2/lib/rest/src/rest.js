import { ajax, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { Core } from 'im.v2.application.core';

import { EventType } from 'im.v2.const';

import { prepareRequestData } from './helpers/prepare-request-data';
import { needRetryRequest, getErrorConfig, hasInvalidAuthError } from './helpers/handle-errors';
import {
	type RunActionConfig,
	type RunActionError,
	type RunActionResult,
	type RunActionResponse,
} from './types/run-action';
import { type BatchQuery } from './types/call-batch';

export type { RunActionError, RunActionResult } from './types/run-action';
export type { CallBatchError } from './types/call-batch';

export const runAction = (action: string, config: RunActionConfig = {}): Promise<RunActionResponse> => {
	return runActionWithResponse(action, config).then(
		(response: RunActionResult) => response.data,
		(response: RunActionResult) => {
			throw response.errors;
		},
	);
};

/**
 * Keeps the whole answer instead of its data. An action that refuses a part of the request
 * answers with data and errors at once - such an answer arrives here rejected, with the data
 * the server did accept.
 */
export const runActionWithResponse = (action: string, config: RunActionConfig = {}): Promise<RunActionResult> => {
	const preparedConfig = {
		...config,
		data: prepareRequestData(config.data),
	};

	return runActionWithRetries(action, preparedConfig);
};

const runActionWithRetries = (
	action: string,
	config: RunActionConfig,
	retriesLeft: ?number = null,
): Promise<RunActionResult> => {
	return new Promise((resolve, reject) => {
		ajax.runAction(action, config).then((response: RunActionResult) => {
			return resolve(response);
		}).catch((response: RunActionResult) => {
			const errors = Type.isArray(response?.errors)
				? response.errors.filter((error) => Type.isObject(error))
				: []
			;

			const normalizedResponse = {
				...(Type.isObject(response) ? response : {}),
				errors,
			};

			if (retriesLeft === 0)
			{
				return reject(normalizedResponse);
			}

			if (needRetryRequest(errors))
			{
				return resolve(handleErrors(action, config, errors, retriesLeft));
			}

			return reject(normalizedResponse);
		});
	});
};

export const callBatch = (query: BatchQuery): Promise<{[method: string]: any}> => {
	const preparedQuery = {};
	const methodsToCall = new Set();
	Object.entries(query).forEach(([method, params]) => {
		methodsToCall.add(method);
		preparedQuery[method] = [method, params ?? {}];
	});

	return new Promise((resolve, reject) => {
		Core.getRestClient().callBatch(preparedQuery, (result) => {
			const data = {};
			for (const method of methodsToCall)
			{
				const methodResult: RestResult = result[method];
				if (methodResult.error())
				{
					const { error: code, error_description: description } = methodResult.error().ex;
					reject({ method, code, description });
					break;
				}
				data[method] = methodResult.data();
			}

			return resolve(data);
		});
	});
};

const handleErrors = async (
	action: string,
	config: RunActionConfig,
	errors: RunActionError[],
	retriesLeft: ?number,
): Promise<RunActionResult> => {
	const errorConfig = getErrorConfig(errors);
	const nextRetriesLeft = (retriesLeft ?? errorConfig.retryCount) - 1;

	if (hasInvalidAuthError(errors))
	{
		await EventEmitter.emitAsync(EventType.request.onAuthError, { errors });
	}

	if (errorConfig.timeout)
	{
		return new Promise((resolve) => {
			setTimeout(() => {
				resolve(runActionWithRetries(action, config, nextRetriesLeft));
			}, errorConfig.timeout);
		});
	}

	return runActionWithRetries(action, config, nextRetriesLeft);
};

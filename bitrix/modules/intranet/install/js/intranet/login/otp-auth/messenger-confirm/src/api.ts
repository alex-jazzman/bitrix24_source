import { ajax, Type } from 'main.core';

import {
	MessengerConfirmErrorCode,
	MessengerConfirmStatus,
	type CreatedRequest,
	type PullConfig,
} from './state';

export type RequestStatus = {
	status: MessengerConfirmStatus,
	pollAfter: number | null,
	code: string | null,
};

export type MessengerConfirmFailure = Error & {
	code: MessengerConfirmErrorCode,
	serverMessage: string | null,
	resendAvailableAt: number | null,
};

const Action = Object.freeze({
	Send: 'intranet.v2.Otp.sendMessengerConfirmationRequest',
	ReadStatus: 'intranet.v2.Otp.getMessengerConfirmationRequestStatus',
	Cancel: 'intranet.v2.Otp.cancelMessengerConfirmationRequest',
});

// Other codes carry a technical English text that must not reach the user.
const codesWithServerMessage: Set<string> = new Set([
	MessengerConfirmErrorCode.RateLimited,
	MessengerConfirmErrorCode.DeliveryFailed,
]);

const knownStatuses: Set<unknown> = new Set(Object.values(MessengerConfirmStatus));
const knownErrorCodes: Set<unknown> = new Set(Object.values(MessengerConfirmErrorCode));

export const createFailure = (
	code: MessengerConfirmErrorCode,
	serverMessage: string | null = null,
	resendAvailableAt: number | null = null,
): MessengerConfirmFailure => Object.assign(
	new Error(`Messenger confirmation request failed: ${code}`),
	{ code, serverMessage, resendAvailableAt },
);

export const isFailure = (value: unknown): value is MessengerConfirmFailure => (
	Type.isObjectLike(value) && knownErrorCodes.has((value as Partial<MessengerConfirmFailure>).code)
);

const readInteger = (value: unknown, min: number): number | null => (
	Type.isInteger(value) && value >= min ? value : null
);

const readStatus = (value: unknown): MessengerConfirmStatus | null => (
	knownStatuses.has(value) ? value as MessengerConfirmStatus : null
);

const readAjaxFailure = (rejection: unknown): MessengerConfirmFailure => {
	const errors = Type.isPlainObject(rejection) && Type.isArrayFilled(rejection.errors) ? rejection.errors : [];
	const error = errors.find((item: unknown) => Type.isPlainObject(item) && knownErrorCodes.has(item.code));

	if (!Type.isPlainObject(error))
	{
		return createFailure(MessengerConfirmErrorCode.Unknown);
	}

	const code = error.code as MessengerConfirmErrorCode;
	const serverMessage = codesWithServerMessage.has(code) && Type.isStringFilled(error.message)
		? error.message
		: null;
	const resendAvailableAt = code === MessengerConfirmErrorCode.RateLimited && Type.isPlainObject(error.customData)
		? readInteger(error.customData.resendAvailableAt, 0)
		: null;

	return createFailure(code, serverMessage, resendAvailableAt);
};

/**
 * Client of the three messenger confirmation actions. It rejects with a MessengerConfirmFailure only,
 * and an answer that breaks the contract gets the unknown code.
 */
export class MessengerConfirmApi
{
	async sendRequest(): Promise<CreatedRequest>
	{
		const data = await this.#run(Action.Send, {});

		const requestId = data.requestId;
		const expiresAt = readInteger(data.expiresAt, 1);
		const resendAvailableAt = readInteger(data.resendAvailableAt, 0);
		const pollAfter = readInteger(data.pollAfter, 1);

		if (
			!Type.isStringFilled(requestId)
			|| data.status !== MessengerConfirmStatus.Pending
			|| expiresAt === null
			|| resendAvailableAt === null
			|| pollAfter === null
		)
		{
			throw createFailure(MessengerConfirmErrorCode.Unknown);
		}

		// An empty channel config is a supported degradation: the status is then read by the other triggers.
		const pullConfig = Type.isPlainObject(data.pullConfig) && Object.keys(data.pullConfig).length > 0
			? data.pullConfig as PullConfig
			: null;

		return {
			requestId,
			expiresAt,
			resendAvailableAt,
			pollAfter,
			ttl: readInteger(data.ttl, 0),
			pullConfig,
		};
	}

	async readStatus(requestId: string): Promise<RequestStatus>
	{
		const data = await this.#run(Action.ReadStatus, { requestId });
		const status = readStatus(data.status);

		if (data.requestId !== requestId || status === null)
		{
			throw createFailure(MessengerConfirmErrorCode.Unknown);
		}

		return {
			status,
			pollAfter: readInteger(data.pollAfter, 1),
			code: Type.isStringFilled(data.code) ? data.code : null,
		};
	}

	async cancelRequest(requestId: string): Promise<MessengerConfirmStatus>
	{
		const data = await this.#run(Action.Cancel, { requestId });
		const status = readStatus(data.status);

		if (data.requestId !== requestId || status === null)
		{
			throw createFailure(MessengerConfirmErrorCode.Unknown);
		}

		return status;
	}

	async #run(action: string, data: Record<string, unknown>): Promise<Record<string, unknown>>
	{
		let response: unknown = null;

		try
		{
			response = await ajax.runAction(action, { data });
		}
		catch (rejection)
		{
			throw readAjaxFailure(rejection);
		}

		return Type.isPlainObject(response) && Type.isPlainObject(response.data) ? response.data : {};
	}
}

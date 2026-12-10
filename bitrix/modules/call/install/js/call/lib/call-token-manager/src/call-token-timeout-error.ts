export const CALL_TOKEN_TIMEOUT_ERROR_CODE = 'CallTokenTimeout';

export class CallTokenTimeoutError extends Error
{
	code: string;

	constructor(chatId: number, timeoutMs: number)
	{
		super(`Call token of chat ${chatId} was not loaded within ${timeoutMs} ms`);

		this.name = 'CallTokenTimeoutError';
		this.code = CALL_TOKEN_TIMEOUT_ERROR_CODE;
	}
}

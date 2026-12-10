import { Type } from 'main.core';

type ErrorRecord = Record<string, unknown>;

type ServerError = {
	code: string,
	message?: unknown,
};

export function getErrorCode(error: unknown): string
{
	return getServerError(error)?.code ?? '';
}

export function getErrorMessage(error: unknown): string
{
	const message = getServerError(error)?.message;

	return Type.isString(message) ? message : '';
}

function getServerError(error: unknown): ServerError | null
{
	const nestedErrors = asRecord(error)?.errors;
	const errors = Array.isArray(error)
		? error
		: (Array.isArray(nestedErrors) ? nestedErrors : [error]);
	const firstError = asRecord(errors[0]);

	// A rejected request always carries a code, a runtime failure never does; the text of the
	// latter is nothing to show the user.
	return Type.isString(firstError?.code) ? firstError as ServerError : null;
}

function asRecord(value: unknown): ErrorRecord | null
{
	return Type.isObject(value) ? value as ErrorRecord : null;
}

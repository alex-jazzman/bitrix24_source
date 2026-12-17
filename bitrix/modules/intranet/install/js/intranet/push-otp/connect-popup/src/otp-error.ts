import { Loc, Type } from 'main.core';

export function getOtpErrorMessage(response)
{
	const result = Type.isObject(response) ? response : {};
	const errors = Type.isArray(result.errors) ? result.errors : [];
	const engineMessage = errors.find((error) => (
		Type.isStringFilled(error?.message) && error.message.trim().length > 0
	))?.message;
	if (Type.isStringFilled(engineMessage))
	{
		return engineMessage;
	}

	if (Type.isStringFilled(result.error) && result.error.trim().length > 0)
	{
		return result.error;
	}

	return Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_SKIP_DEVICE_CONNECT_ERROR') ?? '';
}

export function isOtpConnectionSuccessful(response)
{
	const result = Type.isObject(response) ? response : {};

	return !Type.isArrayFilled(result.errors) && (result.status === 'ok' || result.status === 'success');
}

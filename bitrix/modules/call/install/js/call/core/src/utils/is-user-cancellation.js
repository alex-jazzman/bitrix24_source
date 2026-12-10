/**
 * Outcomes the user chose: keeping an open document editor instead of starting a call, and refusing
 * the browser its access to the devices. Neither is a failure of the service, so neither belongs in
 * the accident log or among the connection errors - they are set deliberately at the point of the
 * refusal and read from the code alone, never guessed from the text of an error.
 */
export const UserCancellationCode = Object.freeze({
	documentEditorKept: 'USER_CANCELLED',
	devicePermissionDenied: 'NotAllowedError',
});

const userCancellationCodes = Object.values(UserCancellationCode);

export function isUserCancellation(errorCode)
{
	return userCancellationCodes.includes(String(errorCode ?? ''));
}

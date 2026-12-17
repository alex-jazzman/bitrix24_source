import { CameraBlockCause } from 'call.core';

/**
 * Which term of the predicate keeps the camera button out of reach, by priority. The right to
 * broadcast and the connecting state change without a call to any blocking method, so the cause is
 * computed where the decision is taken and never read back from a stored state.
 *
 * @returns {?string} a value of CameraBlockCause, or null while the button is free
 */
export function cameraButtonBlockCause({ isForceBlock, noCamPermission, isUserConnecting }): ?string
{
	if (isForceBlock)
	{
		return CameraBlockCause.ForceFlag;
	}

	if (noCamPermission)
	{
		return CameraBlockCause.NoBroadcastPermission;
	}

	if (isUserConnecting)
	{
		return CameraBlockCause.UserConnecting;
	}

	return null;
}

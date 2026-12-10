import { Type } from 'main.core';

// A closed picker and a screen recording permission withheld by the OS (macOS "Permission denied by system")
// both reject with NotAllowedError: only the message tells them apart.
const SYSTEM_DENIAL_MESSAGE = /\bsystem\b/i;

export function isSystemDeniedCaptureError(error: unknown): boolean
{
	const { name, message } = (error ?? {}) as { name?: unknown, message?: unknown };

	return name === 'NotAllowedError' && Type.isString(message) && SYSTEM_DENIAL_MESSAGE.test(message);
}

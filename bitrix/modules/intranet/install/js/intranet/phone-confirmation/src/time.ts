import { Type } from 'main.core';

export const getRemainingSeconds = (expiresAt: number, currentTimeInSeconds: number): number => {
	return Math.max(0, Math.ceil(expiresAt - currentTimeInSeconds));
};

export const getRemainingSecondsFromNow = (expiresAt: number): number => {
	return getRemainingSeconds(expiresAt, Date.now() / 1000);
};

export const formatRemainingTime = (seconds: number): string => {
	const totalSeconds = Math.max(0, Math.floor(seconds));
	const restSeconds = totalSeconds % 60;

	return `${Math.floor(totalSeconds / 60)}:${String(restSeconds).padStart(2, '0')}`;
};

/**
 * The absolute deadline is the source of truth; the interval is a fallback for a response that
 * still carries the legacy field only.
 */
export const resolveResendAt = (resendAt: unknown, legacyIntervalInSeconds: unknown): number | null => {
	if (Type.isNumber(resendAt))
	{
		return resendAt;
	}

	return Type.isNumber(legacyIntervalInSeconds) ? Math.ceil(Date.now() / 1000) + legacyIntervalInSeconds : null;
};

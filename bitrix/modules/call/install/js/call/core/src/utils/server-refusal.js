import { Type } from 'main.core';

import { JoinRequestFailedCodes } from '../sdk/const';

/**
 * What a stop code of the balancer means for the user: the outcome does not depend on the scheme
 * that delivered the code.
 */
export const ServerRefusalKind = Object.freeze({
	serverUnavailable: 'serverUnavailable',
	accessDenied: 'accessDenied',
	roomClosed: 'roomClosed',
});

/**
 * Sent from the conference window to the main window of the desktop: the call window of the
 * conference closes together with its notifications, so the toast is shown by the main window.
 */
export const CONFERENCE_ROOM_CLOSED_DESKTOP_EVENT = 'CallEvents::conferenceRoomClosed';

const STOP_CODE_KINDS = Object.freeze({
	InputError: ServerRefusalKind.serverUnavailable,
	MalfunctioningSignaling: ServerRefusalKind.serverUnavailable,
	AccessDenied: ServerRefusalKind.accessDenied,
	RoomNotFound: ServerRefusalKind.roomClosed,
	CanNotCreateRoom: ServerRefusalKind.roomClosed,
});

// The classic scheme reports the numeric value of the code, the JWT scheme its name.
const STOP_CODE_KINDS_BY_NUMBER = new Map(
	Object.entries(STOP_CODE_KINDS).map(([name, kind]) => [JoinRequestFailedCodes[name], kind]),
);

/**
 * Classifies a stop code of the balancer that ended a join or a reconnection.
 * Transport failures, an aborted request and codes of callcontroller are no stop codes.
 *
 * @param {string|number} code
 * @returns {?string} one of ServerRefusalKind
 */
export function classifyServerRefusal(code)
{
	if (Type.isNumber(code))
	{
		return STOP_CODE_KINDS_BY_NUMBER.get(code) ?? null;
	}

	if (Type.isString(code) && Object.prototype.hasOwnProperty.call(STOP_CODE_KINDS, code))
	{
		return STOP_CODE_KINDS[code];
	}

	return null;
}

/**
 * @param {string|number} code
 * @returns {boolean} whether the code came from the classic scheme, which reports codes as numbers
 */
export function isLegacyRefusalCode(code)
{
	return Type.isNumber(code);
}

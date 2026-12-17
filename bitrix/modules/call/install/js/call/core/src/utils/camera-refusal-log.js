import { Type } from 'main.core';

import Util from '../util';

/**
 * Why a click on the camera button went no further. A closed set: the journal of the call is read by
 * selecting these very values, so a reason outside the set has no reader.
 */
export const CameraRefusalReason = Object.freeze({
	NoCameraDevices: 'no-camera-devices',
	HardwareNotInitialized: 'hardware-not-initialized',
	ButtonBlocked: 'button-blocked',
});

/**
 * Which path the record comes from: the call controller, the conference controller or the legacy
 * view shared by both.
 */
export const CameraRefusalSource = Object.freeze({
	Core: 'core',
	Conference: 'conference',
	View: 'view',
});

/**
 * What holds the camera button, down to the single term of the predicate. A blocked button and the
 * release of the same block make a pair, so the journal answers "unavailable from T because of X"
 * even for a click that never reached the code.
 */
export const CameraBlockCause = Object.freeze({
	InitialState: 'initial-state',
	ForceFlag: 'force-flag',
	NoBroadcastPermission: 'no-broadcast-permission',
	UserConnecting: 'user-connecting',
	ParticipantConnected: 'participant-connected',
	PublishingHold: 'publishing-hold',
	LegacyMobile: 'legacy-mobile',
	PermissionGranted: 'permission-granted',
	PublishingFinished: 'publishing-finished',
	// The lobby of the conference releases the button either because a camera turned up or because
	// the call is already running, where the device list no longer holds it. The check is named
	// instead of one of the two, so that neither release claims the other one's fact.
	CameraDevicesChecked: 'camera-devices-checked',
});

const LINE_PREFIX = '[call] camera-button';

const REASONS = new Set(Object.values(CameraRefusalReason));
const SOURCES = new Set(Object.values(CameraRefusalSource));
const CAUSES = new Set(Object.values(CameraBlockCause));

function isUnknownCause(cause): boolean
{
	return !Type.isNil(cause) && !CAUSES.has(cause);
}

function send(line: string, log): string
{
	Util.sendLog(line);

	// The monitoring journal has a subscriber only while an instance of `Call` is alive. Before it
	// exists, with the call window open and the media server not connected, the engine journal of
	// the controller is the only channel left.
	if (Type.isFunction(log))
	{
		log(line);
	}

	return line;
}

/**
 * Writes that a click on the camera button was refused.
 *
 * @returns {string|null} the composed line, or null when a value outside a dictionary kept it unwritten
 */
export function writeCameraRefusal({ reason, source, cause = null, log = null }): string | null
{
	if (!REASONS.has(reason) || !SOURCES.has(source) || isUnknownCause(cause))
	{
		return null;
	}

	const causePart = Type.isNil(cause) ? '' : `; cause=${cause}`;

	return send(`${LINE_PREFIX} refused: reason=${reason}; source=${source}${causePart}`, log);
}

/**
 * Writes that the camera button was blocked or released, naming what held it.
 *
 * @returns {string|null} the composed line, or null when a value outside a dictionary kept it unwritten
 */
export function writeCameraBlockState({ blocked, cause, source, log = null }): string | null
{
	if (!SOURCES.has(source) || isUnknownCause(cause))
	{
		return null;
	}

	const state = blocked ? 'blocked' : 'unblocked';
	const causePart = Type.isNil(cause) ? '' : `cause=${cause}; `;

	return send(`${LINE_PREFIX} ${state}: ${causePart}source=${source}`, log);
}

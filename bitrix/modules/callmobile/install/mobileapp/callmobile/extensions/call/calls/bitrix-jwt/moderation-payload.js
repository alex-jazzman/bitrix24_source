/**
 * @module call/calls/bitrix-jwt/moderation-payload
 */
jn.define('call/calls/bitrix-jwt/moderation-payload', (require, exports, module) => {
	const { ModerationAction } = require('call/const');

	/**
	 * Pure builders for the moderation `act`-command payloads sent to the media server.
	 * Each returns the exact `{ sendAction: {...} }` structure the web client sends
	 * (`call/install/js/call/core/src/call_api.js:3340-3512`), so the wire format stays identical
	 * across platforms. This is NORMATIVE: the media server silently drops a command whose shape
	 * differs from the web canon.
	 *
	 * Split out of the provider so the payload assembly is unit-testable without the native call
	 * runtime; the native relay send stays in `Signaling.sendModerationAction`.
	 */

	/**
	 * `changeSettings` → act `change_settings`. Toggles a room-wide setting.
	 * `muted` is the inverse of `settingEnabled` (web: `muted: !options.settingEnabled`).
	 *
	 * @param {string} mediaType one of mic | cam | screenshare
	 * @param {boolean} settingEnabled target "allowed" state of the setting
	 * @return {?object} sendAction signal, or null for an unknown media type
	 */
	function buildChangeSettingsSignal(mediaType, settingEnabled)
	{
		const mediaEvent = ModerationAction.mediaEvent[mediaType];
		if (!mediaEvent)
		{
			return null;
		}

		return {
			sendAction: {
				act: ModerationAction.act.changeSettings,
				[ModerationAction.payload.changeSettings]: {
					[mediaEvent]: { muted: !settingEnabled },
				},
			},
		};
	}

	/**
	 * `turnOffAllParticipansStream` → act `mute_others` with `muteAllParticipantPayload`.
	 * One-shot "mute everyone"; `muted` is always true.
	 *
	 * @param {string} mediaType one of mic | cam | screenshare
	 * @return {?object} sendAction signal, or null for an unknown media type
	 */
	function buildMuteAllSignal(mediaType)
	{
		const mediaEvent = ModerationAction.mediaEvent[mediaType];
		if (!mediaEvent)
		{
			return null;
		}

		return {
			sendAction: {
				act: ModerationAction.act.muteOthers,
				[ModerationAction.payload.muteAllParticipant]: {
					[mediaEvent]: { muted: true },
				},
			},
		};
	}

	/**
	 * `turnOffParticipantStream` → act `mute_others` with `muteParticipantPayload`.
	 * `participantID` must be a String (web contract). `muted` is always true.
	 *
	 * @param {string} mediaType one of mic | cam | screenshare
	 * @param {number|string} userId target participant
	 * @return {?object} sendAction signal, or null for an unknown media type
	 */
	function buildMuteParticipantSignal(mediaType, userId)
	{
		const mediaEvent = ModerationAction.mediaEvent[mediaType];
		if (!mediaEvent)
		{
			return null;
		}

		return {
			sendAction: {
				act: ModerationAction.act.muteOthers,
				[ModerationAction.payload.muteParticipant]: {
					participantID: String(userId),
					[mediaEvent]: { muted: true },
				},
			},
		};
	}

	/**
	 * `allowSpeakPermission` → act `give_permissions`. Grants or revokes the right to broadcast.
	 * `forUserId` must be a String (web contract).
	 *
	 * @param {number|string} userId target user
	 * @param {boolean} allow grant (true) or revoke (false)
	 * @return {object} sendAction signal
	 */
	function buildGivePermissionsSignal(userId, allow)
	{
		return {
			sendAction: {
				act: ModerationAction.act.givePermissions,
				[ModerationAction.payload.givePermissions]: {
					forUserId: String(userId),
					allow,
				},
			},
		};
	}

	/**
	 * Wraps a moderation signal into the transport envelope right before it is sent.
	 * Large rooms wrap every sub-event in `{ event: signal }` (symmetric to the receive-side unwrap
	 * in `__onSignalingResponseReceived`); `mediaServerId` is intentionally omitted — neither the web
	 * nor the receive side send/read it for moderation. Small/group rooms send the signal flat.
	 *
	 * @param {object} signal DTO-01 sendAction signal
	 * @param {boolean} isLargeRoom
	 * @return {object} payload to JSON-serialize for the native relay
	 */
	function wrapModerationEnvelope(signal, isLargeRoom)
	{
		return isLargeRoom ? { event: signal } : signal;
	}

	module.exports = {
		buildChangeSettingsSignal,
		buildMuteAllSignal,
		buildMuteParticipantSignal,
		buildGivePermissionsSignal,
		wrapModerationEnvelope,
	};
});

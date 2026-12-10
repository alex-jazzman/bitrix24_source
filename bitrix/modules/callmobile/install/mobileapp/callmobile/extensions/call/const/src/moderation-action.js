/**
 * @module call/const/moderation-action
 */
jn.define('call/const/moderation-action', (require, exports, module) => {
	/**
	 * Moderation `act`-signal vocabulary, mirrored 1-to-1 from the web canon
	 * (`call/install/js/call/core/src/call_api.js`: changeSettings / turnOffAllParticipansStream /
	 * turnOffParticipantStream / allowSpeakPermission). These strings are the wire contract of the
	 * external media server and must not drift from the web reference — the server silently drops a
	 * command whose shape differs. Kept here so the provider builds `sendAction` payloads against
	 * named constants instead of magic strings.
	 */
	const ModerationAction = Object.freeze({
		// `sendAction.act` values.
		act: Object.freeze({
			changeSettings: 'change_settings',
			muteOthers: 'mute_others',
			givePermissions: 'give_permissions',
		}),
		// `sendAction.<wrapper>` payload wrapper keys, one per web method.
		payload: Object.freeze({
			changeSettings: 'changeSettingsPayload',
			muteAllParticipant: 'muteAllParticipantPayload',
			muteParticipant: 'muteParticipantPayload',
			givePermissions: 'givePermissionsPayload',
		}),
		// Media mute-event keys, keyed by media type (mic / cam / screenshare).
		mediaEvent: Object.freeze({
			mic: 'audioMutedEvent',
			cam: 'videoMutedEvent',
			screenshare: 'screenShareMutedEvent',
		}),
	});

	module.exports = { ModerationAction };
});

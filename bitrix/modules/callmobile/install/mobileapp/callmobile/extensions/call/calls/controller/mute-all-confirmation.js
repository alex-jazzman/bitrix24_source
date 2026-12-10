/**
 * @module call/calls/controller/mute-all-confirmation
 */
jn.define('call/calls/controller/mute-all-confirmation', (require, exports, module) => {
	// Confirmation phrases of the one-shot "mute all" action, keyed by media type. The wording
	// mirrors the web balloon (NotificationService.showYouMuteAllNotification), so a moderator sees
	// the same result on both platforms.
	const CONFIRMATION_MESSAGE_ID = Object.freeze({
		mic: 'MOBILE_CALL_MODERATION_TURNED_OFF_ALL_MIC',
		cam: 'MOBILE_CALL_MODERATION_TURNED_OFF_ALL_CAM',
		screenshare: 'MOBILE_CALL_MODERATION_TURNED_OFF_ALL_SCREENSHARE',
	});

	/**
	 * Phrase confirming to the initiator that a "mute all" command went out.
	 *
	 * A media type outside the map has nothing to confirm, and `null` is the answer that says so:
	 * the caller must then show no toast at all rather than an empty one. Own keys only, so an
	 * inherited property name ("toString") cannot pass for a phrase.
	 *
	 * Pure (no globals) so the media type to phrase mapping stays unit-testable.
	 *
	 * @param {string} mediaType one of mic | cam | screenshare
	 * @return {?string} message id, or null when the media type has no confirmation phrase
	 */
	function getMuteAllConfirmationMessageId(mediaType)
	{
		return Object.hasOwn(CONFIRMATION_MESSAGE_ID, mediaType)
			? CONFIRMATION_MESSAGE_ID[mediaType]
			: null;
	}

	module.exports = {
		getMuteAllConfirmationMessageId,
	};
});

/**
 * @module call/calls/bitrix-jwt/moderation-transport
 */
jn.define('call/calls/bitrix-jwt/moderation-transport', (require, exports, module) => {
	/**
	 * ERR-005: whether a native relay can deliver a moderation command at all. Every command reaches
	 * the media server through the relay's `sendSignalingMessage` (see `Signaling.sendModerationAction`),
	 * and a build whose JNBXCall predates that method has no other route — the management surface has
	 * to stay hidden instead of failing on every tap.
	 *
	 * Split out of the provider so the capability test is unit-testable without the native call
	 * runtime; the relay itself stays in `Signaling`.
	 *
	 * @param {?object} relay native call object (`bitrixCallDev`)
	 * @return {boolean}
	 */
	function hasModerationTransport(relay)
	{
		return Boolean(relay) && typeof relay.sendSignalingMessage === 'function';
	}

	module.exports = {
		hasModerationTransport,
	};
});

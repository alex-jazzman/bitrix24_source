/**
 * @module call/calls/controller/moderation-transport-probe
 */
jn.define('call/calls/controller/moderation-transport-probe', (require, exports, module) => {
	/**
	 * Builds the moderation-transport probe that `CallSettingsManager` gates the management surface
	 * with (ERR-005).
	 *
	 * Deliberately returns a FUNCTION and never a value. The capability belongs to the native call
	 * object, which is created later than the call it belongs to: a value read at the moment the call
	 * is bound would always be "not supported", so on a device the call itself answered `true` while
	 * the stored flag stayed `false`. The probe asks the call at the moment the gate is evaluated.
	 *
	 * Providers without moderation support have no `isModerationSupported` at all and answer `false`.
	 * No call means no probe: the gate must not fall back to "supported".
	 *
	 * @param {?object} call the bound call, or a falsy value when the call is over
	 * @return {?function(): boolean} probe for `CallSettingsManager.moderationTransportProbe`
	 */
	function createModerationTransportProbe(call)
	{
		if (!call)
		{
			return null;
		}

		return () => typeof call.isModerationSupported === 'function' && call.isModerationSupported();
	}

	module.exports = {
		createModerationTransportProbe,
	};
});

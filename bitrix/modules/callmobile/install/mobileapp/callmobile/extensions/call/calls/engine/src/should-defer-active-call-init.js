jn.define('src/should-defer-active-call-init', (require, exports, module) => {
	/**
	 * Whether onActiveCallsReceived must NOT instantiate a call from the server
	 * active-calls list because the same JWT call is being delivered through the
	 * native/push incoming path.
	 *
	 * JWT race: a CallKit push registers the incoming call natively before the
	 * messenger delivers activeCallsReceived. If the active-calls list instantiates
	 * a copy first, the later native incoming hits the "call already exists" branch
	 * of _instantiateCall and loses its push context, breaking the accept flow.
	 * Deferring here lets the native/push path own the initialization, reproducing
	 * the working native-first order.
	 *
	 * Legacy (classic-scheme) calls are keyed by numeric id and never travel this
	 * JWT/CallKit path, so they are never deferred.
	 *
	 * @param {object} params
	 * @param {boolean} params.isLegacyCall
	 * @param {?string} params.callUuid - uuid of the active-calls entry
	 * @param {?string} params.nativeIncomingUuid - uuid reported by callservice.currentCall(), if any
	 * @param {boolean} params.initializedFromPush - callUuid already present in callsInitializedFromPush
	 * @returns {boolean}
	 */
	const shouldDeferActiveCallInit = ({
		isLegacyCall,
		callUuid,
		nativeIncomingUuid,
		initializedFromPush,
	}) => {
		if (isLegacyCall || !callUuid)
		{
			return false;
		}

		return initializedFromPush === true || callUuid === nativeIncomingUuid;
	};

	module.exports = { shouldDeferActiveCallInit };
});

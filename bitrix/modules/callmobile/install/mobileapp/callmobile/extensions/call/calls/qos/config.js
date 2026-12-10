/**
 * @module call/calls/qos/config
 *
 * Single gate for QoS feature enablement.
 * Reads the server-provided feature flag and checks the local capability gate
 * (call API version >= MIN_QOS_API_VERSION).
 *
 * Usage:
 *   const { QoSConfig } = require('call/calls/qos/config');
 *   if (QoSConfig.isSupported()) { ... }
 */
jn.define('call/calls/qos/config', (require, exports, module) => {

	/** Minimum mobile call API version required to activate QoS. */
	const MIN_QOS_API_VERSION = 36;

	/**
	 * Server-provided feature flag key passed via BX.componentParameters.
	 * Matches the web-side option name `call_qos_enabled` for parity.
	 */
	const FEATURE_FLAG_PARAM = 'callQosEnabled';

	class QoSConfigClass
	{
		constructor()
		{
			/**
			 * Server-side feature flag. Off by default until the server sends it.
			 * @type {boolean}
			 * @private
			 */
			this._featureEnabled = BX.componentParameters.get(FEATURE_FLAG_PARAM) === true;

			/**
			 * Debug logging flag. OFF by default; can be enabled at runtime from the
			 * dev-tools (remote JS) console via the global `qosDebug` toggle, or
			 * programmatically through setDebugLogging().
			 * @type {boolean}
			 * @private
			 */
			this._debugLogging = false;
		}

		/**
		 * Enables/disables QoS console logging programmatically.
		 *
		 * @param {boolean} enabled
		 */
		setDebugLogging(enabled)
		{
			this._debugLogging = enabled === true;
		}

		/**
		 * Allows the server to override the feature flag at runtime
		 * (e.g. received via join-response or settings update).
		 *
		 * @param {boolean} enabled
		 */
		setFeatureEnabled(enabled)
		{
			this._featureEnabled = enabled === true;
		}

		/**
		 * Returns true when both conditions are met:
		 *   1. The server feature flag `call_qos_enabled` is on.
		 *   2. The local call API version satisfies the capability gate (>= 36).
		 *
		 * On old clients (API < 36) the antenna stays neutral and no ReportStats
		 * traffic is generated (ERR-001 / AC-017).
		 *
		 * @returns {boolean}
		 */
		isSupported()
		{
			return this._featureEnabled && Application.getApiVersion() >= MIN_QOS_API_VERSION;
		}

		/**
		 * Whether console logging is currently active. OFF by default.
		 * Evaluated live so it can be toggled at runtime from the dev-tools console:
		 *   globalThis.qosDebug = true;   // enable
		 *   globalThis.qosDebug = false;  // disable
		 *
		 * @returns {boolean}
		 */
		isDebugLoggingEnabled()
		{
			if (this._debugLogging)
			{
				return true;
			}

			try
			{
				return (typeof globalThis !== 'undefined' && globalThis.qosDebug === true)
					|| (typeof window !== 'undefined' && window.qosDebug === true);
			}
			catch (e)
			{
				return false;
			}
		}
	}

	const QoSConfig = new QoSConfigClass();

	module.exports = { QoSConfig, MIN_QOS_API_VERSION };
});

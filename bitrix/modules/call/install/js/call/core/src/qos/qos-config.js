// @flow
import { Extension } from 'main.core';

/**
 * Single source of truth for the QoS feature flag and feature gating.
 *
 * Read the flag from call.core Extension settings (injected via config.php oninit → settings.isQoSEnabled).
 * All QoS code must call isQoSEnabled() before doing anything observable.
 * When the flag is off the module is a no-op and existing behaviour is unchanged.
 *
 * Flag is OFF by default. Enable via Bitrix module option 'call_qos_enabled' or per-user CUserOptions.
 */

/**
 * Returns true when the QoS indicator feature is enabled on this portal/user.
 * Reads from the extension settings object injected by config.php.
 */
export function isQoSEnabled(): boolean
{
	return Extension.getSettings('call.core')?.isQoSEnabled === true;
}

/**
 * Returns true when the QoS debug logging is active.
 *
 * Debug mode is activated WITHOUT a rebuild via:
 *   - URL parameter: ?qos_debug=1
 *   - localStorage key: 'qos_debug' = '1'
 *
 * This is intentionally separate from isQoSEnabled() — the debug flag is a
 * developer tool that can be toggled at runtime and does not affect end-user
 * behaviour. It only controls whether qos-logger.js writes to console.*.
 *
 * The actual flag evaluation lives in qos-logger.js; this function re-exports
 * it so callers can import from the single qos-config entry point.
 */
export { isQoSDebugEnabled } from './qos-logger';

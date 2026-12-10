import { Provider } from '../engine/types';
import { CALL_HARDWARE_PERMISSIONS_STATE } from '../sdk/const';

// Neither engine tells the user the microphone is gone: Plain does not react to a revoked permission
// at all, and Bitrix only stops publishing the ended track, so the button keeps showing it on.
// A provider outside this set keeps its own handling — Voximplant runs on its own SDK.
const PROVIDERS_MUTED_ON_REVOKE = new Set([Provider.Plain, Provider.Bitrix]);

// Firefox reports 'prompt' instead of 'denied' when the permission is revoked.
function isPermissionBlocked(permissionState, isFirefox)
{
	return permissionState === CALL_HARDWARE_PERMISSIONS_STATE.DENIED
		|| (isFirefox && permissionState === CALL_HARDWARE_PERMISSIONS_STATE.PROMPT);
}

// Deliberately blind to the current mute flag. Bitrix reaches the same flag by its own route — the
// ended track travels through a promise on navigator.permissions and can land on either side of this
// event — so reading the flag here would make the notification a matter of luck. Muting an already
// muted microphone costs nothing: the Hardware setter emits only on a change.
export function shouldMuteMicrophoneOnPermissionChange({ provider, permissionState, isFirefox })
{
	return PROVIDERS_MUTED_ON_REVOKE.has(provider) && isPermissionBlocked(permissionState, isFirefox);
}

/**
 * @module push/device-time-context
 */
jn.define('push/device-time-context', (require, exports, module) => {
	const {
		DeviceTimeContextSync,
		getDeviceTimeContext,
		resolveDeviceTimeContext,
	} = require('push/device-time-context/src/device-time-context-sync');
	const {
		PushTokenRegistrationCoordinator,
	} = require('push/device-time-context/src/registration-coordinator');
	const {
		installPushTokenAppActiveHandler,
	} = require('push/device-time-context/src/app-active-handler');

	module.exports = {
		DeviceTimeContextSync,
		PushTokenRegistrationCoordinator,
		getDeviceTimeContext,
		installPushTokenAppActiveHandler,
		resolveDeviceTimeContext,
	};
});

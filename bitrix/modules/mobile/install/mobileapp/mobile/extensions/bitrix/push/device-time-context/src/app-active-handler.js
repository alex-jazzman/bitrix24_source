/**
 * @module push/device-time-context/src/app-active-handler
 */
jn.define('push/device-time-context/src/app-active-handler', (require, exports, module) => {
	const APP_ACTIVE_EVENT = 'onAppActive';
	const HANDLER_KEY = '__pushNotificationRegistrationAppActiveHandler';

	/**
	 * @param {{
	 *     coordinator: { synchronizeOnAppActive: () => Promise<PushTokenRegistrationResult> },
	 *     eventBus: {
	 *         addCustomEvent: (eventName: string, handler: () => void) => void,
	 *         removeCustomEvent: (eventName: string, handler: () => void) => void,
	 *     },
	 *     scope: Record<string, unknown>,
	 * }} options
	 * @return {() => void}
	 */
	const installPushTokenAppActiveHandler = ({ coordinator, eventBus, scope }) => {
		const previousHandler = scope[HANDLER_KEY];
		if (typeof previousHandler === 'function')
		{
			eventBus.removeCustomEvent(APP_ACTIVE_EVENT, previousHandler);
		}

		function onPushTokenAppActive()
		{
			void coordinator.synchronizeOnAppActive();
		}

		scope[HANDLER_KEY] = onPushTokenAppActive;
		eventBus.addCustomEvent(APP_ACTIVE_EVENT, onPushTokenAppActive);

		return onPushTokenAppActive;
	};

	module.exports = { installPushTokenAppActiveHandler };
});

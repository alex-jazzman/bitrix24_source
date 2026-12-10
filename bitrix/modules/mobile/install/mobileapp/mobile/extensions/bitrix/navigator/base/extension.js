/**
 * @module navigator/base
 */
jn.define('navigator/base', (require, exports, module) => {
	const { EntityReady } = require('entity-ready');

	const ACTION_DELAY = 300;
	const announcedSubscriptions = new Set();

	/**
	 * @class BaseNavigator
	 */
	class BaseNavigator
	{
		constructor(props)
		{
			this.navigator = PageManager.getNavigator();
			this.boundHandlers = {};
		}

		/**
		 * @return {boolean}
		 */
		isActiveTab()
		{
			return this.navigator.isActiveTab();
		}

		isVisible()
		{
			return this.navigator.isVisible();
		}

		makeTabActive()
		{
			return new Promise((resolve) => {
				this.navigator.makeTabActive()
					.then(() => {
						resolve(true);
					})
					.catch((error) => {
						console.error('PageManager.makeTabActive error:', error);
						resolve(false);
					});
			});
		}

		/**
		 * The handler bound to this instance exactly once. `bind` returns a new function on
		 * every call, so `BX.removeCustomEvent(event, this.onX.bind(this))` removes nothing:
		 * the unsubscribe looks for a function that was never subscribed. Subscribe and
		 * unsubscribe have to pass the same reference, and this method is where it comes from.
		 *
		 * @param {string} methodName name of a method of this navigator
		 * @return {Function}
		 */
		boundHandler(methodName)
		{
			this.boundHandlers[methodName] ??= this[methodName].bind(this);

			return this.boundHandlers[methodName];
		}

		/**
		 * @param {string} eventName
		 * @param {object} params
		 */
		onSubscribeToPushNotification(eventName, params = {})
		{
			BX.postComponentEvent(eventName, [params]);

			if (!announcedSubscriptions.has(eventName))
			{
				announcedSubscriptions.add(eventName);
				EntityReady.addCondition(eventName, () => true);
				EntityReady.ready(eventName);
			}
		}
	}

	module.exports = {
		BaseNavigator,
		ACTION_DELAY,
	};
});

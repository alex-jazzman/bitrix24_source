/**
 * @module im/messenger/provider/services/connection/service
 */
jn.define('im/messenger/provider/services/connection/service', (require, exports, module) => {
	const { Type } = require('type');

	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Logger } = require('im/messenger/lib/logger');
	const {
		AppStatus,
		ConnectionStatus,
	} = require('im/messenger/const');

	const DEVICE_CONNECTION_STATUS_CHANGED_EVENT = 'connectionStatusChanged';
	const STATUS_CHANGED_EVENT = 'statusChanged';

	/**
	 * @implements {Unsubscribable}
	 * @class ConnectionService
	 */
	class ConnectionService
	{
		/** @type {ConnectionStatus.online|ConnectionStatus.offline|null} */
		#previousStatus = null;

		/**
		 * @param {object} [options]
		 * @param {object} [options.device]
		 */
		constructor(options = {})
		{
			this.device = options.device || device;
			this.eventEmitter = new JNEventEmitter();
			this.handleStatusChanged = this.statusChangedHandler.bind(this);

			this.subscribeEvents();
		}

		subscribeEvents()
		{
			if (Type.isFunction(this.device.getConnectionStatus))
			{
				this.device.on(DEVICE_CONNECTION_STATUS_CHANGED_EVENT, this.handleStatusChanged);
			}
		}

		unsubscribeEvents()
		{
			if (Type.isFunction(this.device.getConnectionStatus))
			{
				this.device.off(DEVICE_CONNECTION_STATUS_CHANGED_EVENT, this.handleStatusChanged);
			}
		}


		/**
		 * @return {boolean}
		 */
		isOnline()
		{
			return this.getStatus() === ConnectionStatus.online;
		}

		/**
		 * @param {function(ConnectionStatus.online|ConnectionStatus.offline): void} handler
		 * @return {this}
		 */
		onStatusChanged(handler)
		{
			this.eventEmitter.on(STATUS_CHANGED_EVENT, handler);

			return this;
		}

		/**
		 * @param {function(ConnectionStatus.online|ConnectionStatus.offline): void} handler
		 * @return {this}
		 */
		offStatusChanged(handler)
		{
			this.eventEmitter.off(STATUS_CHANGED_EVENT, handler);

			return this;
		}

		/**
		 * @return {ConnectionStatus.online|ConnectionStatus.offline}
		 */
		getStatus()
		{
			if (Type.isFunction(this.device.getConnectionStatus))
			{
				return this.device.getConnectionStatus();
			}

			Logger.warn('ConnectionService: device.getConnectionStatus() is not supported.');

			return ConnectionStatus.online;
		}

		updateStatus()
		{
			const status = this.getStatus();

			this.statusChangedHandler(status);
		}

		/**
		 * @private
		 * @param {ConnectionStatus.online|ConnectionStatus.offline} status
		 */
		statusChangedHandler(status)
		{
			switch (status)
			{
				case ConnectionStatus.online:
					if (this.#isTransitionToOnline())
					{
						this.#bumpConnectionGeneration();
					}

					serviceLocator.get('core').setAppStatus(AppStatus.networkWaiting, false);
					this.#previousStatus = status;
					break;

				case ConnectionStatus.offline:
					serviceLocator.get('core').setAppStatus(AppStatus.networkWaiting, true);
					this.#previousStatus = status;
					break;

				default:
					Logger.error('ConnectionService: unknown connection status: ', status);
					break;
			}

			this.eventEmitter.emit(STATUS_CHANGED_EVENT, [status]);
		}

		/**
		 * The first status of the start and a repeated online are not a transition.
		 *
		 * @return {boolean}
		 */
		#isTransitionToOnline()
		{
			return this.#previousStatus !== null && this.#previousStatus !== ConnectionStatus.online;
		}

		/**
		 * Runs before the subscribers of statusChanged, so a request deferred by whenOnline is sent
		 * with the new generation already.
		 */
		#bumpConnectionGeneration()
		{
			serviceLocator.get('core').getStore().dispatch('applicationModel/bumpConnectionGeneration')
				.catch((error) => Logger.error('ConnectionService: bumpConnectionGeneration error', error))
			;
		}
	}

	module.exports = {
		ConnectionService,
	};
});

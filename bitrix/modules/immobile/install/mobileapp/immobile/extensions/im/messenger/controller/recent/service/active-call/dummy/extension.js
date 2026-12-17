/**
 * @module im/messenger/controller/recent/service/active-call/dummy
 */
jn.define('im/messenger/controller/recent/service/active-call/dummy', (require, exports, module) => {
	const { BaseUiRecentService } = require('im/messenger/controller/recent/service/base');

	/**
	 * @implements {IActiveCallService}
	 */
	class DummyActiveCallService extends BaseUiRecentService
	{
		onInit()
		{
			this.logger.log('onInit');
		}

		/**
		 * @return {Promise<void>}
		 */
		async onUiReady()
		{
			this.logger.log('onUiReady');
		}

		subscribeEvents()
		{
			this.logger.log('subscribeEvents');
		}

		requestSyncEntry()
		{
			this.logger.log('requestSyncEntry');
		}

		unsubscribeEvents()
		{
			this.logger.log('unsubscribeEvents');
		}

		redraw()
		{
			this.logger.log('redraw');
		}
	}

	module.exports = DummyActiveCallService;
});

/**
 * @module im/messenger/controller/recent/service/active-call/common
 */
jn.define('im/messenger/controller/recent/service/active-call/common', (require, exports, module) => {
	const { Type } = require('type');
	const { CallJoinStatus, ROOT_PARENT_CHAT_ID } = require('im/messenger/const');
	const { BaseUiRecentService } = require('im/messenger/controller/recent/service/base');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { RecentUiConverter } = require('im/messenger/lib/converter/ui/recent');
	const { CallManager } = require('im/messenger/lib/integration/callmobile/call-manager');

	/**
	 * @desc Shows the rows of the calls in progress in one tab. The set itself belongs to
	 * CallManager, so the service only reads it, builds the rows and keeps the list in step with it.
	 * @implements {IActiveCallService}
	 */
	class CommonActiveCallService extends BaseUiRecentService
	{
		/** @type {Set<string>} ids of the rows this service has put into the list */
		#renderedIds = new Set();

		onInit()
		{
			this.logger.log('onInit');
		}

		/**
		 * @desc The sections are already given to the widget by the render service, so a call in
		 * progress reaches the list right away: unlike the invite banner, the call row must not wait
		 * for the first server page.
		 * @return {Promise<void>}
		 */
		async onUiReady()
		{
			this.logger.log('onUiReady');

			this.redraw(CallManager.getInstance().getActiveCallList());
		}

		// region public interface

		subscribeEvents()
		{
			this.logger.log('subscribeEvents');

			CallManager.getInstance().subscribeCallListChange(this.#onCallListChange);
			this.recentLocator.get('render').registerSelfInjectedRowProvider(this.#provideCallRows);
		}

		unsubscribeEvents()
		{
			this.logger.log('unsubscribeEvents');

			// the manager outlives the tab, so a handler left behind would write into a dead widget
			CallManager.getInstance().unsubscribeCallListChange(this.#onCallListChange);
			this.recentLocator.get('render').unregisterSelfInjectedRowProvider(this.#provideCallRows);
		}

		/**
		 * @desc Brings the list to the calls of the given set this tab shows: the rows that left it,
		 * or stopped passing the selection, are removed one by one and the shown rows are put back.
		 * Idempotent by content - the same set gives neither a duplicate nor a native call, because
		 * the upsert path skips a row equal to the rendered one.
		 * No active filter gate here on purpose: unlike the invite banner, the call row stays visible
		 * under any filter.
		 * @param {Array<CallItemData>} callList
		 */
		redraw(callList)
		{
			this.logger.log('redraw', callList);

			const shownCallList = this.#selectShownCalls(callList);
			const ids = this.#getRowIds(shownCallList);
			const removedIds = [...this.#renderedIds].filter((id) => !ids.has(id));
			const renderService = this.recentLocator.get('render');

			if (Type.isArrayFilled(removedIds))
			{
				// a service row: its removal is not a change of the tab composition, so it must not
				// push the accumulated batch of the coalescing scope out
				renderService.deleteItems(removedIds.map((id) => ({ id })), { isServiceRow: true });
			}

			if (Type.isArrayFilled(shownCallList))
			{
				// only upsertPreparedItems: setPreparedItems leads into the full replace, where the
				// service rows are dropped from the incoming set, and the row would erase itself
				renderService.upsertPreparedItems(this.#buildRows(shownCallList));
			}

			if (Type.isArrayFilled(removedIds) || Type.isArrayFilled(shownCallList))
			{
				// force is mandatory: without it an active coalescing scope suppresses the pass and the
				// row waits up to two seconds. Not awaited: the pass of the subscriber is chained after
				// the one this call may have arrived from
				void renderService.renderInstant({ force: true });
			}

			this.#renderedIds = ids;
		}

		// endregion public interface

		/**
		 * @param {Array<CallItemData>} shownCallList
		 * @return {Set<string>}
		 */
		#getRowIds(shownCallList)
		{
			return new Set(shownCallList.map((callItemData) => String(callItemData.id)));
		}

		/**
		 * @param {Array<CallItemData>} shownCallList
		 * @return {Array<CallItem>}
		 */
		#buildRows(shownCallList)
		{
			return shownCallList.map(({ call, callStatus }) => RecentUiConverter.toCallItem(callStatus, call));
		}

		/**
		 * @return {MessengerCoreStore}
		 */
		get #store()
		{
			return serviceLocator.get('core').getStore();
		}

		/**
		 * @desc A global tab shows every call in progress, a project list shows the calls of the
		 * project and the call the user is in on this device, whoever owns its chat.
		 * @param {Array<CallItemData>} callList
		 * @return {Array<CallItemData>}
		 */
		#selectShownCalls(callList)
		{
			const parentChatId = this.recentLocator.get('parentChatId') ?? ROOT_PARENT_CHAT_ID;
			if (parentChatId === ROOT_PARENT_CHAT_ID)
			{
				return callList;
			}

			return callList.filter((callItemData) => this.#isShownInProject(callItemData, parentChatId));
		}

		/**
		 * @desc The own call needs no dialog: while the project covers the global tab, this list is the
		 * only way back into it, and the parent chat of a dialog restored from the local database is 0.
		 * @param {CallItemData} callItemData
		 * @param {number} parentChatId
		 * @return {boolean}
		 */
		#isShownInProject({ call, callStatus }, parentChatId)
		{
			if (callStatus === CallJoinStatus.local)
			{
				return true;
			}

			const dialog = this.#store.getters['dialoguesModel/getById'](call.associatedEntity.id);
			if (!dialog)
			{
				return false;
			}

			return dialog.chatId === parentChatId || dialog.parentChatId === parentChatId;
		}

		/**
		 * @param {Array<CallItemData>} callList
		 */
		#onCallListChange = (callList) => {
			this.logger.log('#onCallListChange', callList);

			this.redraw(callList);
		};

		/**
		 * @desc Asked by the render service right before the native call of a full replace: the rows go
		 * to the native list in the same call as the content, so the call row never leaves the screen.
		 * The set of the manager is read anew, like on a redraw, and the rows handed over become the
		 * rendered ones - the replace wipes every other call row.
		 * @return {Array<CallItem>}
		 */
		#provideCallRows = () => {
			const shownCallList = this.#selectShownCalls(CallManager.getInstance().getActiveCallList());
			this.logger.log('#provideCallRows', shownCallList);

			this.#renderedIds = this.#getRowIds(shownCallList);

			return this.#buildRows(shownCallList);
		};
	}

	module.exports = CommonActiveCallService;
});

/**
 * @module im/messenger/view/dialog/bottom-buttons-panel
 */
jn.define('im/messenger/view/dialog/bottom-buttons-panel', (require, exports, module) => {
	const { EventFilterType } = require('im/messenger/const');
	const { getLogger } = require('im/messenger/lib/logger');

	const { StateManager } = require('im/messenger/view/lib/state-manager');
	const { ProxyView } = require('im/messenger/view/lib/proxy-view');

	const logger = getLogger('dialog--bottom-buttons-panel');

	class DialogBottomButtonsPanel extends ProxyView
	{
		/** @type {number} */
		#lastShowId = 0;

		/**
		 * @param {JNChatBottomButtonsPanel} ui
		 * @param {EventFilter} eventFilter
		 */
		constructor(ui, eventFilter)
		{
			super(ui, eventFilter);

			this.stateManager = new StateManager({ isShow: false });
		}

		/**
		 * @return {AvailableEventCollection}
		 */
		getAvailableEvents()
		{
			return {
				[EventFilterType.selectMessagesMode]: [],
			};
		}

		/**
		 * Resolves even when the native side refuses the panel: the next show then reaches the native again.
		 *
		 * @param {BottomButtonsPanelShowParams} params
		 * @return {Promise<void>}
		 */
		show(params)
		{
			const newState = { ...params, isShow: true };
			if (!this.isUiAvailable() || !this.stateManager.hasChanges(newState))
			{
				return Promise.resolve();
			}

			const previousState = { ...this.stateManager.state };
			this.stateManager.updateState(newState);
			this.#lastShowId++;
			const showId = this.#lastShowId;

			const onRefuse = (error) => {
				logger.error(`${this.constructor.name}.show: the native panel refused to show, code:`, error?.code, error);

				// a refusal that arrives after a newer show, a hide or a replacement must not touch the newer state
				if (showId !== this.#lastShowId)
				{
					return;
				}

				// A refused update leaves the previous panel on screen: its state comes back, so the next hide
				// reaches the native and the next show of the refused params is sent again.
				this.stateManager = new StateManager(previousState.isShow ? previousState : { isShow: false });
			};

			try
			{
				return Promise.resolve(this.ui.show(params)).catch(onRefuse);
			}
			catch (error)
			{
				onRefuse(error);

				return Promise.resolve();
			}
		}

		/**
		 * @param {boolean} [isAnimated=false]
		 * @return {Promise<void>}
		 */
		hide(isAnimated = false)
		{
			if (!this.isUiAvailable() || !this.stateManager.state.isShow)
			{
				return Promise.resolve();
			}

			this.markHidden();

			try
			{
				return Promise.resolve(this.ui.hide({ animated: isAnimated })).catch((error) => {
					logger.error(`${this.constructor.name}.hide error:`, error);
				});
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.hide error:`, error);

				return Promise.resolve();
			}
		}

		/**
		 * Records that the native side replaced the panel on its own (the join button does), without a native call.
		 */
		markHidden()
		{
			// A show still waiting for the native answer is outdated now: its late refusal must not restore it.
			this.#lastShowId++;
			this.stateManager.updateState({ isShow: false });
		}
	}

	module.exports = {
		DialogBottomButtonsPanel,
	};
});

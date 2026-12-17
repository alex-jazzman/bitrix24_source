/**
 * @module im/messenger/controller/recent/service/floating-button/common
 */
jn.define('im/messenger/controller/recent/service/floating-button/common', (require, exports, module) => {
	const { Type } = require('type');
	const { Color } = require('tokens');
	const { isEqual } = require('utils/object');
	const { Icon } = require('ui-system/blocks/icon');
	const { EventType } = require('im/messenger/const');
	const { RecentEventType } = require('im/messenger/controller/recent/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { BaseUiRecentService } = require('im/messenger/controller/recent/service/base');
	const { requireLazy } = require('require-lazy');

	/**
	 * @implements {IFloatingButtonService}
	 * @class CommonFloatingButtonService
	 * @extends {BaseUiRecentService<CommonFloatingButtonServiceProps>}
	 */
	class CommonFloatingButtonService extends BaseUiRecentService
	{
		onInit()
		{
			this.logger.log('onInit');

			this.isTapProcessing = false;

			if (Type.isFunction(this.props.onTap))
			{
				this.tapHandler = async () => {
					if (this.isTapProcessing)
					{
						this.logger.log('tapHandler: event in progress, tap ignored');

						return;
					}
					this.isTapProcessing = true;

					try
					{
						await this.props.onTap();
					}
					catch (error)
					{
						this.logger.error('tapHandler: error in onTap', error);
					}
					finally
					{
						this.isTapProcessing = false;
					}
				};
			}
			else
			{
				this.logger.error('onInit: props.onTap must be a function');
			}

			this.checkShouldShowButton = Type.isFunction(this.props.checkShouldShowButton)
				? this.props.checkShouldShowButton
				: () => true
			;

			this.renderedButton = {};
			this.itemCollectionSize = null;
			this.voiceButtonRevision = 0;
			// iOS may drop or leave stale the voice button of a tab that has left the screen.
			this.recheckVoiceButton = () => {
				if (this.ui)
				{
					this.registerVoiceButton(this.ui);
				}
			};
		}

		async onUiReady(ui)
		{
			this.logger.log('onUiReady');
			/** @type {BaseList} */
			this.ui = ui;
			ui.on('onViewRemoved', () => this.voiceButtonRevision++);
			this.registerVoiceButton(ui);
		}

		/**
		 * @private
		 * @param {BaseList} ui
		 */
		registerVoiceButton(ui)
		{
			const revision = ++this.voiceButtonRevision;
			void requireLazy('bitrix-gpt/button', false).then((voiceButton) => {
				if (revision !== this.voiceButtonRevision || this.ui !== ui || !this.recentLocator.has('ui'))
				{
					return;
				}

				voiceButton?.setVoiceButton(ui, true, () => ({
					module: 'im',
					screen: 'im.recent',
					tabId: this.recentLocator.get('id'),
					recentSection: this.recentLocator.get('recentSection'),
					filter: { id: this.recentLocator.get('filter')?.getCurrentFilterId() },
				}));
			}).catch((error) => this.logger.error('voice button load failed', error));
		}

		// region public interface

		subscribeEvents()
		{
			this.unsubscribeRecentActivation();
			const emitter = serviceLocator.get('emitter');
			emitter.on(EventType.recentManager.initController, this.recheckVoiceButton);
			emitter.on(EventType.recentManager.resumeController, this.recheckVoiceButton);
			this.recentLocator.get('emitter')
				.on(
					RecentEventType.render.itemCollectionSizeChanged,
					this.itemCollectionSizeChangedHandler,
				)
			;
		}

		unsubscribeEvents()
		{
			this.unsubscribeRecentActivation();
			this.recentLocator.get('emitter')
				.off(
					RecentEventType.render.itemCollectionSizeChanged,
					this.itemCollectionSizeChangedHandler,
				)
			;
		}

		/**
		 * @private
		 */
		unsubscribeRecentActivation()
		{
			const emitter = serviceLocator.get('emitter');
			emitter.off(EventType.recentManager.initController, this.recheckVoiceButton);
			emitter.off(EventType.recentManager.resumeController, this.recheckVoiceButton);
		}

		isCreationAvailable()
		{
			return this.checkShouldShowButton() === true;
		}

		redraw()
		{
			const size = this.recentLocator.get('render').getItemCollectionSize();
			void this.itemCollectionSizeChangedHandler(size);
		}

		// endregion public interface

		/**
		 * @private
		 */
		async renderButton()
		{
			if (!this.isCreationAvailable())
			{
				await this.setFloatingButtonIfNeeded({});

				return;
			}

			await this.setFloatingButtonIfNeeded(this.createButton());
		}

		/**
		 * @private
		 */
		async renderAccentButton()
		{
			if (!this.isCreationAvailable())
			{
				await this.setFloatingButtonIfNeeded({});

				return;
			}

			await this.setFloatingButtonIfNeeded(this.createAccentButton());
		}

		/**
		 * @private
		 * @return {MessengerCoreStore}
		 */
		get store()
		{
			return serviceLocator.get('core').getStore();
		}

		/**
		 * @private
		 * @return {Promise<void>}
		 */
		itemCollectionSizeChangedHandler = async (itemCollectionSize) => {
			this.logger.log('itemCollectionSizeChangedHandler', itemCollectionSize);

			if (!this.isCreationAvailable())
			{
				this.itemCollectionSize = null;
				await this.setFloatingButtonIfNeeded({});

				return;
			}

			if (itemCollectionSize === this.itemCollectionSize)
			{
				this.logger.log('itemCollectionSizeChangedHandler skipped');

				return;
			}

			if (itemCollectionSize > 0)
			{
				await this.renderButton();
			}
			else
			{
				await this.renderAccentButton();
			}

			this.itemCollectionSize = itemCollectionSize;
			this.logger.log('itemCollectionSizeChangedHandler complete');
		};

		/**
		 * @private
		 */
		createButton()
		{
			return {
				type: 'plus',
				callback: this.tapHandler,
				icon: Icon.PLUS.getIconName(),
				animation: 'hide_on_scroll',
				color: Color.accentBrandBlue.toHex(),
				showLoader: false,
				accentByDefault: false,
			};
		}

		/**
		 * @private
		 */
		createAccentButton()
		{
			const button = this.createButton();
			button.accentByDefault = true;

			return button;
		}

		/**
		 * @private
		 */
		async setFloatingButtonIfNeeded(button)
		{
			await this.uiReadyPromise;
			if (!this.isCreationAvailable())
			{
				button = {};
			}

			const noChanges = isEqual(button, this.renderedButton);
			if (noChanges)
			{
				return;
			}

			this.ui.setFloatingButton(button);
			this.renderedButton = button;

			this.logger.log('setFloatingButtonIfNeeded complete');
		}
	}

	module.exports = CommonFloatingButtonService;
});

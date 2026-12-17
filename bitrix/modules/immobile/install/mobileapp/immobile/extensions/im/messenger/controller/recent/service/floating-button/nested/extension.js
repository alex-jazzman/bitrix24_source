/**
 * @module im/messenger/controller/recent/service/floating-button/nested
 */
jn.define('im/messenger/controller/recent/service/floating-button/nested', (require, exports, module) => {
	const { Type } = require('type');
	const { Color } = require('tokens');
	const { isEqual } = require('utils/object');
	const { Icon } = require('ui-system/blocks/icon');
	const { RecentEventType } = require('im/messenger/controller/recent/const');
	const { EventType } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { BaseUiRecentService } = require('im/messenger/controller/recent/service/base');
	const { CollabEntityCreationController } = require('im/messenger/controller/collab-entity-creation-selector');
	const { requireLazy } = require('require-lazy');

	/**
	 * @implements {IFloatingButtonService}
	 * @class NestedFloatingButtonService
	 * @extends {BaseUiRecentService<NestedFloatingButtonServiceProps>}
	 */
	class NestedFloatingButtonService extends BaseUiRecentService
	{
		onInit()
		{
			this.logger.log('onInit');

			this.isTapProcessing = false;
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

			this.checkShouldShowButton = Type.isFunction(this.props.checkShouldShowButton)
				? this.props.checkShouldShowButton
				: () => true
			;

			if (Type.isFunction(this.props.onDirectCreate))
			{
				this.tapHandler = async () => {
					if (this.isTapProcessing)
					{
						return;
					}
					this.isTapProcessing = true;

					try
					{
						const parentChatId = this.recentLocator.get('parentChatId');
						await this.props.onDirectCreate(parentChatId);
					}
					catch (error)
					{
						this.logger.error('tapHandler: error in onDirectCreate', error);
					}
					finally
					{
						this.isTapProcessing = false;
					}
				};
			}
			else
			{
				this.tapHandler = async () => {
					if (this.isTapProcessing)
					{
						return;
					}
					this.isTapProcessing = true;

					try
					{
						const parentChatId = this.recentLocator.get('parentChatId');
						const controller = new CollabEntityCreationController(parentChatId);
						await controller.open();
					}
					catch (error)
					{
						this.logger.error('tapHandler: error', error);
					}
					finally
					{
						this.isTapProcessing = false;
					}
				};
			}
		}

		async onUiReady(ui)
		{
			this.logger.log('onUiReady');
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
					screen: 'im.recent.nested',
					module: 'im',
					tabId: this.recentLocator.get('id'),
					recentSection: this.recentLocator.get('recentSection'),
					filter: { id: this.recentLocator.get('filter')?.getCurrentFilterId() },
					parentChatId: this.recentLocator.get('parentChatId'),
					...this.recentLocator.get('getVoiceContext')(),
				}));
			}).catch((error) => this.logger.error('voice button load failed', error));
		}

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

		async renderButton()
		{
			if (!this.isCreationAvailable())
			{
				await this.setFloatingButtonIfNeeded({});

				return;
			}

			await this.setFloatingButtonIfNeeded(this.createButton());
		}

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
		 */
		itemCollectionSizeChangedHandler = async (itemCollectionSize) => {
			if (!this.isCreationAvailable())
			{
				this.itemCollectionSize = null;
				await this.setFloatingButtonIfNeeded({});

				return;
			}

			if (itemCollectionSize === this.itemCollectionSize)
			{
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
		}
	}

	module.exports = NestedFloatingButtonService;
});

/**
 * @module im/messenger/controller/recent/service/empty-state/common
 */
jn.define('im/messenger/controller/recent/service/empty-state/common', (require, exports, module) => {
	const { Type } = require('type');
	const { isEqual } = require('utils/object');
	const { RecentEventType } = require('im/messenger/controller/recent/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Feature } = require('im/messenger/lib/feature');
	const { MessengerIcon, IconType } = require('im/messenger/assets/icon');
	const { BaseUiRecentService } = require('im/messenger/controller/recent/service/base');
	const { RecentItemType } = require('im/messenger/controller/recent/service/render/lib/convertor/const');
	const CommonFilterEmptyScreen = require('im/messenger/controller/recent/service/empty-state/lib/filter/common');

	const EMPTY_STATE_ROW_ID = 'empty-state';
	// the section of the ordinary rows of every tab with the call rows: the call section heads the list
	const EMPTY_STATE_ROW_SECTION = 'general';

	/**
	 * @implements {IEmptyStateService}
	 * @class CommonEmptyStateService
	 * @extends {BaseUiRecentService<CommonEmptyStateServiceProps>}
	 */
	class CommonEmptyStateService extends BaseUiRecentService
	{
		/** @type {Promise<void>} */
		#updateChain = Promise.resolve();
		#isSubscribed = false;
		#geometryToken = 0;
		#geometryGeneration = -1;
		#geometryComponent = null;
		#geometryWelcomeScreen = null;
		#geometryApi = null;
		#geometrySnapshot = null;
		#geometryRequested = false;

		onInit()
		{
			this.logger.log('onInit');

			this.WelcomeScreenClass = require(this.props.welcomeScreenExtension);
		}

		/**
		 * @param {BaseList} ui
		 */
		async onUiReady(ui)
		{
			this.logger.log('onUiReady');

			this.#unsubscribeGeometry();
			this.ui = ui;
			ui.on('onViewRemoved', () => {
				if (this.ui === ui)
				{
					this.#unsubscribeGeometry();
					this.renderedWelcomeScreen = null;
				}
			});
			this.renderedWelcomeScreen = null;
		}

		/**
		 * @desc The controller calls it on every first server page - a filter switch, a reload of the
		 * list - so a repeated call keeps the one subscription.
		 */
		subscribeEvents()
		{
			if (this.#isSubscribed)
			{
				return;
			}
			this.#isSubscribed = true;

			const emitter = this.recentLocator.get('emitter');

			emitter.on(RecentEventType.render.itemCollectionSizeWithoutCallRowsChanged, this.#onCollectionChanged);
			emitter.on(RecentEventType.render.callRowCountChanged, this.#onCollectionChanged);
			emitter.on(RecentEventType.render.fullReplaceCompleted, this.#onFullReplaceCompleted);
		}

		unsubscribeEvents()
		{
			this.#unsubscribeGeometry();
			if (!this.#isSubscribed)
			{
				return;
			}
			this.#isSubscribed = false;

			const emitter = this.recentLocator.get('emitter');

			emitter.off(RecentEventType.render.itemCollectionSizeWithoutCallRowsChanged, this.#onCollectionChanged);
			emitter.off(RecentEventType.render.callRowCountChanged, this.#onCollectionChanged);
			emitter.off(RecentEventType.render.fullReplaceCompleted, this.#onFullReplaceCompleted);
		}

		/**
		 * @desc Builds the shown empty state anew: the filter, and with it the texts, may have changed.
		 */
		redraw()
		{
			this.#scheduleUpdate(true);
		}

		/**
		 * @private
		 */
		get isWelcomeScreenShown()
		{
			return !Type.isNull(this.renderedWelcomeScreen);
		}

		/**
		 * @private
		 */
		async show()
		{
			this.logger.log('show');
			await this.uiReadyPromise;
			this.renderWelcomeScreen();
		}

		/**
		 * @desc Fires the optional onActivatedWhenEmpty callback if the recent list is currently
		 * empty (the empty-state condition: no items besides the active call rows and the empty
		 * state row, and no selected filter). Called on tab activation only - it does NOT render
		 * anything, so switching tabs does not re-render the welcome screen, and a spontaneous size
		 * change (e.g. hiding the last chat) does not trigger it. Used e.g. to auto-open the copilot
		 * draft chat when entering an empty tab.
		 */
		notifyActivatedWhenEmpty()
		{
			if (this.hasSelectedFilter || !Type.isFunction(this.props.onActivatedWhenEmpty))
			{
				return;
			}

			if (this.recentLocator.get('render').getItemCollectionSizeWithoutCallRows() !== 0)
			{
				return;
			}

			void this.props.onActivatedWhenEmpty();
		}

		/**
		 * @private
		 */
		async hide()
		{
			this.logger.log('hide');
			this.#unsubscribeGeometry();
			await this.uiReadyPromise;
			if (this.isWelcomeScreenShown === false)
			{
				return;
			}

			this.ui.welcomeScreen.hide();
			this.renderedWelcomeScreen = null;
			this.logger.log('hide complete');
		}

		/**
		 * @private
		 * @return {MessengerCoreStore}
		 */
		get store()
		{
			return serviceLocator.get('core').getStore();
		}

		get hasSelectedFilter()
		{
			if (!this.recentLocator.has('filter'))
			{
				return false;
			}

			return this.recentLocator.get('filter').hasSelectedFilter();
		}

		#onCollectionChanged = () => {
			this.#scheduleUpdate(false);
		};

		/**
		 * @desc The full replace has wiped the empty state row, and no size signal tells about it: the
		 * sizes the service reads leave that row out. The call rows came with the replaced set, and the
		 * signal comes at the end of its pass, so the decision is taken over the list the pass has left.
		 * It needs no rebuild: the wiped row and an overlay that was not needed before the replace are
		 * built anew anyway.
		 */
		#onFullReplaceCompleted = () => {
			this.#scheduleUpdate(false);
		};

		/**
		 * @desc The decisions await the passes of their own rows, so they go one by one: a decision
		 * taken over the list another one is still changing could put the overlay over the row.
		 * @param {boolean} isRebuild
		 */
		#scheduleUpdate(isRebuild)
		{
			this.#updateChain = this.#updateChain
				.then(() => this.#update(isRebuild))
				.catch((error) => this.logger.error('update error', error))
			;
		}

		/**
		 * @desc One decision per change of the inputs, idempotent: content rows leave neither the
		 * overlay nor the row, call rows alone get the row under them, and an empty tab gets the
		 * overlay. The overlay leaves before the row comes and the row leaves before the overlay
		 * comes, so the two are never on the screen together.
		 * @param {boolean} isRebuild
		 * @return {Promise<void>}
		 */
		async #update(isRebuild)
		{
			const render = this.recentLocator.get('render');
			if (render.getItemCollectionSizeWithoutCallRows() > 0)
			{
				await this.#removeRow();
				await this.hide();

				return;
			}

			if (render.getCallRowCount() > 0)
			{
				// explicitly: the native list hides the overlay by itself when rows come, and the
				// service would go on describing an overlay nobody sees
				await this.hide();
				await this.#putRow(isRebuild);

				return;
			}

			await this.#removeRow();
			this.#updateGeometry();
			if (isRebuild || !this.isWelcomeScreenShown)
			{
				await this.show();
			}
		}

		/**
		 * @param {boolean} isRebuild
		 * @return {Promise<void>}
		 */
		async #putRow(isRebuild)
		{
			const render = this.recentLocator.get('render');
			if (render.hasItemRendered(EMPTY_STATE_ROW_ID) && !isRebuild)
			{
				return;
			}

			// only upsertPreparedItems: setPreparedItems leads into the full replace, where the service
			// rows are dropped from the incoming set, and the row would erase itself. An unchanged row
			// reaches no native call: the upsert skips a row equal to the rendered one
			render.upsertPreparedItems([this.#createRow()]);
			// force is mandatory: without it an active coalescing scope suppresses the pass
			await render.renderInstant({ force: true });
		}

		/**
		 * @return {Promise<void>}
		 */
		async #removeRow()
		{
			const render = this.recentLocator.get('render');
			if (!render.hasItemRendered(EMPTY_STATE_ROW_ID))
			{
				return;
			}

			// a service row: its removal is not a change of the tab composition
			render.deleteItems([{ id: EMPTY_STATE_ROW_ID }], { isServiceRow: true });
			await render.renderInstant({ force: true });
		}

		/**
		 * @desc The compact form of the welcome screen: its texts and picture, no tap, no selection
		 * and no swipe actions.
		 * @return {EmptyStateRow}
		 */
		#createRow()
		{
			const { title, description, iconType } = this.#getWelcomeScreenContent(this.#getWelcomeScreen());

			return {
				id: EMPTY_STATE_ROW_ID,
				type: RecentItemType.emptyState,
				sectionCode: EMPTY_STATE_ROW_SECTION,
				title,
				subtitle: description,
				imageUrl: MessengerIcon.getByType(iconType),
				useLetterImage: true,
				unselectable: true,
				params: {
					disableTap: true,
				},
				styles: {
					image: {
						backgroundColor: '#00000000',
						image: {
							borderRadius: 0,
						},
					},
				},
			};
		}

		/**
		 * @desc What the overlay would show on this device. The widget presentation names a native
		 * icon instead of a picture, so the row takes the picture of the empty chat list there.
		 * @param {IWelcomeScreen} welcomeScreen
		 * @return {WelcomeScreenContent}
		 */
		#getWelcomeScreenContent(welcomeScreen)
		{
			if (this.#isLayoutUsed(welcomeScreen))
			{
				const { title, description, iconType } = welcomeScreen.getLayoutProps();

				return { title, description, iconType };
			}

			const { upperText, lowerText } = welcomeScreen.toChatRecentWidgetItem();

			return { title: upperText, description: lowerText, iconType: IconType.chatEmptyState };
		}

		/**
		 * @private
		 */
		renderWelcomeScreen()
		{
			const welcomeScreen = this.#getWelcomeScreen();

			const geometryRequested = this.#canUseGeometry(welcomeScreen);
			this.#updateGeometry();
			if (isEqual(welcomeScreen, this.renderedWelcomeScreen)
				&& geometryRequested === this.#geometryRequested)
			{
				return;
			}

			this.#unsubscribeGeometry();
			this.#geometryRequested = geometryRequested;
			this.ui.welcomeScreen.hide();
			this.#showWelcomeScreen(welcomeScreen);

			this.renderedWelcomeScreen = welcomeScreen;
			this.logger.log('renderWelcomeScreen complete');
		}

		/**
		 * @private
		 */
		#showWelcomeScreen(welcomeScreen)
		{
			if (this.#isLayoutUsed(welcomeScreen))
			{
				const component = welcomeScreen.toLayoutComponent();
				const geometryMode = this.#geometryRequested && Type.isFunction(component?.setGeometry);
				if (geometryMode)
				{
					this.#geometryComponent = component;
					this.#geometryWelcomeScreen = welcomeScreen;
					this.#updateGeometry();
				}
				this.ui.welcomeScreen.showLayout(component);
				if (geometryMode)
				{
					this.#subscribeGeometry();
				}

				return;
			}

			this.ui.welcomeScreen.show(welcomeScreen.toChatRecentWidgetItem());
		}

		#canUseGeometry(welcomeScreen)
		{
			return Feature.isWelcomeScreenCreationGeometryEnabled
				&& Type.isFunction(this.ui.welcomeScreen.setGeometryListener)
				&& !this.hasSelectedFilter
				&& this.#isLayoutUsed(welcomeScreen)
			;
		}

		#subscribeGeometry()
		{
			const token = ++this.#geometryToken;
			this.#geometryApi = this.ui.welcomeScreen;
			this.#geometryApi.setGeometryListener((snapshot) => {
				if (token !== this.#geometryToken || !this.#geometryComponent)
				{
					return;
				}
				if (!Number.isInteger(snapshot?.generation) || snapshot.generation < this.#geometryGeneration)
				{
					return;
				}
				this.#geometryGeneration = snapshot.generation;
				this.#geometrySnapshot = snapshot;
				this.#updateGeometry();
			});
		}

		#updateGeometry()
		{
			if (!this.#geometryComponent)
			{
				return;
			}

			const available = !this.hasSelectedFilter
				&& this.recentLocator.get('floating-button')?.isCreationAvailable?.() === true
			;
			const showArrow = this.#geometryWelcomeScreen.getLayoutProps?.()?.showArrow
				?? this.#geometryComponent.props.showArrow ?? true
			;
			this.#geometryComponent.setGeometry(this.#geometrySnapshot, available, showArrow);
		}

		#unsubscribeGeometry()
		{
			++this.#geometryToken;
			this.#geometryApi?.setGeometryListener(null);
			this.#geometryApi = null;
			this.#geometryComponent?.setGeometry(null);
			this.#geometryComponent = null;
			this.#geometryWelcomeScreen = null;
			this.#geometrySnapshot = null;
			this.#geometryGeneration = -1;
		}

		/**
		 * @param {IWelcomeScreen} welcomeScreen
		 * @return {boolean}
		 */
		#isLayoutUsed(welcomeScreen)
		{
			return Feature.isWelcomeScreenLayoutComponentSupported
				&& welcomeScreen.isLayoutComponentSupported?.() === true;
		}

		/**
		 * @return {IWelcomeScreen}
		 */
		#getWelcomeScreen()
		{
			const WelcomeScreenClass = this.hasSelectedFilter ? CommonFilterEmptyScreen : this.WelcomeScreenClass;
			const welcomeScreenProps = this.props.welcomeScreenProps ?? {};

			return new WelcomeScreenClass(welcomeScreenProps);
		}
	}

	module.exports = CommonEmptyStateService;
});

/**
 * @module vibecode/catalog/src/header-controller
 */
jn.define('vibecode/catalog/src/header-controller', (require, exports, module) => {
	const { Loc } = require('loc');
	const { Type } = require('type');
	const { CATALOG_TAB } = require('vibecode/catalog/src/const');

	const CATALOG_TAB_ORDER = [
		CATALOG_TAB.ALL,
		CATALOG_TAB.MINE,
		CATALOG_TAB.SHELVES,
		CATALOG_TAB.FAVORITE,
		CATALOG_TAB.ARCHIVE,
	];

	/**
	 * Tab counters follow the vibecodeconnector feature flag that extension.php sends; a server
	 * without the setting keeps them shown, as before the flag existed.
	 *
	 * @return {boolean}
	 */
	function readTabCountersVisible()
	{
		const data = typeof jnExtensionData === 'object' ? jnExtensionData.get('vibecode/catalog') : null;

		return data?.tabCounters !== false;
	}

	class VibeCodeCatalogHeaderController
	{
		/**
		 * @param {object} renderer
		 * @param {object} [options]
		 * @param {function(): boolean} [options.isTabCountersVisible]
		 */
		constructor(renderer, { isTabCountersVisible = readTabCountersVisible } = {})
		{
			this.renderer = renderer;
			this.isTabCountersVisible = isTabCountersVisible;
		}

		getHeaderConfig()
		{
			return {
				title: this.renderer.getHeaderTitle(),
				rightButtons: this.getHeaderRightButtons(),
			};
		}

		syncHeaderState()
		{
			this.updateWidgetHeader();
			this.notifyHeaderUpdate();
		}

		notifyHeaderUpdate()
		{
			if (Type.isFunction(this.renderer.props.onHeaderUpdate))
			{
				this.renderer.props.onHeaderUpdate(this.getHeaderConfig());
			}
		}

		updateWidgetHeader()
		{
			if (this.renderer.isHeaderHidden())
			{
				return;
			}

			const widget = this.renderer.props.layout;
			if (!widget)
			{
				return;
			}

			widget.setTitle?.({
				text: this.renderer.getHeaderTitle(),
			}, true);
			this.setBackdropLeftButtons(widget);
			widget.setRightButtons?.(this.getHeaderRightButtons());
		}

		setBackdropLeftButtons(widget)
		{
			widget.setLeftButtons?.([
				{
					type: 'back',
					callback: () => {
						if (this.renderer.isNested() && Type.isFunction(widget.back))
						{
							widget.back();

							return;
						}

						widget.close();
					},
				},
			]);
		}

		getHeaderRightButtons()
		{
			if (!this.renderer.getListData().isAvailable)
			{
				return [];
			}

			return [{
				id: 'vibecode_catalog_search',
				type: 'search',
				callback: this.renderer.searchController.handleSearchClick,
			}];
		}

		getCreateButtonTitle()
		{
			return Loc.getMessage('MOBILE_VIBECODE_CATALOG_CREATE_BUTTON');
		}

		shouldShowCreateButton()
		{
			return this.renderer.getListData().isAvailable === true && this.renderer.appCreation.isAvailable();
		}

		syncCreateButtonState()
		{
			this.hideCreateFloatingButton();
		}

		hideCreateFloatingButton()
		{
			const widget = this.renderer.getParentWidget();
			if (Type.isFunction(widget?.setFloatingButton))
			{
				widget.setFloatingButton({});
			}
		}

		dispose()
		{
			this.hideCreateFloatingButton();
		}

		getCatalogStateTitle(tab)
		{
			const messageId = {
				[CATALOG_TAB.SHELVES]: 'MOBILE_VIBECODE_CATALOG_TAB_SHELVES',
				[CATALOG_TAB.ALL]: 'MOBILE_VIBECODE_CATALOG_TAB_ALL',
				[CATALOG_TAB.MINE]: 'MOBILE_VIBECODE_CATALOG_TAB_MINE',
				[CATALOG_TAB.FAVORITE]: 'MOBILE_VIBECODE_CATALOG_TAB_FAVORITE',
				[CATALOG_TAB.ARCHIVE]: 'MOBILE_VIBECODE_CATALOG_TAB_ARCHIVE',
			}[tab];

			return Loc.getMessage(messageId);
		}

		getCatalogTabs()
		{
			const counts = this.isTabCountersVisible() ? this.renderer.getCatalogCounts() : null;
			const hasShelves = this.renderer.getCatalogShelves().length > 0;

			return CATALOG_TAB_ORDER
				.filter((tab) => tab !== CATALOG_TAB.SHELVES || hasShelves)
				.map((tab) => ({
					id: tab,
					title: this.getCatalogStateTitle(tab),
					counterValue: counts?.[tab],
				}))
			;
		}

		handleCatalogStateSelected(tab)
		{
			this.renderer.handleCatalogStateChange(tab);
		}

		/**
		 * The current search query becomes the prompt of the new app.
		 */
		handleCreateButtonClick = () => {
			return this.renderer.appCreation.create(this.renderer.searchController.getSearchQuery());
		};
	}

	module.exports = {
		VibeCodeCatalogHeaderController,
	};
});

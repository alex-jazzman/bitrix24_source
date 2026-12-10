/**
 * @module vibecode/catalog/src/shelf-view
 */
jn.define('vibecode/catalog/src/shelf-view', (require, exports, module) => {
	const { PureComponent } = require('layout/pure-component');
	const { Loc } = require('loc');
	const { Color, Component, Indent } = require('tokens');
	const { Text4, Text5 } = require('ui-system/typography/text');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { VibeCodeCatalogItem } = require('vibecode/catalog/item');

	const CARD_WIDTH = 160;
	const CARD_HEIGHT = 160;
	// A refresh restores only the cards around the current position; the rest is paged in on scroll.
	const VISIBLE_AHEAD_ON_REFRESH = 10;

	/**
	 * Draws one shelf. The rows belong to its pager: the view only reads them and asks for
	 * the next page, a retry or a refresh.
	 */
	class VibeCodeCatalogShelfView extends PureComponent
	{
		constructor(props)
		{
			super(props);
			this.pager = props.pager;
			this.state = { revision: 0, height: this.pager.viewport.height ?? CARD_HEIGHT };
			this.scrollRef = null;
			this.disposed = false;
		}

		componentDidMount()
		{
			this.props.renderer.shelfRefs.set(this.props.shelf.key, this);
			if (!this.pager.loaded || this.pager.dirty)
			{
				void this.refresh();
			}
		}

		componentWillReceiveProps(props)
		{
			if (props.pager !== this.pager)
			{
				this.pager.abort();
				this.pager = props.pager;
			}
		}

		componentDidUpdate()
		{
			if (!this.pager.loaded && !this.pager.loading && !this.pager.error)
			{
				void this.refresh();
			}
		}

		componentWillUnmount()
		{
			this.disposed = true;
			this.pager.abort();
			if (this.props.renderer.shelfRefs.get(this.props.shelf.key) === this)
			{
				this.props.renderer.shelfRefs.delete(this.props.shelf.key);
			}
		}

		update()
		{
			if (!this.disposed)
			{
				this.setState({ revision: this.state.revision + 1 });
			}
		}

		/**
		 * Reads the shelf again from its first page, as far as the cards around the current position.
		 *
		 * @return {Promise<void>}
		 */
		refresh()
		{
			const { items, viewport } = this.pager;

			return this.pager.refresh({
				targetCount: Math.min(items.length, (viewport.firstVisibleIndex ?? 0) + VISIBLE_AHEAD_ON_REFRESH),
			});
		}

		handleViewableItemsChanged = (sections = []) => {
			const indexes = sections.flatMap((section) => section.items ?? [])
				.filter((index) => Number.isInteger(index) && index >= 0 && index < this.pager.items.length)
				.sort((first, second) => first - second);
			if (indexes.length === 0)
			{
				return;
			}

			if (this.restoringIndex !== null && this.restoringIndex !== undefined)
			{
				if (!indexes.includes(this.restoringIndex))
				{
					return;
				}

				this.restoringIndex = null;
			}

			this.props.renderer.itemActionsController.handleCardsView(
				indexes.map((index) => this.pager.items[index]),
				this.props.shelf.key,
			);

			this.pager.setViewport({
				firstVisibleIndex: indexes[0],
				firstVisibleItemId: this.pager.items[indexes[0]].id,
			});
			if (!this.pager.error && indexes[indexes.length - 1] >= this.pager.items.length - 4)
			{
				void this.pager.loadNext();
			}
		};

		restorePosition()
		{
			const { firstVisibleIndex, firstVisibleItemId } = this.pager.viewport;
			const itemIndex = this.pager.items.findIndex((item) => item.id === firstVisibleItemId);
			const index = itemIndex >= 0 ? itemIndex : firstVisibleIndex ?? 0;
			if (index > 0 && this.scrollRef && this.pager.items.length > 0)
			{
				this.restoringIndex = Math.min(index, this.pager.items.length - 1);
				this.scrollRef.scrollTo(0, this.restoringIndex, false, Application.getPlatform() === 'android' ? 'top' : 'left');
			}
		}

		handleContentLayout = ({ height }) => {
			const savedHeight = this.pager.viewport.height;
			if (Application.getPlatform() !== 'android' && height > 0 && (!savedHeight || height > savedHeight))
			{
				this.pager.setViewport({ height });
				this.setState({ height });
			}
		};

		renderGridItem = (item) => {
			const { renderer, shelf } = this.props;
			const testId = renderer.getTestId(`shelf-${shelf.key}`);
			if (item.type === 'catalog-status')
			{
				return View(
					{ style: { width: CARD_WIDTH, height: this.state.height, justifyContent: 'center' } },
					this.pager.loading && Text5({
						testId: `${testId}-loading`,
						text: Loc.getMessage('MOBILE_VIBECODE_CATALOG_LOADING'),
						color: Color.base3,
					}),
					this.pager.error && Button({
						testId: `${testId}-retry`,
						text: Loc.getMessage('MOBILE_VIBECODE_CATALOG_RETRY'),
						design: ButtonDesign.PLAIN,
						size: ButtonSize.S,
						onClick: () => this.pager.retry(),
					}),
				);
			}

			return View(
				{ key: item.key, style: { width: CARD_WIDTH + Indent.L.toNumber(), height: this.state.height } },
				VibeCodeCatalogItem({
					key: item.key,
					testId: `${testId}-item`,
					item,
					vertical: true,
					width: CARD_WIDTH,
					height: this.state.height,
					onLayout: this.handleContentLayout,
					params: renderer.getItemParams(shelf.key),
					itemDetailOpenHandler: renderer.itemActionsController.handleItemClick,
				}),
			);
		};

		render()
		{
			const { renderer, shelf } = this.props;
			const testId = renderer.getTestId(`shelf-${shelf.key}`);
			const title = Loc.getMessage(`MOBILE_VIBECODE_CATALOG_SHELF_${shelf.key.toUpperCase()}`, {
				'#COUNT#': shelf.count,
			});
			const items = this.pager.items.map((item) => ({ ...item, key: `${shelf.key}-${item.id}`, type: 'catalog-card', layoutHeight: this.state.height }));
			if (this.pager.loading || this.pager.error)
			{
				items.push({ key: `${shelf.key}-status`, type: 'catalog-status', loading: this.pager.loading, error: this.pager.error });
			}

			return View(
				{ testId, style: { marginBottom: Indent.XL3.toNumber() } },
				Text4({
					testId: `${testId}-title`,
					text: title,
					accent: true,
					style: { marginHorizontal: Component.paddingLr.toNumber(), marginBottom: Indent.L.toNumber() },
				}),
				GridView({
					testId: `${testId}-scroll`,
					params: { orientation: 'horizontal', rows: 1 },
					showsHorizontalScrollIndicator: false,
					showScrollIndicator: false,
					animateDataUpdates: false,
					style: { height: this.state.height, paddingHorizontal: Component.paddingLr.toNumber() },
					data: [{ key: shelf.key, items }],
					renderItem: this.renderGridItem,
					viewabilityConfig: { itemVisiblePercentThreshold: 50, waitForInteraction: false },
					onViewableItemsChanged: this.handleViewableItemsChanged,
					ref: (ref) => {
						if (ref && ref !== this.scrollRef)
						{
							this.scrollRef = ref;
							this.restorePosition();
						}
					},
				}),
			);
		}
	}

	module.exports = { VibeCodeCatalogShelfView };
});

/**
 * @module vibecode/catalog/src/search-results-view
 */
jn.define('vibecode/catalog/src/search-results-view', (require, exports, module) => {
	const { PureComponent } = require('layout/pure-component');
	const { LoadingScreen } = require('layout/ui/loading-screen');
	const { OptimizedListView } = require('layout/ui/optimized-list-view');
	const { Loc } = require('loc');
	const { Color, Component, Indent } = require('tokens');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { Text4 } = require('ui-system/typography/text');
	const { VibeCodeCatalogItem } = require('vibecode/catalog/item');
	const { CATALOG_SELECTION } = require('vibecode/catalog/src/const');
	const { VibeCodeCatalogSearchEmptyState } = require('vibecode/catalog/src/empty-states/search-empty-state');
	const { renderVibeCodeCatalogState } = require('vibecode/catalog/src/empty-states/state');

	const SEARCH_SELECTIONS = [
		CATALOG_SELECTION.SEARCH,
		CATALOG_SELECTION.SEARCH_ARCHIVE,
	];
	const SEARCH_ARCHIVE_HEADER_TYPE = 'search-archive-header';

	/**
	 * @extends {PureComponent<VibeCodeCatalogSearchResultsProps, VibeCodeCatalogSearchResultsState>}
	 */
	class VibeCodeCatalogSearchResultsView extends PureComponent
	{
		/**
		 * @param {VibeCodeCatalogSearchResultsProps} props
		 */
		constructor(props)
		{
			super(props);
			this.state = { revision: 0, loading: true };
			this.disposed = false;
			this.operation = null;
			this.query = props.renderer.getRequestContext().q;
			this.listRef = null;
			this.anchor = null;
			/** @type {Map<string, VibeCodeCatalogSelectionPager>} */
			this.pagers = new Map(SEARCH_SELECTIONS.map((selection) => [
				selection,
				props.renderer.createSelectionPager(selection, () => this.update()),
			]));
		}

		componentDidMount()
		{
			this.props.renderer.bindSearchResultsRef(this);
			void this.reload();
		}

		componentWillReceiveProps(props)
		{
			if (props.generation !== this.props.generation)
			{
				void this.reload();
			}
		}

		componentWillUnmount()
		{
			this.disposed = true;
			this.abort();
			this.props.renderer.unbindSearchResultsRef(this);
		}

		abort()
		{
			this.operation = null;
			this.pagers.forEach((pager) => pager.abort());
		}

		update()
		{
			if (!this.disposed)
			{
				this.setState({ revision: this.state.revision + 1 });
			}
		}

		/**
		 * Both sections start again from their first page.
		 */
		async reload()
		{
			if (this.disposed)
			{
				return;
			}

			this.abort();
			const operation = {};
			this.operation = operation;
			this.setState({ loading: true });
			const query = this.props.renderer.getRequestContext().q;
			const keepRange = query === this.query;
			this.query = query;
			if (!keepRange)
			{
				this.anchor = null;
				this.pagers = new Map(SEARCH_SELECTIONS.map((selection) => [
					selection,
					this.props.renderer.createSelectionPager(selection, () => this.update()),
				]));
			}
			await Promise.all([...this.pagers.values()].map((pager) => pager.refresh({
				targetCount: keepRange ? pager.items.length : 0,
			})));
			if (this.operation === operation && !this.disposed)
			{
				this.setState({ loading: false }, () => this.restorePosition());
			}
		}

		async loadNextPage()
		{
			if (!this.operation || this.disposed)
			{
				return;
			}

			await Promise.all([...this.pagers.values()].map((pager) => pager.loadNext()));
		}

		updateItem(itemId, patch)
		{
			this.pagers.forEach((pager) => pager.patchItem(itemId, patch));
		}

		getPager(selection)
		{
			return this.pagers.get(selection);
		}

		getItemsCount()
		{
			return SEARCH_SELECTIONS.reduce(
				(count, selection) => count + this.getPager(selection).items.length,
				0,
			);
		}

		hasError()
		{
			return SEARCH_SELECTIONS.some((selection) => this.getPager(selection).error);
		}

		hasNextPage()
		{
			return SEARCH_SELECTIONS.some((selection) => this.getPager(selection).hasNextPage());
		}

		render()
		{
			const testId = this.props.renderer.getTestId('search-results');

			return View(
				{
					testId: `${testId}-container`,
					style: { flex: 1 },
				},
				this.renderContent(testId),
			);
		}

		renderContent(testId)
		{
			if (this.state.loading && this.getItemsCount() === 0)
			{
				return LoadingScreen({ testId: `${testId}-loading` });
			}

			if (this.getItemsCount() === 0)
			{
				if (this.hasError())
				{
					return renderVibeCodeCatalogState({
						testId: `${testId}-error`,
						title: Loc.getMessage('MOBILE_VIBECODE_CATALOG_LOAD_ERROR_TITLE'),
						description: Loc.getMessage('MOBILE_VIBECODE_CATALOG_LOAD_ERROR_DESCRIPTION'),
						actionText: Loc.getMessage('MOBILE_VIBECODE_CATALOG_RETRY'),
						onActionClick: () => this.reload(),
					});
				}

				return VibeCodeCatalogSearchEmptyState({
					testId: `${testId}-empty`,
					onReset: this.props.renderer.searchController.resetSearch,
				});
			}

			return OptimizedListView({
				testId,
				ref: (ref) => {
					this.listRef = ref;
				},
				style: { flex: 1, backgroundColor: Color.bgContentPrimary.toHex() },
				data: this.getSections(),
				isRefreshing: this.state.loading,
				onRefresh: () => this.reload(),
				onLoadMore: this.hasNextPage() ? () => this.loadNextPage() : null,
				viewabilityConfig: { itemVisiblePercentThreshold: 50, waitForInteraction: false },
				onViewableItemsChanged: this.handleViewableItemsChanged,
				renderItem: (item) => this.renderItem(item, testId),
				renderLoadMore: () => this.renderLoadMore(testId),
			});
		}

		handleViewableItemsChanged = (visibleSections = []) => {
			const sections = this.getSections();
			let anchored = false;
			visibleSections.forEach((visibleSection, sectionIndex) => {
				const section = sections[sectionIndex];
				if (!section)
				{
					return;
				}

				const items = (visibleSection.items ?? [])
					.map((index) => section.items[index])
					.filter((item) => item?.type === 'catalog-card')
				;
				if (items.length > 0 && !this.state.loading)
				{
					const pager = this.getPager(section.selection);
					const firstVisibleIndex = pager.items.findIndex((item) => item.id === items[0].id);
					pager.setViewport({ firstVisibleIndex, firstVisibleItemId: items[0].id });
					if (!anchored)
					{
						this.anchor = { selection: section.selection, ...pager.viewport };
						anchored = true;
					}
				}
				this.props.renderer.itemActionsController.handleCardsView(items, section.selection);
			});
		};

		restorePosition()
		{
			if (!this.anchor || !this.listRef)
			{
				return;
			}
			const sections = this.getSections();
			const sectionIndex = sections.findIndex((section) => section.selection === this.anchor.selection);
			if (sectionIndex >= 0)
			{
				const { items } = sections[sectionIndex];
				const index = items.findIndex((item) => item.id === this.anchor.firstVisibleItemId);
				const headerOffset = this.anchor.selection === CATALOG_SELECTION.SEARCH_ARCHIVE ? 1 : 0;
				const fallback = this.anchor.firstVisibleIndex + headerOffset;
				this.listRef.scrollTo(sectionIndex, index >= 0 ? index : Math.min(fallback, items.length - 1), false);
			}
		}

		renderItem(item, testId)
		{
			if (item.type === SEARCH_ARCHIVE_HEADER_TYPE)
			{
				return this.renderArchiveHeader();
			}

			return VibeCodeCatalogItem({
				testId: `${testId}-item`,
				item,
				params: {
					...this.props.renderer.getItemParams(item.analyticsSelection),
					showHiddenBadge: false,
				},
				itemDetailOpenHandler: this.props.renderer.itemActionsController.handleItemClick,
			});
		}

		getSections()
		{
			const lastSelection = [...SEARCH_SELECTIONS].reverse()
				.find((selection) => this.getPager(selection).items.length > 0);

			return SEARCH_SELECTIONS.map((selection) => {
				const model = this.getPager(selection);

				const items = model.items.map((item, index) => ({
					...item,
					key: `${selection}-${item.id}`,
					type: 'catalog-card',
					analyticsSelection: selection,
					isLast: selection === lastSelection && index === model.items.length - 1,
				}));
				if (selection === CATALOG_SELECTION.SEARCH_ARCHIVE && items.length > 0)
				{
					items.unshift({
						key: `${selection}-header`,
						type: SEARCH_ARCHIVE_HEADER_TYPE,
					});
				}

				return {
					key: selection,
					selection,
					items,
				};
			}).filter(({ items }) => items.length > 0);
		}

		renderArchiveHeader()
		{
			return Text4({
				testId: this.props.renderer.getTestId('search-archive-title'),
				text: Loc.getMessage('MOBILE_VIBECODE_CATALOG_SEARCH_ARCHIVE_TITLE'),
				accent: true,
				style: {
					paddingHorizontal: Component.paddingLr.toNumber(),
					paddingTop: Indent.XL.toNumber(),
					paddingBottom: Indent.S.toNumber(),
					backgroundColor: Color.bgContentPrimary.toHex(),
				},
			});
		}

		renderLoadMore(testId)
		{
			if (!this.hasError())
			{
				return null;
			}

			return Button({
				testId: `${testId}-retry`,
				text: Loc.getMessage('MOBILE_VIBECODE_CATALOG_RETRY'),
				design: ButtonDesign.PLAIN,
				size: ButtonSize.S,
				onClick: () => this.reload(),
			});
		}
	}

	module.exports = { VibeCodeCatalogSearchResultsView };
});

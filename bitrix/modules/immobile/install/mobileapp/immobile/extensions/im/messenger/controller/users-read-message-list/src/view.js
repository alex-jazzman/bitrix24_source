/**
 * @module im/messenger/controller/users-read-message-list/view
 */
jn.define('im/messenger/controller/users-read-message-list/view', (require, exports, module) => {
	const { Item } = require('im/messenger/lib/ui/base/item');
	const { LoaderItem } = require('im/messenger/lib/ui/base/loader');
	const { Logger } = require('im/messenger/lib/logger');

	/**
	 * @class UsersReadMessageListView
	 * @typedef {LayoutComponent<UsersReadMessageListViewProps, UsersReadMessageListViewState>} UsersReadMessageListView
	 */
	class UsersReadMessageListView extends LayoutComponent
	{
		/**
		 * @constructor
		 * @param {UsersReadMessageListViewProps} props
		 */
		constructor(props)
		{
			super(props);
			this.state = {
				itemList: props.itemList,
				hasNextPage: props.hasNextPage,
				isPaginationReady: !props.isInitialLoading,
				isInitialLoading: props.isInitialLoading,
			};
			this.isLoading = false;
			this.initialLoader = new LoaderItem({
				enable: true,
				text: '',
			});

			this.loader = new LoaderItem({
				enable: true,
				text: '',
			});
		}

		render()
		{
			return View(
				{},
				this.renderContent(),
			);
		}

		renderContent()
		{
			if (this.shouldRenderInitialLoader())
			{
				return View(
					{
						testId: 'users-read-message-list-initial-loader',
						style: {
							flex: 1,
							alignItems: 'center',
							justifyContent: 'center',
						},
					},
					this.initialLoader,
				);
			}

			return ListView({
				testId: 'users-read-message-list',
				ref: (ref) => {
					this.listViewRef = ref;
				},
				style: {
					marginTop: 12,
					flexDirection: 'column',
					flex: 1,
				},
				data: [{ items: this.state.itemList }],
				renderItem: (item) => {
					return View(
						{ testId: `users-read-message-list-row-${item.key}` },
						new Item({
							data: item,
							size: 'M',
							isCustomStyle: true,
							onClick: (event) => {
								this.props.callbacks.onItemClick(event);
							},
						}),
					);
				},
				onLoadMore: this.onLoadMore.bind(this),
				renderLoadMore: this.renderLoadMore.bind(this),
			});
		}

		shouldRenderInitialLoader()
		{
			return this.state.isInitialLoading;
		}

		/**
		 * @desc Update view item state
		 * @param {Array<Object|null>} items
		 * @return void
		 */
		updateItemState(items, hasNextPage)
		{
			this.setState({
				itemList: items,
				hasNextPage,
				isPaginationReady: true,
				isInitialLoading: false,
			});
		}

		async appendItems(items, hasNextPage)
		{
			if (items.length > 0)
			{
				await this.listViewRef.appendRows(items, 'none');
			}

			this.state.hasNextPage = hasNextPage;
			if (!hasNextPage)
			{
				this.loader.disable();
			}
		}

		onLoadMore()
		{
			if (!this.state.isPaginationReady || !this.state.hasNextPage || this.isLoading)
			{
				return;
			}

			this.isLoading = true;
			this.loader.enable();

			return Promise.resolve()
				.then(() => this.props.callbacks.onLoadMore())
				.catch((error) => Logger.error('UsersReadMessageListView.onLoadMore.error', error))
				.finally(() => {
					this.isLoading = false;
					this.loader.disable();
				})
			;
		}

		renderLoadMore()
		{
			if (!this.state.isPaginationReady || !this.state.hasNextPage)
			{
				return null;
			}

			return View({ testId: 'users-read-message-list-loader' }, this.loader);
		}
	}

	module.exports = { UsersReadMessageListView };
});

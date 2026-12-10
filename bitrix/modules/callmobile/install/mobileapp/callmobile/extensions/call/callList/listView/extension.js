/**
 * @module call/callList/listView
 */
jn.define('call/callList/listView', (require, exports, module) => {
	const { OptimizedListView } = require('layout/ui/optimized-list-view');
	const { LoaderItem } = require('im/messenger/lib/ui/base/loader');
	const { CallListItem } = require('call/callList/item');
	const { formatTime } = require('call/callList/utils');
	const { Color } = require('tokens');
	const { CallLogType } = require('call/const');
	const { feature } = require('native/feature');

	const isAndroid = Application.getPlatform() === 'android';

	// How close to the end of the list the user has to get for the next page to be worth asking for.
	// Not the formula of layout/ui/simple-list, which takes half of its own page size and would give 20
	// rows here: the journal pages by 40, and asking at 20 means a page for everyone who scrolled past
	// the middle of the first one. The list borrows the ORDER from the core sample - an empty onLoadMore,
	// a request driven by visible rows, a gesture before any of it - not this number.
	const MIN_ROWS_TO_LOAD_MORE = 10;

	class ListViewComponent extends LayoutComponent
	{
		constructor(props)
		{
			super(props);
			this.state = {
				isLongTapMenuOpened: false,
			};
		}

		render()
		{
			const items = Array.isArray(this.props.items) ? this.props.items : [];
			const data = [{ items: items.map((item) => ({ id: String(item.id), key: String(item.id), type: 'callListItem', item })) }];

			return OptimizedListView({
				testId: this.props.testId,
				style: this.props.style || { flex: 1 },
				data,
				renderItem: (row) => this.renderRow(row.item),
				onRefresh: this.props.onRefresh,
				isRefreshing: Boolean(this.props.isRefreshing),
				isScrollable: isAndroid ? !this.state.isLongTapMenuOpened : true,
				// The native callback is fired by the list itself, without a gesture, so it only keeps the
				// bottom loader on screen. The page is asked for by the rows the user has actually reached.
				onLoadMore: this.props.hasMore ? this.onLoadMoreDummy : null,
				// Reports come without waiting for a gesture on purpose. A tab filtered on the client can
				// show a handful of rows out of a full server page - "Incoming" asks the server by status
				// and drops the outgoing ones here - and such a list does not scroll at all. Waiting for
				// a gesture would leave its next page, and every older call in it, unreachable.
				viewabilityConfig: { waitForInteraction: false },
				onViewableItemsChanged: (viewableItems) => this.onViewableItemsChanged(viewableItems),
				renderLoadMore: () => {
					if (!this.props.hasMore)
					{
						return null;
					}

					return View(
						{
							style: {
								alignItems: 'center',
								justifyContent: 'center',
								width: '100%',
							},
						},
						new LoaderItem({ enable: true, text: '' }),
					);
				},
				actionsForItem: (_section, index) => {
					const adjustedIndex = isAndroid ? index - 1 : index;

					if (isAndroid)
					{
						this.handleLongTapMenuOpen();
					}

					return this.generateActions(adjustedIndex);
				},
				onActionClick: (_section, index, key) => {
					const adjustedIndex = isAndroid ? index - 1 : index;

					if (isAndroid)
					{
						this.handleLongTapMenuClose();
					}

					this.onAction(adjustedIndex, key);
				},
				onScrollBeginDrag: () => {
					if (isAndroid)
					{
						this.handleLongTapMenuClose();
					}
				},
			});
		}

		onLoadMoreDummy()
		{}

		onViewableItemsChanged(viewableItems)
		{
			if (!this.props.hasMore || typeof this.props.onLoadMore !== 'function')
			{
				return;
			}

			const visibleIndexes = viewableItems?.[0]?.items;
			if (!Array.isArray(visibleIndexes) || visibleIndexes.length === 0)
			{
				return;
			}

			const items = Array.isArray(this.props.items) ? this.props.items : [];
			// Unlike actionsForItem, this report numbers the rows from the first record on both platforms:
			// measured on Android, the list at the top reports 0..7 while the action panel of the same
			// first row arrives as 1.
			const lastVisibleIndex = Math.max(...visibleIndexes);
			const rowsBelow = items.length - 1 - lastVisibleIndex;

			if (rowsBelow < MIN_ROWS_TO_LOAD_MORE)
			{
				this.props.onLoadMore();
			}
		}

		handleLongTapMenuOpen()
		{
			if (!this.state.isLongTapMenuOpened)
			{
				this.setState({ isLongTapMenuOpened: true });
			}
		}

		handleLongTapMenuClose()
		{
			if (this.state.isLongTapMenuOpened)
			{
				this.setState({ isLongTapMenuOpened: false });
			}
		}

		renderRow(item)
		{
			const titleColor = (item.status === CallLogType.Status.MISSED)
				? Color.accentMainAlert.toHex()
				: Color.base1.toHex();
			const showMissedBadge = Boolean(item.isUnseen);
			const avatarBg = item.color || '';
			const timeLabel = (item.ts ? formatTime(item.ts) : (item.time || ''));

			return CallListItem({
				item,
				timeLabel,
				avatarBg,
				titleColor,
				showMissedBadge,
				onClick: () => {
					if (this.state.isLongTapMenuOpened)
					{
						this.handleLongTapMenuClose();
					}

					this.props.onItemClick?.(item);
				},
			});
		}

		generateActions(index)
		{
			const items = Array.isArray(this.props.items) ? this.props.items : [];
			const item = items[index];
			if (!item || item.isDeleting)
			{
				return { left: [], right: [] };
			}

			const isNewIconsEnabled = feature.isFeatureEnabled('listview_icons_v1');
			const right = [];

			if (typeof this.props.onDelete === 'function')
			{
				right.push({
					color: Color.accentMainAlert.toHex(),
					title: BX.message('MOBILEAPP_CALL_LIST_SWIPE_DELETE'),
					icon: isNewIconsEnabled ? 'trashcan' : 'action_delete',
					key: 'delete',
				});
			}

			right.push({
				color: Color.base4.toHex(),
				title: BX.message('MOBILEAPP_CALL_LIST_SWIPE_CHAT'),
				icon: isNewIconsEnabled ? 'chats' : 'action_unread',
				key: 'open_chat',
			});

			return { left: [], right };
		}

		onAction(index, key)
		{
			const items = Array.isArray(this.props.items) ? this.props.items : [];
			const item = items[index];

			if (!item)
			{
				return;
			}

			if (key === 'open_chat')
			{
				this.props.onOpenChat?.(item);

				return;
			}

			if (key === 'delete')
			{
				this.props.onDelete?.(item);
			}
		}
	}

	function ListView(props)
	{
		return new ListViewComponent(props);
	}

	module.exports = { ListView };
});

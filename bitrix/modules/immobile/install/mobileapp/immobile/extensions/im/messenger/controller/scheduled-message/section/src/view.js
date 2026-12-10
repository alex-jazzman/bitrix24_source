/**
 * @module im/messenger/controller/scheduled-message/section/src/view
 */
jn.define('im/messenger/controller/scheduled-message/section/src/view', (require, exports, module) => {
	const { Type } = require('type');
	const { Color, Indent } = require('tokens');
	const { last } = require('utils/array');
	const { isEqual } = require('utils/object');
	const { Box } = require('ui-system/layout/box');
	const { SpinnerLoader, SpinnerDesign } = require('layout/ui/loaders/spinner');
	const { ListViewQueueWorker } = require('layout/list-view-queue-worker');
	const { SpinnerLoaderItem } = require('im/messenger/lib/ui/base/loader');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const {
		ScheduledMessageSectionItem,
	} = require('im/messenger/controller/scheduled-message/section/src/item');
	const {
		ScheduledMessageSectionStatusScreen,
	} = require('im/messenger/controller/scheduled-message/section/src/status-screen');

	const logger = getLoggerWithContext('controller--scheduled-message-section', 'ScheduledMessageSectionView');

	const TEST_ID = 'scheduled-message-section';
	const CREATE_BUTTON_TEST_ID = 'scheduled-message-create';
	const ROW_TYPE = 'scheduledMessage';
	const ROWS_ANIMATION_NONE = 'none';

	// the floating button of the module: the size, the corner, the shade and the tint of the button
	// of the folder list, so the two screens of the messenger carry one and the same button
	const CREATE_BUTTON_SIZE = 58;
	const CREATE_BUTTON_CORNER = 18;
	const CREATE_BUTTON_OPACITY = 0.32;
	const CREATE_BUTTON_OFFSET = 24;
	const PLUS_SIZE = 18;
	const PLUS_SVG = [
		'<svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">',
		'<path d="M9 2V16M2 9H16" stroke="white" stroke-width="2" stroke-linecap="round"/>',
		'</svg>',
	].join('');

	const MUTATIONS = [
		'scheduledMessageModel/set',
		'scheduledMessageModel/setFromPagination',
		'scheduledMessageModel/add',
		'scheduledMessageModel/update',
		'scheduledMessageModel/delete',
		'scheduledMessageModel/clearByChatId',
	];

	/**
	 * The face of the section: a list of rows in the order of the contract, a loader of the next
	 * page under it and the two states that hold no list.
	 *
	 * The list is kept in step with the model row by row - rows are compared by the identifier of
	 * the record and the difference is applied by point inserts, deletions and updates. Redrawing
	 * the whole list on every mutation would throw away the rows the native list reuses.
	 *
	 * The native calls of every pass go through the queue of the list, so passes that overlap
	 * reach it in the order they were counted in.
	 *
	 * @extends {LayoutComponent<ScheduledMessageSectionViewProps, ScheduledMessageSectionViewState>}
	 */
	class ScheduledMessageSectionView extends LayoutComponent
	{
		/**
		 * @param {ScheduledMessageSectionViewProps} props
		 */
		constructor(props)
		{
			super(props);

			const { items, hasNextPage } = props.dataProvider.getPage();

			this.state = {
				items,
				hasNextPage,
				pending: items === null,
				failed: false,
			};

			this.listViewQueueWorker = new ListViewQueueWorker();
			this.paginationLoaderRef = null;

			this.onStoreMutation = this.onStoreMutation.bind(this);
		}

		componentDidMount()
		{
			super.componentDidMount();
			this.subscribeStoreEvents();
		}

		componentWillUnmount()
		{
			this.unsubscribeStoreEvents();
			super.componentWillUnmount();
		}

		/**
		 * The first page of this opening is requested by the screen and not by the caller: the
		 * failure of that request is a state of the screen and nothing else answers for it.
		 *
		 * @public
		 * @return {Promise<void>}
		 */
		async loadFirstPage()
		{
			try
			{
				await this.props.dataProvider.loadFirstPage();
				this.setState({ failed: false });
			}
			catch (error)
			{
				logger.error('loadFirstPage', error);
				this.setState({ failed: true });
			}
		}

		render()
		{
			return Box(
				{
					testId: TEST_ID,
					backgroundColor: Color.bgPrimary,
					safeArea: { bottom: true },
				},
				this.#renderContent(),
				this.#renderCreateButton(),
			);
		}

		/**
		 * The way to plan a record from the section itself: the section has no input row of its own -
		 * that one belongs to the native widget of the chat - so the floating button is its only
		 * entry point. It stands over every state of the screen, the empty one included, where it is
		 * the way to the first record.
		 */
		#renderCreateButton()
		{
			return View(
				{
					style: {
						position: 'absolute',
						right: CREATE_BUTTON_OFFSET,
						bottom: CREATE_BUTTON_OFFSET,
					},
				},
				View(
					{
						testId: CREATE_BUTTON_TEST_ID,
						onClick: () => this.props.onCreate?.(),
						style: {
							width: CREATE_BUTTON_SIZE,
							height: CREATE_BUTTON_SIZE,
							borderRadius: CREATE_BUTTON_CORNER,
							backgroundColor: Color.accentMainPrimary.toHex(),
							opacity: CREATE_BUTTON_OPACITY,
							alignItems: 'center',
							justifyContent: 'center',
							shadowColor: Color.baseBlackFixed.toHex(),
							shadowOpacity: 0.2,
							shadowRadius: 4,
							shadowOffset: { x: 0, y: 2 },
						},
					},
					Image({
						style: {
							width: PLUS_SIZE,
							height: PLUS_SIZE,
						},
						svg: {
							content: PLUS_SVG,
						},
					}),
				),
			);
		}

		#renderContent()
		{
			if (this.isPending())
			{
				return this.state.failed ? this.#renderStatusScreen('error') : this.#renderLoader();
			}

			return this.hasItems() ? this.#renderList() : this.#renderStatusScreen('empty');
		}

		#renderLoader()
		{
			return View(
				{
					testId: `${TEST_ID}-loader`,
					style: {
						flex: 1,
						alignItems: 'center',
						paddingTop: Indent.XL4.toNumber(),
					},
				},
				SpinnerLoader({
					testId: `${TEST_ID}-loader-spinner`,
					design: SpinnerDesign.BLUE,
				}),
			);
		}

		/**
		 * @param {ScheduledMessageSectionStatusMode} mode
		 */
		#renderStatusScreen(mode)
		{
			return new ScheduledMessageSectionStatusScreen({
				mode,
				onRetry: () => this.retry(),
			});
		}

		#renderList()
		{
			return View(
				{
					testId: `${TEST_ID}-list`,
					style: {
						flex: 1,
					},
				},
				ListView({
					testId: `${TEST_ID}-list-view`,
					ref: (ref) => {
						this.listViewQueueWorker.setListViewRef(ref);
					},
					style: {
						flexDirection: 'column',
						flex: 1,
					},
					data: [{ items: this.getItems().map(toListRow) }],
					renderItem: (row) => new ScheduledMessageSectionItem({
						scheduledMessage: row.data,
						onClick: this.props.onItemClick,
					}),
					onLoadMore: () => this.onLoadMore(),
					renderLoadMore: () => this.renderPaginationLoader(),
				}),
			);
		}

		/**
		 * @protected
		 */
		renderPaginationLoader()
		{
			if (this.isLastPage())
			{
				return null;
			}

			return new SpinnerLoaderItem({
				testId: `${TEST_ID}-pagination`,
				text: '',
				enable: true,
				ref: (ref) => {
					this.paginationLoaderRef = ref;
				},
			});
		}

		/**
		 * @protected
		 */
		onLoadMore()
		{
			if (this.isLastPage())
			{
				return;
			}

			this.paginationLoaderRef?.enable();

			this.props.dataProvider.loadNextPage()
				.catch((error) => {
					logger.error('onLoadMore', error);
				})
				.finally(() => {
					this.paginationLoaderRef?.disable();
				})
			;
		}

		/**
		 * @protected
		 */
		retry()
		{
			this.setState({ failed: false }, () => {
				void this.loadFirstPage();
			});
		}

		/**
		 * @protected
		 */
		subscribeStoreEvents()
		{
			MUTATIONS.forEach((mutation) => this.storeManager.on(mutation, this.onStoreMutation));
		}

		/**
		 * @protected
		 */
		unsubscribeStoreEvents()
		{
			MUTATIONS.forEach((mutation) => this.storeManager.off(mutation, this.onStoreMutation));
		}

		/**
		 * @protected
		 * @param {{payload: {data: {chatId: number}}}} mutation
		 */
		onStoreMutation(mutation)
		{
			if (mutation.payload.data.chatId !== this.props.chatId)
			{
				return;
			}

			this.onStoreItemsUpdated();
		}

		/**
		 * @protected
		 */
		onStoreItemsUpdated()
		{
			const { items, hasNextPage } = this.props.dataProvider.getPage();

			if (this.isPending())
			{
				if (items !== null)
				{
					this.setState({ items, hasNextPage, pending: false });
				}

				return;
			}

			// there is no list on the screen to keep in step with - a redraw brings it back
			if (!this.hasItems())
			{
				this.setState({ items, hasNextPage, pending: items === null });

				return;
			}

			this.state.hasNextPage = hasNextPage;
			this.syncRows(items ?? []);
		}

		/**
		 * One pass of the difference. The rows the section holds are counted over at once and the
		 * native calls are handed to the queue of the list in the very same order: a pass that starts
		 * while another one is still on the wire counts against the rows the first pass has already
		 * claimed, so no record is inserted twice and no deletion overtakes an update.
		 *
		 * @protected
		 * @param {Array<ScheduledMessageModelState>} nextItems
		 */
		syncRows(nextItems)
		{
			const currentItems = this.getItems();
			const currentById = new Map(currentItems.map((item) => [item.id, item]));
			const nextIds = new Set(nextItems.map((item) => item.id));

			const removedItems = currentItems.filter((item) => !nextIds.has(item.id));
			const changedItems = nextItems.filter((item) => {
				const currentItem = currentById.get(item.id);

				return currentItem && !isEqual(currentItem, item);
			});

			this.insertNewRows(nextItems, currentById);

			if (removedItems.length > 0)
			{
				this.removeRows(removedItems);
			}

			if (changedItems.length > 0)
			{
				this.updateRows(changedItems);
			}
		}

		/**
		 * New records are inserted at the places the order of the contract gives them. A run of
		 * neighbours - a whole next page, for one - goes in a single call; records scattered among
		 * the old ones go one by one, because each of them shifts the places of the rest.
		 *
		 * @protected
		 * @param {Array<ScheduledMessageModelState>} nextItems
		 * @param {Map<number, ScheduledMessageModelState>} currentById
		 */
		insertNewRows(nextItems, currentById)
		{
			const positions = [];
			nextItems.forEach((item, index) => {
				if (!currentById.has(item.id))
				{
					positions.push(index);
				}
			});

			if (positions.length === 0)
			{
				return;
			}

			if (last(positions) - positions[0] === positions.length - 1)
			{
				this.insertRunAt(positions.map((index) => nextItems[index]), positions[0]);

				return;
			}

			positions.forEach((index) => this.insertRunAt([nextItems[index]], index));
		}

		/**
		 * A run past the last row is appended; anywhere else the place is given to the list by its
		 * number, the head of the list included.
		 *
		 * @protected
		 * @param {Array<ScheduledMessageModelState>} items
		 * @param {number} position
		 */
		insertRunAt(items, position)
		{
			const rows = items.map(toListRow);

			if (position >= this.getItems().length)
			{
				void this.applyToList(this.listViewQueueWorker.appendRows(rows, ROWS_ANIMATION_NONE));
				this.state.items.push(...items);

				return;
			}

			void this.applyToList(
				this.listViewQueueWorker.insertRows(rows, 0, position, ROWS_ANIMATION_NONE),
			);
			this.state.items.splice(position, 0, ...items);
		}

		/**
		 * The last row leaving turns the screen into the empty state, and that needs a redraw - the
		 * rest of the deletions the native list applies to itself. Whether the section is left with
		 * nothing is weighed once the list has answered: another pass may have brought rows in by then.
		 *
		 * @protected
		 * @param {Array<ScheduledMessageModelState>} removedItems
		 */
		removeRows(removedItems)
		{
			const removedIds = new Set(removedItems.map((item) => item.id));
			const rowKeys = removedItems.map((item) => toRowKey(item.id));

			this.state.items = this.getItems().filter((item) => !removedIds.has(item.id));

			const deletion = this.listViewQueueWorker.deleteRowsByKeys(rowKeys, ROWS_ANIMATION_NONE);
			void this.applyToList(deletion).then(() => {
				if (!this.hasItems())
				{
					this.setState({ items: [] });
				}
			});
		}

		/**
		 * @protected
		 * @param {Array<ScheduledMessageModelState>} changedItems
		 */
		updateRows(changedItems)
		{
			const rows = changedItems.map(toListRow);
			void this.applyToList(this.listViewQueueWorker.updateRows(rows, ROWS_ANIMATION_NONE));

			const changedById = new Map(changedItems.map((item) => [item.id, item]));
			this.state.items = this.getItems().map((item) => changedById.get(item.id) ?? item);
		}

		/**
		 * A native call the list could not take is left to the log: the rows of the screen are built
		 * from the state anew at the next redraw of the section.
		 *
		 * @protected
		 * @param {Promise} mutation
		 * @return {Promise<void>}
		 */
		applyToList(mutation)
		{
			return mutation.catch((error) => {
				logger.error('applyToList', error);
			});
		}

		/**
		 * @protected
		 * @return {Array<ScheduledMessageModelState>}
		 */
		getItems()
		{
			return Type.isArray(this.state.items) ? this.state.items : [];
		}

		/**
		 * @protected
		 * @return {boolean}
		 */
		hasItems()
		{
			return this.getItems().length > 0;
		}

		/**
		 * @protected
		 * @return {boolean}
		 */
		isPending()
		{
			return this.state.pending === true;
		}

		/**
		 * @protected
		 * @return {boolean}
		 */
		isLastPage()
		{
			return !this.state.hasNextPage;
		}

		/**
		 * @return {MessengerCoreStoreManager}
		 */
		get storeManager()
		{
			return serviceLocator.get('core').getStoreManager();
		}
	}

	/**
	 * @param {ScheduledMessageModelState} scheduledMessage
	 * @return {{key: string, type: string, data: ScheduledMessageModelState}}
	 */
	function toListRow(scheduledMessage)
	{
		return {
			key: toRowKey(scheduledMessage.id),
			type: ROW_TYPE,
			data: scheduledMessage,
		};
	}

	/**
	 * @param {number} id
	 * @return {string}
	 */
	function toRowKey(id)
	{
		return `scheduled-message-${id}`;
	}

	module.exports = { ScheduledMessageSectionView };
});

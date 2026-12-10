/**
 * @module im/messenger/controller/dialog/lib/pin/list
 */
jn.define('im/messenger/controller/dialog/lib/pin/list', (require, exports, module) => {
	const { Loc } = require('im/messenger/loc');
	const { Color } = require('tokens');
	const { Type } = require('type');
	const { unique } = require('utils/array');
	const { debounce } = require('utils/function');
	const { createTestIdGenerator } = require('utils/test');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Analytics, EventType, PinListFilter } = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { Notification, ToastType } = require('im/messenger/lib/ui/notification');
	const { getLogger } = require('im/messenger/lib/logger');
	const { PinListSource, PinListItemAction } = require('im/messenger/controller/dialog/lib/pin/list-source');
	const { PinListView } = require('im/messenger/controller/dialog/lib/pin/list-view');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');

	const logger = getLogger('dialog--pin-list');

	// the search of this list is local, so the delay only coalesces a burst of keystrokes into one
	// snapshot; a server search of the module waits five times longer
	const SEARCH_INPUT_DELAY = 200;

	/**
	 * @class PinList
	 */
	class PinList
	{
		/**
		 * @type {object | null}
		 */
		widget = null;

		/**
		 * @type {PinListView | null}
		 */
		#view = null;

		/**
		 * @type {boolean}
		 */
		#isWidgetOpened = false;

		/**
		 * @type {PinListFilterId}
		 */
		#filter = PinListFilter.all;

		/**
		 * @type {string}
		 */
		#query = '';

		/**
		 * @type {boolean}
		 */
		#searchOffered = false;

		/**
		 * @type {boolean}
		 */
		#searchBound = false;

		/**
		 * The bar is on the screen. While it is, the row of filters is not, so the choice inside it
		 * narrows nothing (AC-012a).
		 *
		 * @type {boolean}
		 */
		#searchVisible = false;

		/**
		 * The text the field holds right now. The debounced apply reads it instead of closing over
		 * the keystroke, so a hide or a cancel that arrives first is not undone by a late fire.
		 *
		 * @type {string}
		 */
		#pendingQuery = '';

		/**
		 * @param {PinListOptions} options
		 */
		constructor({ dialogId, chatId, locator, onSelectListItem })
		{
			/**
			 * @type {DialogId}
			 */
			this.dialogId = dialogId;

			/**
			 * @type {number}
			 */
			this.chatId = chatId;

			/**
			 * @type {DialogLocator}
			 */
			this.locator = locator;

			/**
			 * @protected
			 * @type {MessengerCoreStore}
			 */
			this.store = serviceLocator.get('core').getStore();

			/**
			 * @type {function(PinListSelectPayload): void}
			 */
			this.onSelectListItem = onSelectListItem;
		}

		/**
		 * Empty filter output is a row inside the list. An empty chronology closes the screen
		 * instead: there is no empty row for the all filter. An open search covers the whole
		 * chronology and, when nothing matches, draws the search empty state rather than a filter
		 * one; a filter empty row cannot appear while the row of filters is off the screen.
		 *
		 * @param {Array<PinOrderEntry>} entries
		 * @param {PinListFilterId} filter
		 * @param {string} [query]
		 * @param {PinListCellContext} [context]
		 * @param {boolean} [searchOpened=false]
		 * @return {PinListEmptyKind | null}
		 */
		static emptyRowKind(entries, filter, query = '', context = {}, searchOpened = false)
		{
			if (!Type.isArrayFilled(entries))
			{
				return null;
			}

			if (PinList.searchApplied(query, searchOpened))
			{
				return PinListSource.filterBySearch(entries, query, context).length === 0
					? 'search'
					: null
				;
			}

			if (PinListSource.visible(entries, filter).length > 0)
			{
				return null;
			}

			if (filter === PinListFilter.personal || filter === PinListFilter.common)
			{
				return filter;
			}

			return null;
		}

		/**
		 * @param {PinListEmptyKind} kind
		 * @return {PinListEmptyItem}
		 */
		static createEmptyItem(kind)
		{
			const getTestId = createTestIdGenerator({
				prefix: 'pin-list',
			});
			const testIdSuffix = kind === 'search' ? 'search-empty' : `empty-${kind}`;

			return {
				key: `empty-${kind}`,
				type: 'empty',
				kind,
				testId: getTestId(testIdSuffix),
			};
		}

		/**
		 * Snapshot the view renders: the controller reads the store, this helper only shapes it.
		 * Title count is the length of the chronology, not of the filtered slice.
		 * Chip counts are taken from that same chronology, not from the filtered items.
		 * An open search covers every entry, not the slice of the selected filter (AC-012a).
		 *
		 * @param {Array<PinOrderEntry>} entries
		 * @param {PinListFilterId} filter
		 * @param {PinListCellContext} [context]
		 * @param {PinListViewModelOptions} [options]
		 * @return {PinListViewModel}
		 */
		static createViewModel(entries, filter, context = {}, options = {})
		{
			const query = Type.isString(options.query) ? options.query : '';
			const searchOpened = options.searchOpened === true;
			const listed = PinList.searchApplied(query, searchOpened)
				? PinListSource.filterBySearch(entries, query, context)
				: PinListSource.visible(entries, filter)
			;
			const emptyKind = PinList.emptyRowKind(entries, filter, query, context, searchOpened);
			const canUnpinCommon = Type.isBoolean(options.canUnpinCommon) ? options.canUnpinCommon : true;
			const items = emptyKind === null
				? listed.map((entry) => {
					return {
						type: 'pin',
						...PinListSource.createCellProps(entry, context, query, canUnpinCommon),
					};
				})
				: [PinList.createEmptyItem(emptyKind)]
			;

			return {
				items,
				emptyKind,
				filter,
				listCount: PinListSource.listCount(entries),
				query,
				filterBarVisible: PinList.filterBarVisible(options.source, query, searchOpened, filter),
				searchOffered: PinList.searchOffered(options.source),
				chips: PinList.createFilterChips(entries, filter),
			};
		}

		/**
		 * @param {PinListSourceParams} [source]
		 * @return {boolean}
		 */
		static searchOffered(source = {})
		{
			return PinListSource.searchable(source);
		}

		/**
		 * @param {function(): void} [callback]
		 * @return {PageManagerButton}
		 */
		static createSearchButton(callback)
		{
			return {
				type: 'search',
				id: 'search',
				testId: 'pin-list-search-button',
				callback,
			};
		}

		/**
		 * The search covers the whole chronology from the moment its bar opens, not from the first
		 * typed character (AC-012a). A filled query counts as an open bar too: the query is dropped
		 * together with the bar, so text without a bar can only mean a shell that hid it silently.
		 *
		 * @param {string} [query]
		 * @param {boolean} [searchOpened=false]
		 * @return {boolean}
		 */
		static searchApplied(query = '', searchOpened = false)
		{
			return searchOpened === true || PinListSource.foldForSearch(query) !== '';
		}

		/**
		 * @param {PinListSourceParams} [source]
		 * @param {string} [query]
		 * @param {boolean} [searchOpened=false]
		 * @param {PinListFilterId} [filter=PinListFilter.all]
		 * @return {boolean}
		 */
		static filterBarVisible(source = {}, query = '', searchOpened = false, filter = PinListFilter.all)
		{
			return PinListSource.filterable(source, filter) && !PinList.searchApplied(query, searchOpened);
		}

		/**
		 * @param {Array<PinOrderEntry>} entries
		 * @param {PinListFilterId} filter
		 * @return {Array<PinListFilterChip>}
		 */
		static createFilterChips(entries, filter)
		{
			const getTestId = createTestIdGenerator({
				prefix: 'pin-list-filter',
			});

			return [
				PinListFilter.all,
				PinListFilter.personal,
				PinListFilter.common,
			].map((id) => {
				const selected = id === filter;

				return {
					id,
					count: PinListSource.count(entries, id),
					selected,
					testId: getTestId(`${id}-${selected ? 'selected' : 'unselected'}`),
				};
			});
		}

		/**
		 * Keeps `id` as messageId so today's header callback still reads the record.
		 *
		 * @param {PinListCellProps | PinListSelectPayload} item
		 * @return {PinListSelectPayload}
		 */
		static createSelectPayload(item)
		{
			const messageId = Number(item.messageId ?? item.id);

			return {
				id: messageId,
				messageId,
				isPersonal: Boolean(item.isPersonal),
			};
		}

		async openWidget()
		{
			const viewModel = this.#createViewModel();

			try
			{
				this.widget = await PageManager.openWidget(
					'layout',
					{
						titleParams: this.#getTitleParams({ detailText: String(viewModel.listCount) }),
						backgroundColor: Color.bgPrimary.toHex(),
					},
				);
				this.#onWidgetReady(viewModel);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.PageManager.openWidget.catch:`, error);
			}
		}

		tryToUpdateState()
		{
			if (!this.#isWidgetOpened)
			{
				return;
			}

			const viewModel = this.#createViewModel();
			this.#setTitle(viewModel.listCount);
			this.#offerSearch(viewModel.searchOffered);

			if (viewModel.listCount === 0)
			{
				this.widget.back();

				return;
			}

			this.#view?.update(viewModel);
		}

		/**
		 * @param {PinListFilterId} filter
		 */
		setFilter(filter)
		{
			this.#filter = filter;
			this.tryToUpdateState();
		}

		/**
		 * @return {PinListFilterId}
		 */
		getFilter()
		{
			return this.#filter;
		}

		/**
		 * The query lives on the screen and narrows the whole chronology (AC-012a). An empty text
		 * gives the full list back.
		 *
		 * @param {string} text
		 */
		setQuery(text)
		{
			const query = Type.isString(text) ? text : '';
			this.#pendingQuery = query;
			if (query === this.#query)
			{
				return;
			}

			this.#query = query;
			this.tryToUpdateState();
		}

		/**
		 * @return {string}
		 */
		getQuery()
		{
			return this.#query;
		}

		/**
		 * @return {boolean}
		 */
		isSearchOpened()
		{
			return this.#searchVisible;
		}

		/**
		 * @return {Array<PinOrderEntry>}
		 */
		getEntries()
		{
			return PinListSource.entries(this.#getBlocks());
		}

		/**
		 * The two kinds of mark are taken off by different operations. The kind comes from the
		 * record itself: a message carrying both marks stands twice, and only the kind tells the
		 * two rows apart.
		 *
		 * @param {number} messageId
		 * @param {boolean} [isPersonal=false]
		 */
		deletePin(messageId, isPersonal = false)
		{
			const messageService = this.locator.get('message-service');
			const unpinRequest = isPersonal
				? messageService.unpinMessagePersonally(Number(messageId))
				: messageService.unpinMessage(Number(messageId))
			;

			// The record returns to the list on a refusal: the service restores the pin in the model,
			// and the list is rebuilt from it by the store subscription.
			unpinRequest
				.then((isUnpinned) => {
					// the removal is what the event counts: a set without the mark asks nothing of the
					// server, and a refusal comes to the catch below
					if (!isUnpinned)
					{
						return;
					}

					AnalyticsService.getInstance().sendMessageUnpin({
						dialogId: this.dialogId,
						chatId: this.chatId,
						pinType: isPersonal ? Analytics.MessagePinType.personal : Analytics.MessagePinType.common,
					});

					// only the personal kind confirms itself, and only once the removal is done
					if (isPersonal)
					{
						Notification.showToast(ToastType.personalPinRemoved, this.widget);
					}
				})
				.catch((errors) => {
					logger.error(`${this.constructor.name}.deletePin unpin error:`, errors);

					Notification.showErrorToast();
				})
			;
		}

		/**
		 * The action id of the row names the kind. A caption or a section code would not.
		 *
		 * @param {PinListItemActionId} actionId
		 * @param {PinListCellProps} item
		 */
		onItemAction(actionId, item)
		{
			if (actionId === PinListItemAction.goToMessage)
			{
				void this.#onItemSelected(item);

				return;
			}

			if (
				actionId !== PinListItemAction.deletePin
				&& actionId !== PinListItemAction.deletePersonalPin
			)
			{
				return;
			}

			// the kind of the operation is a property of the record, so an operation that does not
			// belong to the record it came with is refused: a shared pin comes off for every
			// participant of the chat (security-check-F01)
			if (item?.unpinActionId !== actionId)
			{
				logger.warn(`${this.constructor.name}.onItemAction: ${actionId} does not belong to the record`);

				return;
			}

			this.deletePin(Number(item.messageId), PinListSource.unpinIsPersonal(actionId));
		}

		/**
		 * @param {PinListViewModel} viewModel
		 */
		#onWidgetReady = (viewModel) => {
			this.#isWidgetOpened = true;
			this.#subscribeWidgetEvents();
			this.#subscribeStoreEvents();

			AnalyticsService.getInstance().sendPinListOpened({ dialogId: this.dialogId });

			if (viewModel.listCount === 0)
			{
				this.widget.back();

				return;
			}

			this.#view = new PinListView(this.#createViewProps(viewModel));
			// the list is shown before the search bar is touched: `widget.search` is not part of the
			// declared widget interface, and a shell without it used to leave an empty open screen
			this.widget.showComponent(this.#view);
			this.#bindSearch();
			this.#offerSearch(viewModel.searchOffered);
		};

		#onAddPin = () => {
			this.tryToUpdateState();
		};

		#onDeletePin = () => {
			this.tryToUpdateState();
		};

		#onUpdateMessages = () => {
			this.tryToUpdateState();
		};

		#onDeleteMessagesByIdList = () => {
			this.tryToUpdateState();
		};

		#onUpdateDialog = () => {
			this.tryToUpdateState();
		};

		#onSetHasNextPage = () => {
			this.tryToUpdateState();
		};

		/**
		 * @param {PinListCellProps} item
		 */
		#onItemSelected = async (item) => {
			const payload = PinList.createSelectPayload(item);

			this.widget.back();
			this.onSelectListItem?.(payload);

			await this.locator.get('context-manager').goToMessageContext({
				dialogId: this.dialogId,
				messageId: payload.messageId,
			});
		};

		#closeWidgetHandler = () => {
			this.#isWidgetOpened = false;
			this.#unbindSearch();
			this.#filter = PinListFilter.all;
			this.#query = '';
			this.#pendingQuery = '';
			this.#searchVisible = false;
			this.#searchOffered = false;
			this.#view = null;
			this.#unsubscribeStoreEvents();
		};

		#subscribeWidgetEvents()
		{
			this.widget.on(EventType.view.close, this.#closeWidgetHandler);
		}

		#bindSearch()
		{
			if (this.#searchBound)
			{
				return;
			}

			const search = this.widget.search;
			if (!search)
			{
				return;
			}

			search.mode = 'bar';
			search.placeholder = Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_PIN_LIST_SEARCH_PLACEHOLDER');
			search.on('textChanged', this.onSearchTextChanged);
			search.on('cancel', this.onSearchCancel);
			search.on('hide', this.onSearchHide);
			search.on('show', this.onSearchShow);
			search.on('clickEnter', this.onSearchClickEnter);
			this.#searchBound = true;
		}

		#unbindSearch()
		{
			if (!this.#searchBound)
			{
				return;
			}

			this.#searchBound = false;
			const search = this.widget.search;
			if (!search)
			{
				return;
			}

			search.off('textChanged', this.onSearchTextChanged);
			search.off('cancel', this.onSearchCancel);
			search.off('hide', this.onSearchHide);
			search.off('show', this.onSearchShow);
			search.off('clickEnter', this.onSearchClickEnter);
		}

		/**
		 * @param {boolean} offered
		 */
		#offerSearch(offered)
		{
			// the button does nothing but open the bar, so a shell without the bar gets no button:
			// the screen stays a list without search instead of a button that throws on tap
			const offerable = offered && this.#searchBound;
			if (offerable === this.#searchOffered)
			{
				return;
			}

			this.#searchOffered = offerable;
			this.widget.setRightButtons(
				offerable ? [PinList.createSearchButton(this.#showSearch)] : [],
			);
		}

		#showSearch = () => {
			this.widget.search.show();
			// the bar is asked to open here, and not every shell reports the show it was asked for
			this.#setSearchVisible(true);
		};

		/**
		 * @param {boolean} visible
		 */
		#setSearchVisible(visible)
		{
			if (this.#searchVisible === visible)
			{
				return;
			}

			this.#searchVisible = visible;
			this.tryToUpdateState();
		}

		/**
		 * The bar, its query and the narrowing by it leave together, in one snapshot.
		 */
		#closeSearch()
		{
			const changed = this.#searchVisible || this.#query !== '' || this.#pendingQuery !== '';
			this.#searchVisible = false;
			this.#query = '';
			this.#pendingQuery = '';

			if (changed)
			{
				this.tryToUpdateState();
			}
		}

		onSearchTextChanged = (params = {}) => {
			this.#pendingQuery = Type.isString(params.text) ? params.text : '';
			this.#applyPendingQuery();
		};

		#applyPendingQuery = debounce(() => {
			this.setQuery(this.#pendingQuery);
		}, SEARCH_INPUT_DELAY, this);

		onSearchCancel = () => {
			this.#closeSearch();
		};

		/**
		 * The bar goes away together with its query: a hidden query would narrow the list with no
		 * row of filters and no text on the screen to undo it, and not every way of closing the bar
		 * gives a cancel event.
		 */
		onSearchHide = () => {
			this.#closeSearch();
		};

		/**
		 * A query outlives the bar only where the shell hid it without saying so; showing the bar
		 * again puts that text back on the screen instead of leaving it invisible.
		 */
		onSearchShow = () => {
			this.#setSearchVisible(true);

			if (this.#query !== '')
			{
				this.widget.search.text = this.#query;
			}
		};

		onSearchClickEnter = () => {
			this.tryToUpdateState();
		};

		#subscribeStoreEvents()
		{
			serviceLocator.get('core').getStoreManager()
				.on('messagesModel/pinModel/add', this.#onAddPin)
				.on('messagesModel/pinModel/addInOrder', this.#onAddPin)
				.on('messagesModel/pinModel/delete', this.#onDeletePin)
				.on('messagesModel/pinModel/deleteByIdList', this.#onDeletePin)
				.on('messagesModel/pinModel/updateMessages', this.#onUpdateMessages)
				.on('messagesModel/pinModel/deleteMessagesByIdList', this.#onDeleteMessagesByIdList)
				.on('messagesModel/pinModel/setHasNextPage', this.#onSetHasNextPage)
				.on('messagesModel/personalPinModel/add', this.#onAddPin)
				.on('messagesModel/personalPinModel/addInOrder', this.#onAddPin)
				.on('messagesModel/personalPinModel/delete', this.#onDeletePin)
				.on('messagesModel/personalPinModel/deleteByIdList', this.#onDeletePin)
				.on('messagesModel/personalPinModel/updateMessages', this.#onUpdateMessages)
				.on('messagesModel/personalPinModel/deleteMessagesByIdList', this.#onDeleteMessagesByIdList)
				.on('messagesModel/personalPinModel/setHasNextPage', this.#onSetHasNextPage)
				.on('dialoguesModel/update', this.#onUpdateDialog);
		}

		#unsubscribeStoreEvents()
		{
			serviceLocator.get('core').getStoreManager()
				.off('messagesModel/pinModel/add', this.#onAddPin)
				.off('messagesModel/pinModel/addInOrder', this.#onAddPin)
				.off('messagesModel/pinModel/delete', this.#onDeletePin)
				.off('messagesModel/pinModel/deleteByIdList', this.#onDeletePin)
				.off('messagesModel/pinModel/updateMessages', this.#onUpdateMessages)
				.off('messagesModel/pinModel/deleteMessagesByIdList', this.#onDeleteMessagesByIdList)
				.off('messagesModel/pinModel/setHasNextPage', this.#onSetHasNextPage)
				.off('messagesModel/personalPinModel/add', this.#onAddPin)
				.off('messagesModel/personalPinModel/addInOrder', this.#onAddPin)
				.off('messagesModel/personalPinModel/delete', this.#onDeletePin)
				.off('messagesModel/personalPinModel/deleteByIdList', this.#onDeletePin)
				.off('messagesModel/personalPinModel/updateMessages', this.#onUpdateMessages)
				.off('messagesModel/personalPinModel/deleteMessagesByIdList', this.#onDeleteMessagesByIdList)
				.off('messagesModel/personalPinModel/setHasNextPage', this.#onSetHasNextPage)
				.off('dialoguesModel/update', this.#onUpdateDialog);
		}

		/**
		 * @param {number} listCount
		 */
		#setTitle(listCount)
		{
			this.widget.setTitle(this.#getTitleParams({ detailText: String(listCount) }));
		}

		/**
		 * @return {PinListViewModel}
		 */
		#createViewModel()
		{
			const source = this.#getSourceParams();
			const entries = PinListSource.entries(source);

			return PinList.createViewModel(entries, this.#filter, this.#getCellContext(entries), {
				query: this.#query,
				searchOpened: this.#searchVisible,
				source,
				canUnpinCommon: ChatPermission.canPost(this.dialogId),
			});
		}

		/**
		 * The view is given what it draws. The count in the widget title and the offer of the search
		 * button stay with the controller, so they do not travel into the props.
		 *
		 * @param {PinListViewModel} viewModel
		 * @return {PinListViewProps}
		 */
		#createViewProps(viewModel)
		{
			return {
				items: viewModel.items,
				emptyKind: viewModel.emptyKind,
				filter: viewModel.filter,
				query: viewModel.query,
				filterBarVisible: viewModel.filterBarVisible,
				chips: viewModel.chips,
				onItemSelected: this.#onItemSelected,
				onFilterSelected: this.setFilter.bind(this),
				onItemAction: this.onItemAction.bind(this),
			};
		}

		/**
		 * With CONTRACT-FEAT-01 down the personal set is omitted here exactly as the header omits it
		 * (`PinManager.getPinBlocks`): the chronology the list draws and the sequence the header
		 * counts the position over have to stay the same one (CONTRACT-ALG-01, rule 5).
		 *
		 * @return {PinListSourceParams}
		 */
		#getSourceParams()
		{
			return {
				commonPins: this.store.getters['messagesModel/pinModel/getListByChatId'](this.chatId),
				personalPins: Feature.isPersonalPinAvailable
					? this.store.getters['messagesModel/personalPinModel/getListByChatId'](this.chatId)
					: [],
				commonHasNextPage: this.store.getters['messagesModel/pinModel/hasNextPage'](this.chatId),
				personalHasNextPage: this.store.getters['messagesModel/personalPinModel/hasNextPage'](this.chatId),
			};
		}

		/**
		 * @return {PinOrderBlocks}
		 */
		#getBlocks()
		{
			const { commonPins, personalPins } = this.#getSourceParams();

			return { commonPins, personalPins };
		}

		/**
		 * @param {Array<PinOrderEntry>} entries
		 * @return {PinListCellContext}
		 */
		#getCellContext(entries)
		{
			const authorIds = [];
			const fileIds = [];

			entries.forEach((entry) => {
				const message = entry.message ?? {};
				if (Type.isNumber(message.authorId))
				{
					authorIds.push(message.authorId);
				}

				if (Type.isArrayFilled(message.files))
				{
					fileIds.push(...message.files);
				}
			});

			const users = {};
			this.store.getters['usersModel/getByIdList'](unique(authorIds)).forEach((user) => {
				users[user.id] = user;
			});

			return {
				users,
				files: this.store.getters['filesModel/getByIdList'](unique(fileIds)),
			};
		}

		/**
		 * @param {object} customParams
		 * @returns {object}
		 */
		#getTitleParams(customParams = {})
		{
			return {
				text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_PIN_LIST_TITLE'),
				type: 'section',
				...customParams,
			};
		}
	}

	module.exports = { PinList };
});

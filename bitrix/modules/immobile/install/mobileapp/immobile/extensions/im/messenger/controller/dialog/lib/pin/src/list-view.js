/**
 * @module im/messenger/controller/dialog/lib/pin/list-view
 */
jn.define('im/messenger/controller/dialog/lib/pin/list-view', (require, exports, module) => {
	const { Loc } = require('im/messenger/loc');
	const { Type } = require('type');
	const { Color, Component, Indent } = require('tokens');
	const { Icon } = require('assets/icons');
	const { PureComponent } = require('layout/pure-component');
	const { ChipButton, ChipButtonDesign, ChipButtonMode, ChipButtonSize } = require('ui-system/blocks/chips/chip-button');
	const { StatusBlock, VerticalAlign } = require('ui-system/blocks/status-block');
	const { Box } = require('ui-system/layout/box');
	const { PopupMenu } = require('ui-system/popups/popup-menu');
	const { Text4 } = require('ui-system/typography/text');
	const { PinListFilter } = require('im/messenger/const');
	const { PinListCell } = require('im/messenger/controller/dialog/lib/pin/list-cell');
	const { PinListItemAction } = require('im/messenger/controller/dialog/lib/pin/list-source');
	const { makeLibraryImagePath } = require('im/messenger/assets');

	// the count sits inside the phrase: the word order and the agreement with the number differ
	// from language to language, so each filter carries its own phrase instead of one template
	const FILTER_PHRASE_CODE = Object.freeze({
		[PinListFilter.all]: 'IMMOBILE_MESSENGER_DIALOG_PIN_LIST_FILTER_ALL_WITH_COUNT',
		[PinListFilter.personal]: 'IMMOBILE_MESSENGER_DIALOG_PIN_LIST_FILTER_PERSONAL_WITH_COUNT',
		[PinListFilter.common]: 'IMMOBILE_MESSENGER_DIALOG_PIN_LIST_FILTER_COMMON_WITH_COUNT',
	});

	// the id of a swipe carries both the kind of the operation and the record it was offered for: the
	// snapshot of the list is replaced whole on every mutation of the set, so an index that came with
	// the event of the native list can already stand over another record (security-check-F01)
	const SWIPE_ID_SEPARATOR = ':';

	const FILTER_CHIP_SIZE = ChipButtonSize.M;
	const FILTER_BAR_HEIGHT = FILTER_CHIP_SIZE.getHeight()
		+ Indent.XL.toNumber()
		+ Indent.M.toNumber();
	const SEARCH_EMPTY_IMAGE_SIZE = 160;

	/**
	 * @class PinListView
	 * @extends {LayoutComponent<PinListViewProps, PinListViewState>}
	 */
	class PinListView extends PureComponent
	{
		/**
		 * @param {PinListViewProps} props
		 */
		constructor(props)
		{
			super(props);

			this.state = {
				items: props.items ?? [],
				emptyKind: props.emptyKind ?? null,
				filter: props.filter ?? PinListFilter.all,
				query: props.query ?? '',
				filterBarVisible: Boolean(props.filterBarVisible),
				chips: props.chips ?? [],
			};
		}

		/**
		 * @param {PinListViewModel} viewModel
		 */
		update(viewModel)
		{
			this.setState({
				items: viewModel.items,
				emptyKind: viewModel.emptyKind,
				filter: viewModel.filter,
				query: viewModel.query,
				filterBarVisible: viewModel.filterBarVisible,
				chips: viewModel.chips,
			});
		}

		render()
		{
			return Box(
				{
					testId: 'pin-list',
					backgroundColor: Color.bgPrimary,
					style: {
						flex: 1,
					},
				},
				...(this.state.filterBarVisible ? [this.renderFilterBar()] : []),
				this.state.emptyKind === 'search'
					? this.renderSearchEmpty()
					: ListView({
						testId: 'pin-list-items',
						style: {
							flex: 1,
							flexDirection: 'column',
						},
						data: [{ items: this.state.items }],
						renderItem: (item) => this.renderItem(item),
						actionsForItem: this.#actionsForItem,
						onActionClick: this.#onActionClick,
					}),
			);
		}

		renderFilterBar()
		{
			if (!this.state.filterBarVisible)
			{
				return null;
			}

			// a horizontal ScrollView without an explicit height collapses to zero; the search-bar
			// presets row uses the same pattern (height: 54)
			return View(
				{
					testId: 'pin-list-filter-bar',
					style: {
						height: FILTER_BAR_HEIGHT,
						width: '100%',
						flexGrow: 0,
						flexShrink: 0,
					},
				},
				ScrollView(
					{
						horizontal: true,
						showsHorizontalScrollIndicator: false,
						style: {
							height: FILTER_BAR_HEIGHT,
							width: '100%',
						},
					},
					View(
						{
							style: {
								flexDirection: 'row',
								alignItems: 'center',
								height: FILTER_BAR_HEIGHT,
								paddingLeft: Component.paddingLr.toNumber(),
								paddingRight: Component.paddingLr.toNumber(),
								paddingTop: Indent.XL.toNumber(),
								paddingBottom: Indent.M.toNumber(),
							},
						},
						...this.state.chips.map((chip, index) => this.renderFilterChip(chip, index)),
					),
				),
			);
		}

		/**
		 * @param {PinListFilterChip} chip
		 * @param {number} index
		 */
		renderFilterChip(chip, index)
		{
			const isLast = index === this.state.chips.length - 1;

			return ChipButton({
				testId: chip.testId,
				text: Loc.getMessage(FILTER_PHRASE_CODE[chip.id], { '#COUNT#': chip.count }),
				rounded: false,
				mode: chip.selected ? ChipButtonMode.SOLID : ChipButtonMode.OUTLINE,
				design: chip.selected ? ChipButtonDesign.PRIMARY : ChipButtonDesign.BLACK,
				size: FILTER_CHIP_SIZE,
				style: {
					flexShrink: 0,
					marginRight: isLast ? 0 : Indent.M.toNumber(),
				},
				onClick: () => this.props.onFilterSelected?.(chip.id),
			});
		}

		/**
		 * @param {PinListRowItem} item
		 */
		renderItem(item)
		{
			if (item.type === 'empty')
			{
				return this.renderEmptyRow(item);
			}

			return new PinListCell({
				...item,
				onClick: () => this.props.onItemSelected?.(item),
				onLongClick: (target) => this.#showItemMenu(item, target),
			});
		}

		renderSearchEmpty()
		{
			return StatusBlock({
				testId: 'pin-list-search-empty',
				verticalAlign: VerticalAlign.TOP,
				style: {
					paddingTop: Indent.XL2.toNumber(),
				},
				image: Image({
					style: {
						width: SEARCH_EMPTY_IMAGE_SIZE,
						height: SEARCH_EMPTY_IMAGE_SIZE,
						marginBottom: Indent.M.toNumber() - Indent.XL3.toNumber(),
					},
					resizeMode: 'contain',
					// the picture the mock names (graphic library `empty-search`), served from the
					// asset library of this module: the mobile graphic library has no such
					// illustration yet, and reaching into the layout of another module by a hand-built
					// path has no precedent in mobile code. Both themes share one neutral file until
					// the designer gives a themed pair; then it is a file swap, not a code change
					uri: makeLibraryImagePath('empty-search.webp', 'pin'),
				}),
				title: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_PIN_LIST_SEARCH_EMPTY'),
				description: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_PIN_LIST_SEARCH_EMPTY_DESC'),
				titleColor: Color.base3,
				descriptionColor: Color.base4,
			});
		}

		/**
		 * @param {PinListEmptyItem} item
		 */
		renderEmptyRow(item)
		{
			// a bare text element sizes itself by its content and does not fill the row of the list,
			// so its own paddings have nothing to push away from; the row is laid out by a wrapper
			// with an explicit width, the same way the filter bar is
			return View(
				{
					testId: item.testId,
					style: {
						width: '100%',
						paddingLeft: Component.paddingLr.toNumber(),
						paddingRight: Component.paddingLr.toNumber(),
						paddingTop: Indent.XL.toNumber(),
						paddingBottom: Indent.XL.toNumber(),
					},
				},
				Text4({
					text: this.#emptyPhrase(item.kind),
					color: Color.base3,
				}),
			);
		}

		/**
		 * @param {PinListEmptyKind} kind
		 * @return {string}
		 */
		#emptyPhrase(kind)
		{
			if (kind === PinListFilter.personal)
			{
				return Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_PIN_LIST_EMPTY_PERSONAL');
			}

			return Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_PIN_LIST_EMPTY_COMMON');
		}

		/**
		 * @param {PinListRowItem|number} sectionOrItem
		 * @param {number} [index]
		 * @return {{left: Array, right: Array}}
		 */
		#actionsForItem = (sectionOrItem, index) => {
			const item = Type.isNumber(index) ? this.state.items[index] : sectionOrItem;

			return this.#swipeActions(item);
		};

		/**
		 * Native ListView and StatefulList disagree on the click payload. The id of the swipe names
		 * both the kind of the operation and the record, so it is read from whichever slot the event
		 * actually has.
		 *
		 * @param {object|number} sectionOrEvent
		 * @param {number} [index]
		 * @param {string|object} [key]
		 */
		#onActionClick = (sectionOrEvent, index, key) => {
			if (sectionOrEvent?.action || sectionOrEvent?.item)
			{
				this.#emitSwipeAction(
					sectionOrEvent.action?.identifier ?? sectionOrEvent.action?.key ?? sectionOrEvent.action?.id,
					sectionOrEvent.item,
				);

				return;
			}

			this.#emitSwipeAction(key);
		};

		/**
		 * The record is taken by the pair the id of the swipe carries and never by an index of the
		 * snapshot: a stale index would pick both another message and another set of offered swipes,
		 * the permission to take a shared pin off included. A pair that stands over nothing is
		 * refused (security-check-F01).
		 *
		 * @param {string|object} swipeId
		 * @param {PinListRowItem} [eventItem]
		 */
		#emitSwipeAction(swipeId, eventItem)
		{
			const { actionId, messageId } = PinListView.parseSwipeId(swipeId);

			if (!actionId)
			{
				return;
			}

			// a bare id names no record, so only the item that came with the event can answer for it
			if (messageId === null)
			{
				this.#emitItemAction(actionId, eventItem);

				return;
			}

			this.#emitItemAction(actionId, PinListView.recordOfSwipe(swipeId, this.state.items));
		}

		/**
		 * @param {PinListCellProps} item
		 * @return {string}
		 */
		static swipeId(item)
		{
			return `${item.unpinActionId}${SWIPE_ID_SEPARATOR}${item.messageId}`;
		}

		/**
		 * @param {string|object} swipeId
		 * @return {{ actionId: string|null, messageId: string|null }}
		 */
		static parseSwipeId(swipeId)
		{
			if (!Type.isStringFilled(swipeId))
			{
				return { actionId: null, messageId: null };
			}

			const [actionId, messageId = null] = swipeId.split(SWIPE_ID_SEPARATOR);

			return { actionId, messageId };
		}

		/**
		 * The record of the snapshot the pair stands over, and null when it stands over nothing: a
		 * set replaced under the finger leaves the swipe without its record instead of handing it
		 * another one.
		 *
		 * @param {string|object} swipeId
		 * @param {Array<PinListRowItem>} items
		 * @return {PinListRowItem|null}
		 */
		static recordOfSwipe(swipeId, items = [])
		{
			const { actionId, messageId } = PinListView.parseSwipeId(swipeId);

			if (!actionId || messageId === null)
			{
				return null;
			}

			const found = items.find(
				(row) => row.unpinActionId === actionId && String(row.messageId) === messageId,
			);

			return found ?? null;
		}

		/**
		 * @param {PinListCellProps} item
		 * @param {TargetRef} [target]
		 */
		#showItemMenu(item, target)
		{
			if (!Type.isArrayFilled(item?.menuActionIds))
			{
				return;
			}

			const menu = new PopupMenu(this.#menuItems(item));
			menu.show({ target });
		}

		/**
		 * Native iOS menu items do not carry testId (immobile/.ai/testing.md, item 14).
		 *
		 * @param {PinListCellProps} item
		 * @return {Array<PopupMenuActionItem>}
		 */
		#menuItems(item)
		{
			return item.menuActionIds.map((actionId) => {
				if (actionId === PinListItemAction.goToMessage)
				{
					return {
						id: actionId,
						title: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_PIN_LIST_ITEM_MENU_GO_TO_MESSAGE'),
						icon: Icon.GO_TO_MESSAGE,
						onItemSelected: () => this.#emitItemAction(actionId, item),
					};
				}

				return {
					id: actionId,
					title: this.#menuUnpinTitle(actionId),
					icon: Icon.UNPIN,
					destructive: true,
					onItemSelected: () => this.#emitItemAction(actionId, item),
				};
			});
		}

		/**
		 * @param {PinListItemActionId} actionId
		 * @return {string}
		 */
		#menuUnpinTitle(actionId)
		{
			if (actionId === PinListItemAction.deletePersonalPin)
			{
				return Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_PIN_LIST_ITEM_MENU_UNPIN_PERSONAL');
			}

			return Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_PIN_LIST_ITEM_ACTION_UNPIN_TITLE');
		}

		/**
		 * @param {PinListRowItem} item
		 * @return {{left: Array, right: Array}}
		 */
		#swipeActions(item)
		{
			if (!item || item.type === 'empty' || !item.unpinActionId)
			{
				return { left: [], right: [] };
			}

			const swipeId = PinListView.swipeId(item);

			return {
				left: [],
				right: [{
					identifier: swipeId,
					key: swipeId,
					title: PinListView.swipeUnpinTitle(item.unpinActionId),
					iconName: Icon.UNPIN.getIconName(),
					icon: Icon.UNPIN.getIconName(),
					color: Color.accentMainAlert.toHex(),
				}],
			};
		}

		/**
		 * The application sizes the container of a native swipe action, and a phrase that does not fit
		 * is cut instead of wrapped, so the swipe names the operation alone: which pin of the two the
		 * row carries is already told by the mark of the row itself. The full wording stays in the
		 * menu of a long press.
		 *
		 * @param {PinListItemActionId} actionId
		 * @return {string}
		 */
		static swipeUnpinTitle(actionId)
		{
			if (actionId === PinListItemAction.deletePersonalPin)
			{
				return Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_PIN_LIST_ITEM_SWIPE_UNPIN_PERSONAL');
			}

			return Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_PIN_LIST_ITEM_ACTION_UNPIN_TITLE');
		}

		/**
		 * @param {PinListItemActionId} actionId
		 * @param {PinListCellProps} item
		 */
		#emitItemAction(actionId, item)
		{
			if (!actionId || !item || item.type === 'empty')
			{
				return;
			}

			this.props.onItemAction?.(actionId, item);
		}
	}

	module.exports = { PinListView };
});

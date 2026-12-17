/**
 * @module im/messenger/controller/attach-sheet/src/sheet
 */
jn.define('im/messenger/controller/attach-sheet/src/sheet', (require, exports, module) => {
	const { isModuleInstalled } = require('module');
	const { Color, Component, Indent, Typography } = require('tokens');
	const { BottomSheet } = require('bottom-sheet');
	const { Icon } = require('assets/icons');
	const { PureComponent } = require('layout/pure-component');
	const { EntityCell, EntityCellMode } = require('ui-system/blocks/entity-cell');
	const { Area } = require('ui-system/layout/area');
	const { Box } = require('ui-system/layout/box');
	const { Card } = require('ui-system/layout/card');
	const { CardList } = require('ui-system/layout/card-list');
	const { createTestIdGenerator } = require('utils/test');

	const { PerfPoint } = require('debug/prism');
	const { AttachPickerId } = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { DialogHelper } = require('im/messenger/lib/helper');
	const { Loc } = require('im/messenger/loc');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const { AttachSheetTile, IMAGE_SIZE } = require('im/messenger/controller/attach-sheet/src/tile');

	const SOURCE_ITEMS = Object.freeze({
		[AttachPickerId.camera]: {
			image: 'camera.png',
			phraseCode: 'IMMOBILE_MESSENGER_ATTACH_SHEET_CAMERA',
		},
		[AttachPickerId.mediateka]: {
			image: 'gallery.png',
			phraseCode: 'IMMOBILE_MESSENGER_ATTACH_SHEET_GALLERY',
		},
		[AttachPickerId.disk]: {
			image: 'disk.png',
			phraseCode: 'IMMOBILE_MESSENGER_ATTACH_SHEET_DISK',
		},
		[AttachPickerId.files]: {
			image: 'files.png',
			phraseCode: 'IMMOBILE_MESSENGER_ATTACH_SHEET_FILES',
		},
	});

	// action items keep the phrases of today's native menu: same rows, same wording
	const ACTION_ITEMS = Object.freeze({
		[AttachPickerId.task]: {
			icon: Icon.TASK,
			phraseCode: 'IMMOBILE_MESSENGER_DIALOG_VIEW_INPUT_ATTACH_TASK',
		},
		[AttachPickerId.meeting]: {
			icon: Icon.CALENDAR_WITH_SLOTS,
			phraseCode: 'IMMOBILE_MESSENGER_DIALOG_VIEW_INPUT_ATTACH_MEETING',
		},
		[AttachPickerId.vote]: {
			icon: Icon.POLL,
			phraseCode: 'IMMOBILE_MESSENGER_DIALOG_VIEW_INPUT_ATTACH_VOTE',
		},
		[AttachPickerId.contact]: {
			icon: Icon.CONTACT,
			phraseCode: 'IMMOBILE_MESSENGER_DIALOG_VIEW_INPUT_ATTACH_CONTACT',
		},
		[AttachPickerId.checkIn]: {
			icon: Icon.LOCATION,
			phraseCode: 'IMMOBILE_MESSENGER_DIALOG_VIEW_INPUT_ATTACH_CHECK_IN',
		},
	});

	// Both are rendered heights, not settings: `Text5` of a tile title and the row of `EntityCell`
	// size themselves by their content, while the sheet has to know its height before the first
	// render. The height of a line is asked of `getDigitHeight()` instead of being taken from the
	// `lineHeight` of the token: the style that reaches the native element carries the font size,
	// the letter spacing and the weight and nothing else, and the rendered line differs by platform.
	const getTileTitleHeight = () => Typography.getTokenBySize({ size: 5 }).getDigitHeight();

	// a cell in `SINGLE` mode is one `Text2` line between two vertical paddings of its own
	const getActionRowHeight = () => Typography.getTokenBySize({ size: 2 }).getDigitHeight()
		+ (2 * Indent.XL2.toNumber())
	;

	// The row keeps the column grid of a full composition whatever the composition actually is.
	const SOURCE_COLUMN_COUNT = Object.keys(SOURCE_ITEMS).length;

	/**
	 * Where the sheet is opened from decides its composition (`AC-051`): the paperclip of the chat raises
	 * the full one, the paperclip over the preview of a set from the device raises the sources of the same
	 * kind alone. The edit context is declared by the edit of a composition and is not built here.
	 */
	const AttachSheetContext = Object.freeze({
		full: 'full',
		device: 'device',
	});

	/**
	 * @extends {PureComponent<AttachSheetProps>}
	 */
	class AttachSheet extends PureComponent
	{
		/**
		 * @param {AttachSheetOptions} options
		 */
		static open(options)
		{
			AnalyticsService.getInstance().sendShowImagePicker(options.dialogId);

			AttachSheet.showSheet(options);
		}

		/**
		 * Presentation half of `open`. It is a separate static so that the unit suite can check the
		 * analytics event of the entry point without raising a real sheet over the test runner.
		 *
		 * @param {AttachSheetOptions} options
		 */
		static showSheet(options)
		{
			const { context, dialogId, allowedItems, parentWidget = PageManager, onItemSelected } = options;
			const items = AttachSheet.getItems({ context, allowedItems, dialogId });
			const point = new PerfPoint('IM Attach Sheet Open', `dialog ${dialogId}`).start();

			void new BottomSheet({
				component: (layoutWidget) => new AttachSheet({
					items,
					layoutWidget,
					onItemSelected,
				}),
			})
				.setParentWidget(parentWidget)
				// This paints the strip that carries the grabber, above the first block. That block is
				// the sources one and it is primary, so the strip is primary too. The bottom of the
				// sheet is not painted from here: the last block owns it, safe area included.
				.setBackgroundColor(Color.bgContentPrimary.toHex())
				.setNavigationBarColor(Color.bgContentPrimary.toHex())
				.disableOnlyMediumPosition()
				.setMediumPositionHeight(AttachSheet.getSheetHeight(items), true)
				.open()
				.finally(() => point.end())
			;
		}

		/**
		 * Today the composition rule lives in three places and all three are reproduced here as is:
		 * `allowedItems` carries the allowed list of `Dialog.visibleAttachItems()` together with its
		 * own contact and check-in conditions, while the unconditional gallery tile and the module, poll
		 * feature and chat type conditions come from the parameters of the native call in `DialogView`.
		 * The device files tile is unconditional as well: the native side draws that source on its own,
		 * outside of `attachButton.items`, so JS has no condition of its own to repeat here.
		 *
		 * The device context keeps the sources of a set from the device and nothing else: no Disk, which
		 * makes a set of its own kind, and no actions, which have nothing to do over a preview.
		 *
		 * @param {{
		 *   context?: AttachSheetContextId,
		 *   allowedItems: Array<AttachSheetItemId>,
		 *   dialogId: DialogId,
		 * }} params
		 * @return {Array<AttachSheetItemId>}
		 */
		static getItems({ context = AttachSheetContext.full, allowedItems, dialogId })
		{
			if (context === AttachSheetContext.device)
			{
				return AttachSheet.getDeviceSources(allowedItems);
			}

			if (context !== AttachSheetContext.full)
			{
				throw new Error(`AttachSheet.getItems: unknown context "${context}"`);
			}

			return [
				...AttachSheet.getSources(allowedItems),
				...AttachSheet.getActions({ allowedItems, dialogId }),
			];
		}

		/**
		 * @param {Array<AttachSheetItemId>} allowedItems
		 * @return {Array<AttachSheetItemId>}
		 */
		static getSources(allowedItems)
		{
			const items = [];

			if (allowedItems.includes(AttachPickerId.camera))
			{
				items.push(AttachPickerId.camera);
			}

			items.push(AttachPickerId.mediateka);

			if (allowedItems.includes(AttachPickerId.disk))
			{
				items.push(AttachPickerId.disk);
			}

			items.push(AttachPickerId.files);

			return items;
		}

		/**
		 * @param {Array<AttachSheetItemId>} allowedItems
		 * @return {Array<AttachSheetItemId>}
		 */
		static getDeviceSources(allowedItems)
		{
			return AttachSheet.getSources(allowedItems).filter((itemId) => itemId !== AttachPickerId.disk);
		}

		/**
		 * @param {{ allowedItems: Array<AttachSheetItemId>, dialogId: DialogId }} params
		 * @return {Array<AttachSheetItemId>}
		 */
		static getActions({ allowedItems, dialogId })
		{
			const items = [];

			if (allowedItems.includes(AttachPickerId.task) && isModuleInstalled('tasks'))
			{
				items.push(AttachPickerId.task);
			}

			if (allowedItems.includes(AttachPickerId.meeting) && isModuleInstalled('calendar'))
			{
				items.push(AttachPickerId.meeting);
			}

			const isVoteVisible = Feature.isVoteMessageAvailable
				&& allowedItems.includes(AttachPickerId.task)
				&& DialogHelper.createByDialogId(dialogId)?.isDirect !== true
			;
			if (isVoteVisible)
			{
				items.push(AttachPickerId.vote);
			}

			if (allowedItems.includes(AttachPickerId.contact))
			{
				items.push(AttachPickerId.contact);
			}

			if (allowedItems.includes(AttachPickerId.checkIn))
			{
				items.push(AttachPickerId.checkIn);
			}

			return items;
		}

		/**
		 * Height of the content alone. Two strips stand around it and neither is counted here: the one
		 * that carries the grabber, and the bottom safe area. Both are native — `getMediumHeight` of
		 * `bottom-sheet` returns the height untouched on iOS and adds a strip of its own on Android.
		 * Measured on the running app: below the last card there are 52 = `areaPaddingB` 18 + the safe
		 * area 34 of the device, and asking for that 34 here once more only adds an empty strip.
		 *
		 * The safe area is left to the last block rather than to `Box`: as padding of the box it
		 * would be painted by the sheet background, and that background is primary, which would put
		 * a white strip under the secondary block. Left to the block, it is covered by `flex: 1`.
		 *
		 * @param {Array<AttachSheetItemId>} items
		 * @return {number}
		 */
		static getSheetHeight(items)
		{
			const actionCount = items.filter((itemId) => ACTION_ITEMS[itemId]).length;

			const sourcesHeight = Component.areaPaddingTFirst.toNumber()
				+ IMAGE_SIZE
				+ Indent.XS.toNumber()
				+ getTileTitleHeight()
				+ Component.areaPaddingB.toNumber()
			;

			if (actionCount === 0)
			{
				return sourcesHeight;
			}

			return sourcesHeight
				+ Component.areaPaddingT.toNumber()
				+ (actionCount * getActionRowHeight())
				+ ((actionCount - 1) * Component.cardListGap.toNumber())
				+ Component.areaPaddingB.toNumber()
			;
		}

		/**
		 * Width of one column of the sources row. Camera and Disk are conditional, so the row runs
		 * two, three or four tiles wide; left to stretch, two tiles take half the sheet each and the
		 * artwork drifts apart. The column is sized for a full composition and the short row is
		 * centred instead, which keeps the spacing between tiles the same in all three cases.
		 *
		 * @return {number}
		 */
		static getTileWidth()
		{
			const contentWidth = device.screen.width - (2 * Component.areaPaddingLr.toNumber());
			const gapsWidth = (SOURCE_COLUMN_COUNT - 1) * Indent.M.toNumber();

			return (contentWidth - gapsWidth) / SOURCE_COLUMN_COUNT;
		}

		/**
		 * @param {AttachSheetProps} props
		 */
		constructor(props)
		{
			super(props);

			this.selectedItemId = null;
			this.getTestId = createTestIdGenerator({ prefix: 'attach-sheet', context: this });
		}

		render()
		{
			const { items } = this.props;
			const actionItems = items.filter((itemId) => ACTION_ITEMS[itemId]);

			return Box(
				{
					testId: this.getTestId(),
				},
				this.#renderSources(items.filter((itemId) => SOURCE_ITEMS[itemId]), actionItems.length === 0),
				this.#renderActions(actionItems),
			);
		}

		/**
		 * Sources block: the graphic tiles on the primary surface. With no actions block below it this
		 * one is the last, and then the rest of the sheet, the bottom safe area included, is its own.
		 *
		 * @param {Array<AttachSheetItemId>} sourceItems
		 * @param {boolean} isLast
		 */
		#renderSources(sourceItems, isLast)
		{
			return Area(
				{
					testId: this.getTestId('sources'),
					isFirst: true,
					style: {
						...(isLast ? { flex: 1 } : {}),
						backgroundColor: Color.bgContentPrimary.toHex(),
					},
				},
				View(
					{
						style: {
							flexDirection: 'row',
							justifyContent: 'center',
						},
					},
					...sourceItems.map((itemId, index) => new AttachSheetTile({
						testId: this.getTestId(`source-${itemId}`),
						itemId,
						image: SOURCE_ITEMS[itemId].image,
						title: Loc.getMessage(SOURCE_ITEMS[itemId].phraseCode),
						onClick: this.#handleItemSelected,
						style: {
							width: AttachSheet.getTileWidth(),
							marginLeft: index === 0 ? 0 : Indent.M.toNumber(),
						},
					})),
				),
			);
		}

		/**
		 * Actions block: every action is a card of its own on the secondary surface. The block takes
		 * the rest of the sheet, so the secondary surface runs to the bottom edge whatever the count.
		 *
		 * @param {Array<AttachSheetItemId>} actionItems
		 */
		#renderActions(actionItems)
		{
			if (actionItems.length === 0)
			{
				return null;
			}

			return Area(
				{
					testId: this.getTestId('actions'),
					style: {
						flex: 1,
						backgroundColor: Color.bgContentSecondary.toHex(),
					},
				},
				CardList(
					{
						testId: this.getTestId('actions-list'),
						// the sheet sizes itself to the content, so the list must not scroll inside it
						withScroll: false,
					},
					...actionItems.map((itemId) => Card(
						{
							testId: this.getTestId(`action-${itemId}-card`),
							excludePaddingSide: { all: true },
						},
						EntityCell({
							testId: this.getTestId(`action-${itemId}`),
							mode: EntityCellMode.SINGLE,
							divider: false,
							icon: ACTION_ITEMS[itemId].icon,
							// the cell paints icons with the accent colour by default, which competes
							// with the artwork of the sources row above
							iconColor: Color.base3,
							title: Loc.getMessage(ACTION_ITEMS[itemId].phraseCode),
							onClick: () => this.#handleItemSelected(itemId),
						}),
					)),
				),
			);
		}

		// The choice is handed over from the callback of the close: a source opens a screen of its own and an
		// action runs the way it runs today after the picker closes, and neither may meet the sheet on its way.
		// A second tap while the sheet is closing is the same choice and is not handed over again.
		#handleItemSelected = (itemId) => {
			if (this.selectedItemId)
			{
				return;
			}

			this.selectedItemId = itemId;
			const point = new PerfPoint('IM Attach Source Open', itemId).start();

			this.props.layoutWidget.close(() => {
				try
				{
					this.props.onItemSelected(itemId);
				}
				finally
				{
					point.end();
				}
			});
		};
	}

	module.exports = { AttachSheet, AttachSheetContext };
});

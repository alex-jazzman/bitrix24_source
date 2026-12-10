/**
 * @module disk/destination-picker/src/name-conflict-drawer
 */
jn.define('disk/destination-picker/src/name-conflict-drawer', (require, exports, module) => {
	const { BottomSheet } = require('bottom-sheet');
	const { Loc } = require('loc');
	const { PureComponent } = require('layout/pure-component');
	const { Color, Indent } = require('tokens');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { Box, BoxFooter } = require('ui-system/layout/box');
	const { Text3 } = require('ui-system/typography/text');
	const { createTestIdGenerator } = require('utils/test');

	const { DestinationSheetFit } = require('disk/destination-picker/src/sheet-fit');

	/**
	 * The drawer where the place already holding the name is answered.
	 *
	 * It is opened by the answer of the run and never by the hint a level carries: the hint says what the place
	 * looked like while the person was choosing, and this drawer speaks about an operation that has already been
	 * asked for and refused.
	 *
	 * Only one of the two ways out changes anything, and neither loses an object: keeping both runs the very same
	 * operation once more, with the policy that lets the server give the arriving object a name of its own.
	 * Leaving closes this drawer alone - the place under it stays picked, and the person may choose another one.
	 * Which is why swiping the drawer away needs no handling: it leaves exactly as much untouched.
	 *
	 * @extends {PureComponent<DestinationNameConflictDrawerProps>}
	 */
	class DestinationNameConflictDrawer extends PureComponent
	{
		/**
		 * @param {DestinationNameConflictDrawerProps} props
		 */
		constructor(props)
		{
			super(props);

			this.layoutWidget = null;
			// the sheet is as tall as the text and the two ways out, however many lines the text wraps into:
			// cutting the text short would cut off what keeping both does with the name
			this.sheetFit = new DestinationSheetFit();

			this.getTestId = createTestIdGenerator({ prefix: 'disk-move-copy', context: this });
		}

		/**
		 * @public
		 * @param {DestinationNameConflictDrawerProps} props
		 * @param {LayoutWidget} [parentWidget] the drawer of the place this one rises over
		 */
		static open(props, parentWidget = PageManager)
		{
			new this(props).show(parentWidget);
		}

		/**
		 * @public
		 * @param {LayoutWidget} parentWidget
		 */
		show(parentWidget)
		{
			new BottomSheet({ component: this })
				.setParentWidget(parentWidget)
				.setBackgroundColor(Color.bgSecondary)
				.setNavigationBarColor(Color.bgSecondary)
				.setTitleParams({ text: this.#getTitle(), type: 'dialog' })
				.disableShowOnTop()
				.disableOnlyMediumPosition()
				.enableBounce()
				.enableSwipe()
				.disableHorizontalSwipe()
				.enableResizeContent()
				.open()
				.then((layoutWidget) => {
					this.layoutWidget = layoutWidget ?? null;
					this.sheetFit.bindWidget(this.layoutWidget);
				})
				.catch((error) => console.error('DestinationPicker: failed to open the drawer of the conflict', error))
			;
		}

		#handleKeepBoth = () => {
			this.layoutWidget?.close();
			this.props.onKeepBoth();
		};

		#handleCancel = () => {
			this.layoutWidget?.close();
		};

		#getTitle()
		{
			return Loc.getMessage(
				this.props.objectIsFolder
					? 'M_DISK_DESTINATION_PICKER_CONFLICT_TITLE_FOLDER'
					: 'M_DISK_DESTINATION_PICKER_CONFLICT_TITLE_FILE',
			);
		}

		render()
		{
			return Box(
				{
					testId: this.getTestId('conflict'),
					backgroundColor: Color.bgSecondary,
					safeArea: { bottom: true },
					footer: this.#renderFooter(),
				},
				this.#renderText(),
			);
		}

		/**
		 * What the place already holds and what keeping both would do with the name. Both objects are named:
		 * the drawer speaks about two things of the same kind, and a pronoun in place of either of them would
		 * leave the person guessing which one gets the new name.
		 */
		#renderText()
		{
			const { objectIsFolder, objectName, folderName } = this.props;

			return View(
				{
					onLayout: this.sheetFit.handleBodyLayout,
					style: {
						paddingHorizontal: Indent.XL3.toNumber(),
						paddingVertical: Indent.M.toNumber(),
					},
				},
				Text3({
					testId: this.getTestId('conflict-text'),
					text: Loc.getMessage(
						objectIsFolder
							? 'M_DISK_DESTINATION_PICKER_CONFLICT_TEXT_FOLDER'
							: 'M_DISK_DESTINATION_PICKER_CONFLICT_TEXT_FILE',
						{
							'#FOLDER#': folderName,
							'#NAME#': objectName,
						},
					),
					color: Color.base1,
					style: {
						textAlign: 'center',
					},
				}),
			);
		}

		/**
		 * The two ways out, one under the other: they are not a pair of equals, and reading them as a column is
		 * what says which one the drawer was opened for.
		 */
		#renderFooter()
		{
			return this.sheetFit.wrapFooter(BoxFooter(
				{ testId: this.getTestId('conflict-footer') },
				Button({
					testId: this.getTestId('conflict-keep-both-btn'),
					text: Loc.getMessage(
						this.props.objectIsFolder
							? 'M_DISK_DESTINATION_PICKER_CONFLICT_KEEP_BOTH_FOLDER'
							: 'M_DISK_DESTINATION_PICKER_CONFLICT_KEEP_BOTH_FILE',
					),
					design: ButtonDesign.FILLED,
					size: ButtonSize.L,
					stretched: true,
					onClick: this.#handleKeepBoth,
				}),
				Button({
					testId: this.getTestId('conflict-cancel-btn'),
					text: Loc.getMessage('M_DISK_DESTINATION_PICKER_CANCEL'),
					design: ButtonDesign.OUTLINE,
					size: ButtonSize.L,
					stretched: true,
					onClick: this.#handleCancel,
					style: {
						marginTop: Indent.M.toNumber(),
					},
				}),
			));
		}
	}

	module.exports = { DestinationNameConflictDrawer };
});

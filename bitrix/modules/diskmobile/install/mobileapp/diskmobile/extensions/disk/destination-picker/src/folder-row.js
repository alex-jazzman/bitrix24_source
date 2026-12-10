/**
 * @module disk/destination-picker/src/folder-row
 */
jn.define('disk/destination-picker/src/folder-row', (require, exports, module) => {
	const { resolveFolderIcon } = require('assets/icons/disk');
	const { Loc } = require('loc');
	const { PureComponent } = require('layout/pure-component');
	const { Color, Indent } = require('tokens');
	const { Icon, IconView } = require('ui-system/blocks/icon');
	const { Text3, Text5 } = require('ui-system/typography/text');
	const { createTestIdGenerator } = require('utils/test');

	const FOLDER_ICON_SIZE = 40;
	const CHEVRON_SIZE = 20;
	const NAME_LINES = 2;

	/**
	 * One folder of the level: its name, the note the verdict of the server asks for, and the way inside.
	 *
	 * A refused folder is drawn like any other and stays pressable: the verdict denies it as a destination,
	 * not as a place to walk through, and a folder inside it may well accept the object. The note is the
	 * only sign of the refusal, and it never says anything the verdict did not.
	 *
	 * The icon of a folder is a multicoloured asset of the disk, so it is drawn without a tint. That is
	 * what keeps this row out of the cell of the design system, which colours every icon it is given.
	 *
	 * @param {{
	 *   folder: DestinationFolder,
	 *   objectIsFolder: boolean,
	 *   testId: string,
	 *   onClick: function(DestinationFolder): void,
	 * }} props
	 */
	class DestinationFolderRow extends PureComponent
	{
		constructor(props)
		{
			super(props);

			this.getTestId = createTestIdGenerator({ context: this });
		}

		render()
		{
			const { folder } = this.props;

			return View(
				{
					key: String(folder.id),
					testId: this.getTestId(),
					style: {
						flexDirection: 'row',
						alignItems: 'center',
						paddingHorizontal: Indent.XL3.toNumber(),
						paddingVertical: Indent.L.toNumber(),
					},
					onClick: this.#handleClick,
				},
				IconView({
					testId: this.getTestId('icon'),
					icon: resolveFolderIcon(),
					size: FOLDER_ICON_SIZE,
					color: null,
					style: {
						marginRight: Indent.XL2.toNumber(),
					},
				}),
				this.#renderText(),
				IconView({
					testId: this.getTestId('chevron'),
					icon: Icon.CHEVRON_TO_THE_RIGHT_SIZE_M,
					size: CHEVRON_SIZE,
					color: Color.base5,
				}),
			);
		}

		#handleClick = () => {
			const { folder, onClick } = this.props;

			onClick(folder);
		};

		#renderText()
		{
			const { folder } = this.props;
			const note = this.#getNote();

			return View(
				{
					style: {
						flex: 1,
						flexDirection: 'column',
						marginRight: Indent.XL2.toNumber(),
					},
				},
				Text3({
					testId: this.getTestId('name'),
					text: folder.name,
					color: Color.base1,
					numberOfLines: NAME_LINES,
				}),
				note && Text5({
					testId: this.getTestId('note'),
					text: note,
					color: Color.base4,
					numberOfLines: 1,
					style: {
						marginTop: Indent.XS2.toNumber(),
					},
				}),
			);
		}

		/**
		 * @return {?string} note of the row, null when the folder is an ordinary place to put the object in
		 */
		#getNote()
		{
			const { folder, objectIsFolder } = this.props;
			const reason = folder.verdict?.reason;

			if (reason === 'already_here')
			{
				return Loc.getMessage(
					objectIsFolder
						? 'M_DISK_DESTINATION_PICKER_FOLDER_NOTE_ALREADY_HERE_FOLDER'
						: 'M_DISK_DESTINATION_PICKER_FOLDER_NOTE_ALREADY_HERE_FILE',
				);
			}

			if (reason === 'no_rights')
			{
				return Loc.getMessage('M_DISK_DESTINATION_PICKER_FOLDER_NOTE_READ_ONLY');
			}

			return folder.hasSubFolders
				? null
				: Loc.getMessage('M_DISK_DESTINATION_PICKER_FOLDER_NOTE_EMPTY');
		}
	}

	module.exports = {
		DestinationFolderRow: (props) => new DestinationFolderRow(props),
	};
});

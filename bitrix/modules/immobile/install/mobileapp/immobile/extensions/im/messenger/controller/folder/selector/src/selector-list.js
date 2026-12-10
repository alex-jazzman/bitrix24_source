/**
 * @module im/messenger/controller/folder/selector/selector-list
 */
jn.define('im/messenger/controller/folder/selector/selector-list', (require, exports, module) => {
	const { Loc } = require('im/messenger/loc');
	const { Color, Indent } = require('tokens');
	const { Text3, Text5 } = require('ui-system/typography/text');
	const { FolderLoadableButton } = require('im/messenger/controller/folder/lib/ui/loadable-button');
	const { Checkbox } = require('ui-system/form/checkbox');

	const ROW_HORIZONTAL_PADDING = 18;

	const VISIBLE_GROUP_TEST_ID = 'folder-selector-visible-group';
	const HIDDEN_GROUP_TEST_ID = 'folder-selector-hidden-group';

	/**
	 * @extends {LayoutComponent<FolderSelectorListProps, FolderSelectorListState>}
	 */
	class FolderSelectorList extends LayoutComponent
	{
		// JaNative doesn't propagate props to existing class-component children
		// on parent setState — push the new enabled state through the ref.
		// Use as setState callback so it lands after the new ref is bound.
		#syncSaveEnabled = () => {
			this.saveButton?.setEnabled(this.isChanged);
		};

		/**
		 * @param {FolderSelectorListProps} props
		 */
		constructor(props)
		{
			super(props);

			this.saveButton = null;
			this.initialSelectedFolderIds = new Set(props.selectedFolderIds || []);
			const hiddenFolderIds = new Set(props.hiddenFolderIds || []);
			this.state = {
				folders: (props.folders || []).map((folder) => ({
					...folder,
					isChecked: this.initialSelectedFolderIds.has(folder.id),
					isHidden: hiddenFolderIds.has(folder.id),
				})),
			};
		}

		render()
		{
			return View(
				{
					style: {
						flex: 1,
						backgroundColor: Color.bgContentPrimary.toHex(),
					},
				},
				ScrollView(
					{
						style: { flex: 1 },
					},
					View(
						{},
						...this.getFolderGroups().map((group) => this.renderFolderGroup(group)),
						View({ style: { height: 80 } }),
					),
				),
				this.renderButton(this.isChanged),
			);
		}

		/**
		 * What the save carries: the marks of the person, in the order of the list and regardless of the
		 * group a row stands in.
		 *
		 * @return {Array<number>}
		 */
		get selectedFolderIds()
		{
			return this.state.folders
				.filter((folder) => folder.isChecked)
				.map((folder) => folder.id);
		}

		get isChanged()
		{
			const selectedFolderIds = new Set(this.selectedFolderIds);

			if (selectedFolderIds.size !== this.initialSelectedFolderIds.size)
			{
				return true;
			}

			return [...selectedFolderIds].some((folderId) => !this.initialSelectedFolderIds.has(folderId));
		}

		/**
		 * Move the saved baseline to the current selection — call after a successful
		 * REST round-trip. Triggers a re-render so `isChanged` reads as false and
		 * the save button auto-disables via `enabled: this.isChanged`.
		 */
		markSaved()
		{
			this.initialSelectedFolderIds = new Set(this.selectedFolderIds);
			this.setState({}, this.#syncSaveEnabled);
		}

		/**
		 * A folder the person hid stays a target of the selector, the model narrows nothing, and it only
		 * travels to a group of its own, under a caption that says in words what it is. With nothing
		 * hidden the list keeps its single unnamed group: a caption over the whole list names nothing.
		 *
		 * @return {Array<FolderSelectorGroup>}
		 */
		getFolderGroups()
		{
			const visibleFolders = this.state.folders.filter((folder) => !folder.isHidden);
			const hiddenFolders = this.state.folders.filter((folder) => folder.isHidden);

			if (hiddenFolders.length === 0)
			{
				return [{ testId: VISIBLE_GROUP_TEST_ID, folders: visibleFolders }];
			}

			const hiddenGroup = {
				testId: HIDDEN_GROUP_TEST_ID,
				title: Loc.getMessage('IMMOBILE_FOLDER_PICKER_HIDDEN_SECTION_TITLE'),
				note: Loc.getMessage('IMMOBILE_FOLDER_PICKER_HIDDEN_SECTION_NOTE'),
				folders: hiddenFolders,
			};

			if (visibleFolders.length === 0)
			{
				return [hiddenGroup];
			}

			return [
				{
					testId: VISIBLE_GROUP_TEST_ID,
					title: Loc.getMessage('IMMOBILE_FOLDER_PICKER_VISIBLE_SECTION_TITLE'),
					folders: visibleFolders,
				},
				hiddenGroup,
			];
		}

		renderFolderGroup(group)
		{
			return View(
				{
					testId: group.testId,
				},
				this.renderGroupHeader(group),
				...group.folders.map((folder) => this.renderFolderItem(folder)),
			);
		}

		renderGroupHeader(group)
		{
			if (!group.title)
			{
				return null;
			}

			return View(
				{
					style: {
						paddingHorizontal: ROW_HORIZONTAL_PADDING,
						paddingTop: Indent.XL2.toNumber(),
					},
				},
				Text3({
					testId: `${group.testId}-title`,
					text: group.title,
					color: Color.base1,
				}),
				group.note
					? Text5({
						testId: `${group.testId}-note`,
						text: group.note,
						color: Color.base3,
						style: {
							marginTop: Indent.XS2.toNumber(),
						},
					})
					: null,
			);
		}

		renderFolderItem(folder)
		{
			return View(
				{
					style: {
						flexDirection: 'row',
						alignItems: 'center',
						paddingLeft: ROW_HORIZONTAL_PADDING,
						paddingRight: ROW_HORIZONTAL_PADDING,
						paddingTop: 14,
						paddingBottom: 15,
					},
					onClick: () => this.toggleFolder(folder.id),
				},
				Image({
					style: {
						width: 40,
						height: 40,
						marginRight: 12,
					},
					uri: this.props.folderIconUri,
				}),
				View(
					{
						style: { flex: 1 },
					},
					Text({
						text: folder.title,
						style: {
							fontSize: 17,
							color: Color.base1.toHex(),
						},
						numberOfLines: 1,
						ellipsize: 'end',
					}),
				),
				this.renderCheckbox(folder),
				View({
					style: {
						position: 'absolute',
						bottom: 0,
						left: 70,
						right: 0,
						height: 1,
						backgroundColor: Color.bgSeparatorSecondary.toHex(),
					},
				}),
			);
		}

		renderCheckbox(folder)
		{
			return new Checkbox({
				testId: `folder-selector-checkbox-${folder.id}`,
				size: 24,
				checked: folder.isChecked,
				useState: false,
			});
		}

		renderButton(isChanged)
		{
			return View(
				{
					style: {
						paddingHorizontal: 24,
						paddingTop: 12,
						paddingBottom: 46,
						borderTopWidth: 1,
						borderTopColor: Color.bgSeparatorPrimary.toHex(),
						backgroundColor: Color.bgContentPrimary.toHex(),
					},
				},
				new FolderLoadableButton({
					testId: 'folder-selector-save-button',
					text: Loc.getMessage('IMMOBILE_FOLDER_PICKER_SAVE_BUTTON'),
					enabled: isChanged,
					ref: (btn) => {
						this.saveButton = btn;
					},
					onClick: () => {
						this.props.onComplete?.(this.selectedFolderIds);
					},
				}),
			);
		}

		// The row is addressed by the folder behind it and not by its place in the list: with the list
		// split into groups a position no longer points at one row.
		toggleFolder(folderId)
		{
			const folders = this.state.folders.map((folder) => (folder.id === folderId
				? { ...folder, isChecked: !folder.isChecked }
				: folder
			));

			this.setState({ folders }, this.#syncSaveEnabled);
		}
	}

	module.exports = { FolderSelectorList };
});

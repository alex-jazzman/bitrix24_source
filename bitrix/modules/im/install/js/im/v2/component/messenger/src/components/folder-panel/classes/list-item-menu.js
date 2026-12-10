import { Loc } from 'main.core';
import { MenuItemDesign, type MenuItemOptions } from 'ui.system.menu';

import { Analytics, AnalyticsSubSection } from 'im.v2.lib.analytics';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { BaseMenu } from 'im.v2.lib.menu';
import { LayoutManager } from 'im.v2.lib.layout';
import { Layout, FolderType, UnmutableSystemFolderCodes, type FolderTypeItem } from 'im.v2.const';
import { FolderManager } from 'im.v2.lib.folder';
import { type ImModelFolder } from 'im.v2.model';
import { FolderService } from 'im.v2.provider.service.folder';

import { FolderDeleteAction } from './folder-delete';

// Test label of every item of this menu is `{menu id}-{action}` - the same rule the folder panel item
// menu follows, so a label never has to be looked up to be known.
const MENU_ID = 'im-folder-list-item-menu';

export class FolderListItemMenu extends BaseMenu
{
	static events = {
		// The screen is asked to leave before the layout changes: asked after, the offer to save would
		// stand over a screen the panel still holds modal, and the keyboard would not reach it.
		closeList: 'closeList',
		setVisibility: 'setVisibility',
	};

	context: { folderId: number, folderType: FolderTypeItem, canHide?: boolean, shown?: boolean };

	constructor()
	{
		super();

		this.id = MENU_ID;
	}

	getMenuItems(): MenuItemOptions[] | null[]
	{
		// Deletion stays closed for a system folder: what it may own here is the composition of the
		// general list and the visibility of its row, and a folder with neither shows no menu button.
		if (this.#isSystemFolder())
		{
			return [this.getEditAllItem(), this.getMuteItem(), this.getShowItem(), this.getHideItem()];
		}

		return [
			this.getUpdateItem(),
			this.getMuteItem(),
			this.getShowItem(),
			this.getHideItem(),
			this.getDeleteItem(),
		];
	}

	getEditAllItem(): ?MenuItemOptions
	{
		// Only a composite folder owns a composition to edit; for the remaining system folders the branch
		// above stays empty and deletion remains closed.
		if (!this.#isCompositeFolder())
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_EDIT_ALL'),
			dataset: { testid: `${MENU_ID}-edit-all` },
			onClick: () => {
				Analytics.getInstance().folder.onClickEdit({
					folderId: this.context.folderId,
					subSection: AnalyticsSubSection.folderList,
				});

				this.emit(FolderListItemMenu.events.closeList);

				FolderManager.openAllFolderSettings();
			},
		};
	}

	// The two halves of the visibility live in one slot of the menu, and the section the row stands in
	// decides which of them is there: a row among the visible ones can be hidden, a row of the hidden
	// section can be brought back. Both are deferred edits like every other on this screen - the item
	// marks the row, moves it to the other section and waits for the save.
	getShowItem(): ?MenuItemOptions
	{
		if (this.context.shown !== false)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_MESSENGER_FOLDER_LIST_ITEM_SHOW'),
			dataset: { testid: `${MENU_ID}-show` },
			onClick: () => {
				Analytics.getInstance().folder.onClickShow({
					folderId: this.context.folderId,
					subSection: AnalyticsSubSection.folderList,
				});

				this.#emitVisibility(true);
			},
		};
	}

	// The right to hide is the answer of the server alone, and a folder that gave none shows no item -
	// the missing field has no third meaning. Coming back needs no permission: a folder is brought back
	// to where it was taken from.
	getHideItem(): ?MenuItemOptions
	{
		if (this.context.canHide !== true || this.context.shown !== true)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_MESSENGER_FOLDER_LIST_ITEM_HIDE'),
			dataset: { testid: `${MENU_ID}-hide` },
			onClick: () => {
				Analytics.getInstance().folder.onClickHide({
					folderId: this.context.folderId,
					subSection: AnalyticsSubSection.folderList,
				});

				this.#emitVisibility(false);
			},
		};
	}

	// The same item the card menu of the rail carries, and the same rule behind it: one slot for both
	// halves, no item for a folder the server refuses a rule. The row hands over an id alone, so the
	// folder itself is asked of the registry here.
	getMuteItem(): ?MenuItemOptions
	{
		if (!FeatureManager.isFeatureAvailable(Feature.isFolderMuteAvailable) || this.#isUnmutableFolder())
		{
			return null;
		}

		const isMuted = this.#getFolder()?.isMuted === true;
		const titleCode = isMuted
			? 'IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_UNMUTE'
			: 'IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_MUTE';

		return {
			title: Loc.getMessage(titleCode),
			dataset: { testid: `${MENU_ID}-mute` },
			onClick: () => {
				void (new FolderService()).setMuted(this.context.folderId, !isMuted);
			},
		};
	}

	getUpdateItem(): MenuItemOptions
	{
		return {
			title: Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_UPDATE'),
			dataset: { testid: `${MENU_ID}-update` },
			onClick: () => {
				Analytics.getInstance().folder.onClickEdit({
					folderId: this.context.folderId,
					subSection: AnalyticsSubSection.folderList,
				});

				this.emit(FolderListItemMenu.events.closeList);

				void LayoutManager.getInstance().setLayout({
					name: Layout.updateFolder,
					entityId: String(this.context.folderId),
				});
			},
		};
	}

	getDeleteItem(): MenuItemOptions
	{
		return {
			title: Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_DELETE'),
			design: MenuItemDesign.Alert,
			dataset: { testid: `${MENU_ID}-delete` },
			onClick: () => {
				Analytics.getInstance().folder.onClickDelete({
					folderId: this.context.folderId,
					subSection: AnalyticsSubSection.folderList,
				});

				FolderDeleteAction.run(this.context.folderId);
			},
		};
	}

	#emitVisibility(shown: boolean): void
	{
		this.emit(FolderListItemMenu.events.setVisibility, { folderId: this.context.folderId, shown });
	}

	#getFolder(): ?ImModelFolder
	{
		return this.store.getters['recent/folders/getById'](this.context.folderId);
	}

	#isUnmutableFolder(): boolean
	{
		return UnmutableSystemFolderCodes.includes(this.#getFolder()?.code);
	}

	#isSystemFolder(): boolean
	{
		return this.context.folderType === FolderType.system;
	}

	#isCompositeFolder(): boolean
	{
		return this.store.getters['recent/folders/isComposite'](this.context.folderId);
	}
}

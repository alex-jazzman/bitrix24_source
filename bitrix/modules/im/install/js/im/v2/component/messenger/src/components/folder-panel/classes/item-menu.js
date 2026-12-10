import { Loc } from 'main.core';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { MenuItemDesign, type MenuItemOptions, type MenuSectionOptions } from 'ui.system.menu';

import { Analytics, AnalyticsSubSection } from 'im.v2.lib.analytics';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { BaseMenu, ReadAllOperation } from 'im.v2.lib.menu';
import { FolderManager } from 'im.v2.lib.folder';
import { LayoutManager } from 'im.v2.lib.layout';
import {
	Layout,
	FolderType,
	UnmutableSystemFolderCodes,
	type FolderTypeItem,
} from 'im.v2.const';
import { type ImModelFolder } from 'im.v2.model';
import { FolderService } from 'im.v2.provider.service.folder';

import { FolderDeleteAction } from './folder-delete';

const SectionCode = Object.freeze({
	manage: 'manage',
	navigate: 'navigate',
});

// Test label of every item of this menu is `{menu id}-{action}` - the same rule the folder list item
// menu follows, so a label never has to be looked up to be known.
const MENU_ID = 'im-folder-panel-item-menu';

export class PanelItemMenu extends BaseMenu
{
	static events = {
		openFolderList: 'openFolderList',
	};

	context: { folderId: number, folderType: FolderTypeItem, folder: ImModelFolder, canHide?: boolean };

	constructor()
	{
		super();

		this.id = MENU_ID;
	}

	getMenuItems(): MenuItemOptions[] | null[]
	{
		if (this.#isSystemFolder())
		{
			return [
				this.getEditAllItem(),
				this.getReadAllItem(),
				this.getMuteItem(),
				this.getHideItem(),
				this.getListItem(),
			];
		}

		return [
			...this.groupItems(
				[this.getUpdateItem(), this.getMuteItem(), this.getHideItem(), this.getDeleteItem()],
				SectionCode.manage,
			),
			...this.groupItems([this.getListItem()], SectionCode.navigate),
		];
	}

	getMenuGroups(): MenuSectionOptions[]
	{
		if (this.#isSystemFolder())
		{
			return [];
		}

		return [
			{ code: SectionCode.manage },
			{ code: SectionCode.navigate },
		];
	}

	getEditAllItem(): ?MenuItemOptions
	{
		// Only a composite folder owns a composition to edit; the remaining system folders are filled
		// by the server and keep the navigation item alone.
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
					subSection: AnalyticsSubSection.folderContextMenu,
				});

				FolderManager.openAllFolderSettings();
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
					subSection: AnalyticsSubSection.folderContextMenu,
				});

				void LayoutManager.getInstance().setLayout({
					name: Layout.updateFolder,
					entityId: String(this.context.folderId),
				});
			},
		};
	}

	// The right to hide is the answer of the server alone - the rule stands over the sources of the
	// general list, and the client keeps no registry of those. A folder that gave no answer may not be
	// hidden: there is no third state for the missing field to mean. No confirmation either, the folder
	// list screen brings the folder back.
	getHideItem(): ?MenuItemOptions
	{
		if (this.context.canHide !== true)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_HIDE'),
			dataset: { testid: `${MENU_ID}-hide` },
			onClick: () => {
				Analytics.getInstance().folder.onClickHide({
					folderId: this.context.folderId,
					subSection: AnalyticsSubSection.folderContextMenu,
				});

				void (new FolderService()).hide(this.context.folderId);
			},
		};
	}

	// The rule of the folder, one slot for both halves of it: the title says what the click does, the way
	// the mute item of a chat does. A folder the server refuses a rule gets no item at all - a greyed out
	// item would offer an action that does not exist.
	getMuteItem(): ?MenuItemOptions
	{
		if (!FeatureManager.isFeatureAvailable(Feature.isFolderMuteAvailable) || this.#isUnmutableFolder())
		{
			return null;
		}

		const isMuted = this.#isMutedFolder();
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

	getDeleteItem(): MenuItemOptions
	{
		return {
			title: Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_DELETE'),
			design: MenuItemDesign.Alert,
			dataset: { testid: `${MENU_ID}-delete` },
			onClick: () => {
				Analytics.getInstance().folder.onClickDelete({
					folderId: this.context.folderId,
					subSection: AnalyticsSubSection.folderContextMenu,
				});

				FolderDeleteAction.run(this.context.folderId);
			},
		};
	}

	getListItem(): MenuItemOptions
	{
		return {
			title: Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_MENU_LIST'),
			dataset: { testid: `${MENU_ID}-list` },
			onClick: () => {
				Analytics.getInstance().folder.onOpenList(AnalyticsSubSection.folderContextMenu);

				this.emit(PanelItemMenu.events.openFolderList);
			},
		};
	}

	getReadAllItem(): MenuItemOptions | null
	{
		if (!this.#hasReadAllOperation())
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_LIB_MENU_READ_ALL_CHATS'),
			icon: OutlineIcons.CHATS_WITH_CHECK,
			dataset: { testid: `${MENU_ID}-read-all` },
			onClick: () => this.#onReadAllClick(),
		};
	}

	#hasReadAllOperation(): boolean
	{
		if (!FeatureManager.isFeatureAvailable(Feature.isChatShellNavigationWebAvailable))
		{
			return false;
		}

		return ReadAllOperation.isAvailableFor(this.context.folder);
	}

	#onReadAllClick(): void
	{
		Analytics.getInstance().recentHeaderMenu.onReadAllFolderFromFolderMenu(this.context.folder);

		ReadAllOperation.runByFolder(this.context.folder);
	}

	#isUnmutableFolder(): boolean
	{
		return UnmutableSystemFolderCodes.includes(this.context.folder?.code);
	}

	#isMutedFolder(): boolean
	{
		return this.context.folder?.isMuted === true;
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

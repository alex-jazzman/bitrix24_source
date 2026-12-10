import { Runtime } from 'main.core';
import Item from './item';

const BITRIXGPT_ITEM_ID = 'bitrixgpt';
// The item stands right above Delete, or last when the menu has no Delete.
const DELETE_ITEM_ID = 'delete';

export class ItemBitrixGpt extends Item
{
	#watchedMenus = new WeakSet();

	static detect(itemData)
	{
		return itemData.id === BITRIXGPT_ITEM_ID;
	}

	async addPopupMenuItem(popupMenu)
	{
		this.#offerOnEveryShow(popupMenu);
		await this.#offer(popupMenu);
	}

	// A look that failed to load, or loaded after the menu had closed, is tried again on the next show.
	#offerOnEveryShow(popupMenu)
	{
		if (this.#watchedMenus.has(popupMenu))
		{
			return;
		}

		this.#watchedMenus.add(popupMenu);
		popupMenu.subscribe('onShow', () => {
			this.#offer(popupMenu);
		});
	}

	async #offer(popupMenu)
	{
		if (popupMenu.getMenuItem(BITRIXGPT_ITEM_ID))
		{
			return;
		}

		try
		{
			// Only the look and the click handler: the chat itself is prepared by the click.
			const { fileChatCoordinator, applyFileChatMenuItemLook } = await Runtime.loadExtension('disk.aiassistant');
			// The item goes only to a menu still on screen: it may close or be dropped meanwhile.
			if (!popupMenu.getPopupWindow().isShown())
			{
				return;
			}

			applyFileChatMenuItemLook(this.data);
			this.data.onclick = () => {
				// The coordinator prepares the chat and shows its error itself, and only this click asks for it.
				fileChatCoordinator.open({
					entryPoint: 'disk.file-chat',
					fileId: this.data.fileId,
					surface: 'disk.documents',
				}).catch(() => {});
			};
			super.addPopupMenuItem(popupMenu, DELETE_ITEM_ID);
		}
		catch
		{
			// The menu is being opened, nobody has asked for BitrixGPT yet: it goes without the item.
		}
	}
}

import { ajax, Loc, Tag, Text, Type } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Center as NotificationCenter } from 'ui.notification';
import { Dialog } from 'ui.system.dialog';

import { catalogShareApi } from '../share/catalog-share-api';
import { isPortalOrWiderAudience } from '../share/catalog-share-state';
import { Audience, type CatalogShareState } from '../share/catalog-share-types';

import { type CatalogItemFields } from '../catalog-item-store';
import { type CatalogItem } from '../tab-controller';
import { openCatalogChat } from '../utils/links';

const CREATE_CHAT_ACTION = 'vibecodeconnector.Catalog.createChat';

type CatalogPopupItemCreateChatActionOptions = {
	onChatOpen?: () => void,
	// the chat binding goes to the item store, which redraws every card of the item
	onItemChanged?: (fields: CatalogItemFields) => void,
};

type CatalogPopupItemCreateChatMenuItem = {
	title: string,
	onClick: () => void,
	dataset: { [string]: string },
};

export class CatalogPopupItemCreateChatAction
{
	#item: CatalogItem;
	#onChatOpen: (() => void) | null;
	#onItemChanged: ((fields: CatalogItemFields) => void) | null;
	#creating: boolean = false;
	#loading: boolean = false;
	#destroyed: boolean = false;
	#generation: number = 0;
	#dialog: Dialog | null = null;

	constructor(item: CatalogItem, options: CatalogPopupItemCreateChatActionOptions = {})
	{
		this.#item = item;
		this.#onChatOpen = options.onChatOpen ?? null;
		this.#onItemChanged = options.onItemChanged ?? null;
	}

	canCreateChat(): boolean
	{
		return this.#item.appChatCreatable === true;
	}

	getMenuItem(): ?CatalogPopupItemCreateChatMenuItem
	{
		if (!this.canCreateChat())
		{
			return null;
		}

		return {
			title: Loc.getMessage('VIBECODECONNECTOR_CATALOG_MENU_CREATE_APP_CHAT'),
			onClick: () => {
				void this.#confirmCreate();
			},
			dataset: { testid: 'vibecode-catalog-item-create-chat' },
		};
	}

	destroy(): void
	{
		this.#destroyed = true;
		this.#generation += 1;
		this.#dialog?.hide();
		this.#dialog = null;
	}

	async #confirmCreate(): Promise<void>
	{
		if (this.#destroyed || this.#creating || this.#loading || this.#dialog !== null || !this.canCreateChat())
		{
			return;
		}

		this.#loading = true;
		const generation = ++this.#generation;
		let share = null;
		try
		{
			share = await catalogShareApi.getShare(this.#item.id);
		}
		catch
		{
			share = null;
		}
		finally
		{
			this.#loading = false;
		}

		if (this.#destroyed || generation !== this.#generation || !this.canCreateChat())
		{
			return;
		}

		this.#showConfirmation(share);
	}

	#getWarning(share: CatalogShareState | null): string
	{
		let messageId = 'VIBECODECONNECTOR_CATALOG_CREATE_CHAT_DIALOG_NEUTRAL_TEXT';
		if (
			share !== null && Type.isArray(share?.users) && Type.isArray(share?.departments)
			&& Object.values(Audience).includes(share.audience)
		)
		{
			messageId = isPortalOrWiderAudience(share.audience) && share.portalAutoAddEnabled !== true
				? 'VIBECODECONNECTOR_CATALOG_CREATE_CHAT_DIALOG_PORTAL_SELF_JOIN_TEXT'
				: 'VIBECODECONNECTOR_CATALOG_CREATE_CHAT_DIALOG_TEXT';
		}

		return Loc.getMessage(messageId) ?? Loc.getMessage('VIBECODECONNECTOR_CATALOG_CREATE_CHAT_DIALOG_TITLE');
	}

	#showConfirmation(share: CatalogShareState | null): void
	{
		const content = Tag.render`
			<div class="vibecode-catalog__delete-dialog ui-text --sm" data-testid="vibecode-catalog-create-chat-dialog">
				${this.#getWarning(share)}
			</div>
		`;

		const cancelButton = new Button({
			text: Loc.getMessage('VIBECODECONNECTOR_CATALOG_CREATE_CHAT_DIALOG_CANCEL'),
			size: ButtonSize.MEDIUM,
			style: AirButtonStyle.OUTLINE,
			useAirDesign: true,
			dataset: { testid: 'vibecode-catalog-create-chat-dialog-cancel' },
			onclick: () => {
				if (this.#dialog === dialog)
				{
					this.#dialog = null;
				}
				dialog.hide();
			},
		});

		const confirmButton = new Button({
			text: Loc.getMessage('VIBECODECONNECTOR_CATALOG_CREATE_CHAT_DIALOG_CONFIRM'),
			size: ButtonSize.MEDIUM,
			style: AirButtonStyle.FILLED,
			useAirDesign: true,
			dataset: { testid: 'vibecode-catalog-create-chat-dialog-confirm' },
			onclick: () => {
				if (this.#destroyed || this.#dialog !== dialog)
				{
					return;
				}

				this.#dialog = null;
				dialog.hide();
				void this.#createChat();
			},
		});

		const dialog = new Dialog({
			title: Loc.getMessage('VIBECODECONNECTOR_CATALOG_CREATE_CHAT_DIALOG_TITLE'),
			content,
			width: 400,
			hasOverlay: true,
			rightButtons: [cancelButton, confirmButton],
			events: {
				onAfterHide: () => {
					if (this.#dialog === dialog)
					{
						this.#dialog = null;
					}
				},
			},
		});

		this.#dialog = dialog;
		dialog.show();
	}

	async #createChat(): Promise<void>
	{
		if (this.#creating)
		{
			return;
		}

		this.#creating = true;

		try
		{
			const response = await ajax.runAction(CREATE_CHAT_ACTION, { data: { catalogItemId: this.#item.id } });
			const chatId = Text.toInteger(response?.data?.chatId);

			if (response?.data?.ok !== true || chatId <= 0)
			{
				this.#notifyUnavailable();

				return;
			}

			this.#onItemChanged?.({ appChatId: chatId, appChatAccessible: true, appChatCreatable: false });

			const opened = await openCatalogChat(chatId);

			if (!opened)
			{
				this.#notifyUnavailable();

				return;
			}

			this.#onChatOpen?.();
		}
		catch (error)
		{
			this.#notifyUnavailable();
			console.error('[vibecodeconnector.catalog] failed to create the app chat', this.#item.id, error);
		}
		finally
		{
			this.#creating = false;
		}
	}

	#notifyUnavailable(): void
	{
		NotificationCenter.notify({
			content: Loc.getMessage('VIBECODECONNECTOR_CATALOG_APP_CHAT_UNAVAILABLE'),
		});
	}
}

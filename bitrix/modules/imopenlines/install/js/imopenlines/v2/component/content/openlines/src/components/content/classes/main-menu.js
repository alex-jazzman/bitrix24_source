import { Loc } from 'main.core';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { type MenuItemOptions, type MenuSectionOptions } from 'ui.system.menu';

import { Messenger } from 'im.public';
import { Core } from 'im.v2.application.core';
import { MainMenu } from 'im.v2.component.sidebar';
import { Notifier } from 'im.v2.lib.notifier';
import { type ImModelChat } from 'im.v2.model';

import { StatusGroup } from 'imopenlines.v2.const';
import { QueueType } from 'imopenlines.v2.lib.queue';
import { type ImolModelCrm, type ImolModelSession } from 'imopenlines.v2.model';
import { CrmService, InterceptService, PinService } from 'imopenlines.v2.provider.service';
import { QuickReplyManager } from 'imopenlines.v2.lib.quick-reply';

import { SessionCloseGuard } from './session-close-guard';

import './css/main-menu.css';

const MenuSectionCode = {
	spam: 'spam',
};

export class OpenLinesMainMenu extends MainMenu
{
	getMenuItems(): MenuItemOptions[]
	{
		return [
			this.getPinItem(),
			this.getInterceptItem(),
			this.getSaveToCrmItem(),
			this.getOpenLeadItem(),
			this.getOpenContactItem(),
			this.getOpenCompanyItem(),
			this.getOpenDealItem(),
			this.getHistoryItem(),
			...this.groupItems([this.getMarkSpamItem()], MenuSectionCode.spam),
		];
	}

	getMenuGroups(): MenuSectionOptions[]
	{
		return [
			{ code: MenuSectionCode.spam },
		];
	}

	getMenuClassName(): string
	{
		return 'openlines-sidebar-menu';
	}

	getPinItem(): ?MenuItemOptions
	{
		const session = this.#getSession();
		if (!session || session.isClosed || session.status === StatusGroup.new)
		{
			return null;
		}

		if (!this.#isOwner())
		{
			return null;
		}

		const isPinned = session.pinned;

		return {
			title: isPinned
				? Loc.getMessage('IMOL_SIDEBAR_MENU_UNPIN')
				: Loc.getMessage('IMOL_SIDEBAR_MENU_PIN'),
			icon: isPinned ? OutlineIcons.UNPIN : OutlineIcons.PIN,
			onClick: () => {
				const pinService = new PinService();
				if (isPinned)
				{
					void pinService.unpinChat(this.context.dialogId);
				}
				else
				{
					void pinService.pinChat(this.context.dialogId);
				}
			},
		};
	}

	getInterceptItem(): ?MenuItemOptions
	{
		const session = this.#getSession();
		if (!session || session.isClosed)
		{
			return null;
		}

		if (!this.#hasAnotherOwner())
		{
			return null;
		}

		return {
			title: Loc.getMessage('IMOL_SIDEBAR_MENU_INTERCEPT'),
			icon: OutlineIcons.ADD_PERSON,
			onClick: () => {
				void (new InterceptService()).interceptDialog(this.context.dialogId).then(() => {
					QuickReplyManager.getInstance().resetCache(this.context.dialogId);
				});
			},
		};
	}

	getSaveToCrmItem(): ?MenuItemOptions
	{
		if (!this.#isOwner())
		{
			return null;
		}

		const crm = this.#getCrm();
		if (!crm || crm.crmEnabled)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IMOL_SIDEBAR_MENU_SAVE_CRM'),
			icon: OutlineIcons.CRM,
			onClick: () => {
				void (new CrmService()).saveToCrm(this.context.dialogId);
			},
		};
	}

	getOpenLeadItem(): ?MenuItemOptions
	{
		const leadId = this.#getCrm()?.leadId;
		if (!leadId)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IMOL_SIDEBAR_MENU_OPEN_LEAD'),
			icon: OutlineIcons.LEAD,
			onClick: () => {
				BX.SidePanel.Instance.open(`/crm/lead/details/${leadId}/`);
			},
		};
	}

	getOpenContactItem(): ?MenuItemOptions
	{
		const contactId = this.#getCrm()?.contactId;
		if (!contactId)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IMOL_SIDEBAR_MENU_OPEN_CONTACT'),
			icon: OutlineIcons.PERSON,
			onClick: () => {
				BX.SidePanel.Instance.open(`/crm/contact/details/${contactId}/`);
			},
		};
	}

	getOpenCompanyItem(): ?MenuItemOptions
	{
		const companyId = this.#getCrm()?.companyId;
		if (!companyId)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IMOL_SIDEBAR_MENU_OPEN_COMPANY'),
			icon: OutlineIcons.COMPANY,
			onClick: () => {
				BX.SidePanel.Instance.open(`/crm/company/details/${companyId}/`);
			},
		};
	}

	getOpenDealItem(): ?MenuItemOptions
	{
		const dealId = this.#getCrm()?.dealId;
		if (!dealId)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IMOL_SIDEBAR_MENU_OPEN_DEAL'),
			icon: OutlineIcons.HANDSHAKE,
			onClick: () => {
				BX.SidePanel.Instance.open(`/crm/deal/details/${dealId}/`);
			},
		};
	}

	getHistoryItem(): ?MenuItemOptions
	{
		const session = this.#getSession();
		if (!session || !session.id)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IMOL_SIDEBAR_MENU_HISTORY'),
			icon: OutlineIcons.CLOCK_BACK,
			onClick: () => {
				void Messenger.openLinesHistory(`imol|${session.id}`);
			},
		};
	}

	getMarkSpamItem(): ?MenuItemOptions
	{
		const session = this.#getSession();
		if (!session || session.isClosed)
		{
			return null;
		}

		const isOperator = Core.getUserId() === session.operatorId;
		const isNewSession = session.status === StatusGroup.new;
		const isQueueOpenToAll = this.#getQueueType(session.queueId) === QueueType.all;

		const isOperatorOrSessionIsNew = isOperator || isNewSession;
		if (!isOperatorOrSessionIsNew)
		{
			return null;
		}

		const isOperatorOrQueueOpenToAll = isOperator || isQueueOpenToAll;
		if (!isOperatorOrQueueOpenToAll)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IMOL_SIDEBAR_MENU_SPAM'),
			icon: OutlineIcons.ALERT_ACCENT,
			onClick: () => {
				// the menu closes right after this handler, so the confirmation is raised afterwards
				// and gets the menu bind element as the focus target: the clicked item is gone by then
				const initiator = this.target;

				queueMicrotask(() => {
					void (new SessionCloseGuard()).markSpamChat(this.context.dialogId, initiator)
						.catch(() => Notifier.onDefaultError());
				});
			},
		};
	}

	#isOwner(): boolean
	{
		return Core.getStore().getters['openLines/sessions/isOwner'](this.context.dialogId);
	}

	#hasAnotherOwner(): boolean
	{
		const userId = Core.getUserId();
		const dialog: ImModelChat = Core.getStore().getters['chats/get'](this.context.dialogId, true);
		const ownerId = dialog?.ownerId ?? 0;

		if (ownerId > 0 && ownerId !== userId)
		{
			return true;
		}

		// The dialog is held by a chat-bot (no human owner) — allow taking it over from the bot.
		const session = this.#getSession();

		return Boolean(session?.operatorIsBot) && session.operatorId > 0 && session.operatorId !== userId;
	}

	#getCrm(): ?ImolModelCrm
	{
		return Core.getStore().getters['openLines/crm/getByDialogId'](this.context.dialogId, true);
	}

	#getSession(): ?ImolModelSession
	{
		const dialog = Core.getStore().getters['chats/get'](this.context.dialogId, true);

		return Core.getStore().getters['openLines/sessions/getByChatId'](dialog.chatId, true);
	}

	#getQueueType(queueId: number): ?string
	{
		return Core.getStore().getters['openLines/queue/getById'](queueId, true)?.type ?? null;
	}
}

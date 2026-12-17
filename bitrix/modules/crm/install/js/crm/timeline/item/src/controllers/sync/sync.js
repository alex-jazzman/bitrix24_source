import { ajax as Ajax, Loc, Runtime, Text, Type } from 'main.core';
import { UI } from 'ui.notification';
import { Menu, type MenuItemOptions } from 'ui.system.menu';

import { Router } from 'crm.router';

import type ConfigurableItem from '../../configurable-item';
import { Base } from '../base';
import { buildCallsLoadingItems, buildCallsMenuItems, type SyncCallsResponse } from './calls-menu-items';
import { SyncGuestLink, SyncGuestLinkAction } from './guest-link-block';

type SyncActionParams = {
	action: string,
	actionType: string,
	actionData?: Object | null,
};

type GuestLink = {
	url: string,
	expiresAt: string | null,
};

type GuestLinkRequestOptions = {
	silent?: boolean,
};

export class Sync extends Base
{
	#menu: Menu | null = null;
	#isLoading: boolean = false;
	#callsGeneration: number = 0;
	#isStartingCall: boolean = false;
	#layoutGeneration: number = 0;
	#guestLink: GuestLink | null = null;
	#guestLinkGeneration: number = 0;
	#guestLinkRequest: Promise<GuestLink | null> | null = null;

	static isItemSupported(item: ConfigurableItem): boolean
	{
		return item.getType() === 'Activity:Sync';
	}

	getContentBlockComponents(item: ConfigurableItem): Object
	{
		return { SyncGuestLink };
	}

	onItemAction(item: ConfigurableItem, actionParams: SyncActionParams): void
	{
		const { action, actionType, actionData } = actionParams;
		if (actionType !== 'jsEvent' || !Type.isPlainObject(actionData))
		{
			return;
		}

		switch (action)
		{
			case 'Activity:Sync:OpenChat':
				this.#openChat(actionData.dialogId);
				break;
			case 'Activity:Sync:StartCall':
				this.#startCall(actionData.dialogId, Text.toInteger(actionData.invitePeriod));
				break;
			case 'Activity:Sync:ShowCalls':
				this.#showCalls(item, Text.toInteger(actionData.activityId), actionData.dialogId);
				break;
			case SyncGuestLinkAction.GET:
				void this.#requestGuestLink(item, Text.toInteger(actionData.activityId));
				break;
			case SyncGuestLinkAction.COPY:
				this.#copyGuestLink(item, Text.toInteger(actionData.activityId));
				break;
			default:
				break;
		}
	}

	onAfterItemLayout(item: ConfigurableItem, options): void
	{
		super.onAfterItemLayout(item, options);

		this.#loadGuestLink(item);
	}

	onAfterItemRefreshLayout(item: ConfigurableItem): void
	{
		super.onAfterItemRefreshLayout(item);

		this.#resetGuestLink();
		this.#getGuestLinkBlock(item)?.reset();
		this.#loadGuestLink(item);
		this.#resetCalls();
	}

	onBeforeItemClearLayout(item: ConfigurableItem): void
	{
		super.onBeforeItemClearLayout(item);

		this.#menu?.destroy();
		this.#menu = null;
		this.#isLoading = false;
		this.#isStartingCall = false;
		this.#layoutGeneration++;
		this.#resetGuestLink();
		this.#resetCalls();
	}

	#resetCalls(): void
	{
		this.#callsGeneration++;
	}

	#resetGuestLink(): void
	{
		this.#guestLink = null;
		this.#guestLinkRequest = null;
		this.#guestLinkGeneration++;
	}

	// The block is drawn for the author of an open Sync only: the card shows the link at once, as a Zoom card does.
	// A failure is not told here: the block offers the get action, and a click on it tells the error.
	#loadGuestLink(item: ConfigurableItem): void
	{
		const block = this.#getGuestLinkBlock(item);
		if (block)
		{
			void this.#requestGuestLink(item, Text.toInteger(block.activityId), { silent: true });
		}
	}

	#getGuestLinkBlock(item: ConfigurableItem): ?Object
	{
		return item.getLayoutContentBlockById('syncGroupOfBlocks')?.getBlockById('guestLink') ?? null;
	}

	#copyGuestLink(item: ConfigurableItem, activityId: number): void
	{
		if (activityId <= 0)
		{
			return;
		}

		if (this.#guestLink)
		{
			if (this.#isGuestLinkActive(this.#guestLink))
			{
				// Copied right in the click: the browser lets a page write to the clipboard only then.
				this.#copyToClipboard(item, this.#guestLink);
			}
			else
			{
				this.#guestLink = null;
				this.#getGuestLinkBlock(item)?.showExpired();
			}

			return;
		}

		void this.#requestGuestLink(item, activityId).then((guestLink: GuestLink | null) => {
			if (guestLink)
			{
				this.#copyToClipboard(item, guestLink);
			}
		});
	}

	#requestGuestLink(
		item: ConfigurableItem,
		activityId: number,
		options: GuestLinkRequestOptions = {},
	): Promise<GuestLink | null>
	{
		if (activityId <= 0)
		{
			return Promise.resolve(null);
		}

		if (this.#guestLinkRequest)
		{
			return this.#guestLinkRequest;
		}

		const generation = this.#guestLinkGeneration;
		this.#getGuestLinkBlock(item)?.setLoading(true);

		this.#guestLinkRequest = Ajax.runAction('crm.activity.sync.getGuestLink', { data: { activityId } }).then(
			(response: { data: { url: string, expiresAt: string | null } }): GuestLink | null => {
				if (generation !== this.#guestLinkGeneration)
				{
					return null;
				}

				this.#guestLinkRequest = null;
				const url = response?.data?.url;
				if (!Type.isStringFilled(url))
				{
					this.#getGuestLinkBlock(item)?.setLoading(false);

					return null;
				}

				const expiresAt = response.data.expiresAt;
				this.#guestLink = { url, expiresAt: Type.isStringFilled(expiresAt) ? expiresAt : null };
				this.#getGuestLinkBlock(item)?.showLink(this.#guestLink.url, this.#guestLink.expiresAt);

				return this.#guestLink;
			},
			(response: { errors: Array<{ message: string }> }): null => {
				if (generation !== this.#guestLinkGeneration)
				{
					return null;
				}

				this.#guestLinkRequest = null;
				this.#getGuestLinkBlock(item)?.setLoading(false);
				if (options.silent !== true)
				{
					UI.Notification.Center.notify({
						content: Text.encode(response?.errors?.[0]?.message ?? ''),
						autoHideDelay: 5000,
					});
				}

				return null;
			},
		);

		return this.#guestLinkRequest;
	}

	#isGuestLinkActive(guestLink: GuestLink): boolean
	{
		return guestLink.expiresAt === null || Date.now() < Date.parse(guestLink.expiresAt);
	}

	#copyToClipboard(item: ConfigurableItem, guestLink: GuestLink): void
	{
		if (BX.clipboard.copy(guestLink.url))
		{
			const copiedText = this.#getGuestLinkBlock(item)?.getCopiedText(guestLink.expiresAt) ?? '';
			UI.Notification.Center.notify({
				content: Type.isStringFilled(copiedText)
					? Text.encode(copiedText)
					: Loc.getMessage('CRM_COMMON_ACTION_COPY_TO_CLIPBOARD_SUCCESS'),
				autoHideDelay: 2000,
			});

			return;
		}

		UI.Notification.Center.notify({
			content: Text.encode(this.#getGuestLinkBlock(item)?.copyErrorText ?? ''),
			autoHideDelay: 5000,
		});
	}

	#openChat(dialogId: string): void
	{
		if (!Type.isStringFilled(dialogId))
		{
			return;
		}

		Runtime.loadExtension('im.public.iframe').then((exports: Object) => {
			exports.Messenger.openChat(dialogId);
		}).catch((exception) => {
			console.error('Error loading "im.public.iframe":', exception);
		});
	}

	#startCall(dialogId: string, invitePeriod: number): void
	{
		if (!Type.isStringFilled(dialogId) || this.#isStartingCall)
		{
			return;
		}

		this.#isStartingCall = true;
		const layoutGeneration = this.#layoutGeneration;

		Runtime.loadExtension('im.public.iframe')
			.then((exports: Object): ?Promise => {
				if (layoutGeneration !== this.#layoutGeneration)
				{
					return null;
				}

				return exports.Messenger.startVideoCall(dialogId, true, { invitePeriod });
			})
			.then(() => {
				if (layoutGeneration === this.#layoutGeneration)
				{
					this.#isStartingCall = false;
				}
			})
			.catch((exception) => {
				if (layoutGeneration !== this.#layoutGeneration)
				{
					return;
				}

				this.#isStartingCall = false;
				console.error('Error starting a call of the sync:', exception);
				UI.Notification.Center.notify({
					content: Loc.getMessage('CRM_COMMON_ERROR_GENERAL'),
					autoHideDelay: 5000,
				});
			})
		;
	}

	#showCalls(item: ConfigurableItem, activityId: number, dialogId: string): void
	{
		if (activityId <= 0 || this.#isLoading)
		{
			return;
		}

		const menu = this.#openCallsMenu(item, activityId, buildCallsLoadingItems());
		this.#isLoading = true;
		const layoutGeneration = this.#layoutGeneration;
		const callsGeneration = this.#callsGeneration;

		// eslint-disable-next-line promise/catch-or-return
		Ajax.runAction('crm.activity.sync.listCalls', { data: { activityId } }).then(
			(response: { data: SyncCallsResponse }) => {
				if (layoutGeneration !== this.#layoutGeneration)
				{
					return;
				}

				this.#isLoading = false;
				if (callsGeneration !== this.#callsGeneration)
				{
					return;
				}

				if (menu && menu === this.#menu && menu.getPopup()?.isShown())
				{
					menu.updateItems(this.#buildCallsItems(response.data, dialogId));
					// The card may have changed under the open menu meanwhile, as the guest link came.
					menu.adjustPositionTree();
				}
			},
			(response: { errors: Array<{ message: string }> }) => {
				if (layoutGeneration !== this.#layoutGeneration)
				{
					return;
				}

				this.#isLoading = false;
				if (callsGeneration !== this.#callsGeneration)
				{
					return;
				}

				if (menu && menu === this.#menu)
				{
					this.#menu.destroy();
					this.#menu = null;
				}

				UI.Notification.Center.notify({
					content: Text.encode(response?.errors?.[0]?.message ?? ''),
					autoHideDelay: 5000,
				});
			},
		);
	}

	#openCallsMenu(item: ConfigurableItem, activityId: number, items: MenuItemOptions[]): ?Menu
	{
		const container = item.getLayoutContentBlockById('callsActionBar')?.getContainer();
		const bindElement = container?.querySelector('.crm-timeline__action-bar-item .ui-chip');
		if (!bindElement)
		{
			return null;
		}

		this.#menu?.destroy();
		this.#menu = new Menu({
			id: `crm-timeline-activity-sync-calls-${activityId}-${Text.getRandom()}`,
			bindElement,
			autoHide: true,
			items,
		});
		this.#menu.show();

		return this.#menu;
	}

	#buildCallsItems(data: SyncCallsResponse, dialogId: string): MenuItemOptions[]
	{
		return buildCallsMenuItems(data, {
			openCall: (detailUrl: string): void => {
				void Router.openSlider(detailUrl);
				this.#menu?.close();
			},
			openChat: (): void => this.#openChat(dialogId),
		});
	}
}

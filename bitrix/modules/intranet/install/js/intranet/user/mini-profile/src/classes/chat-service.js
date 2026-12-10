import { Type } from 'main.core';
import { EventEmitter } from 'main.core.events';

const MINI_PROFILE_CLOSE_EVENT = 'Intranet.User.MiniProfile:close';
const ONLINE_DIALOG_URL = '/online/?IM_DIALOG=';

export class ChatService
{
	static openMessenger(userId: number, openInNewTab: boolean = false): void
	{
		const messenger = top.BX.Messenger?.Public;
		if (openInNewTab && messenger?.v2enabled === true)
		{
			window.open(`${ONLINE_DIALOG_URL}${encodeURIComponent(String(userId))}`, '_blank');
			EventEmitter.emit(MINI_PROFILE_CLOSE_EVENT);

			return;
		}

		messenger?.openChat(String(userId));
	}

	static call(userId: number, withVideo: boolean): void
	{
		top.BX.Messenger.Public?.startVideoCall(String(userId), withVideo);
	}

	static isMessengerAvailable(): boolean
	{
		return Boolean(top.BX.Messenger.Public);
	}

	// a messenger older than the menu item has no such method: then there is no item
	static isSyncCallMenuItemEnabled(): boolean
	{
		const messenger = top.BX.Messenger?.Public;
		if (!Type.isFunction(messenger?.isSyncCallMenuItemEnabled))
		{
			return false;
		}

		return messenger.isSyncCallMenuItemEnabled('user', { withoutCurrentCall: true }) === true;
	}

	static startSyncUserCall(userId: number): void
	{
		const messenger = top.BX.Messenger?.Public;
		if (Type.isFunction(messenger?.startSyncUserCall))
		{
			messenger.startSyncUserCall(userId);
		}
	}
}

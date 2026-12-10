import { Type } from 'main.core';

import { type GuestLinkCheck } from '../service/solo-call-start';

type GuestManagerClass = {
	getInstance(): { isGuestLinkAvailable(dialogId: string): boolean },
};

/**
 * im.v2.lib.guest is absent in im versions before the guest link, and the bundle then reads
 * the imported class as undefined. Such a messenger has no guest link, so the check says no.
 */
export function createGuestLinkCheck(guestManager?: GuestManagerClass): GuestLinkCheck
{
	return {
		isGuestLinkAvailable: (dialogId: string): boolean => {
			if (!Type.isFunction(guestManager?.getInstance))
			{
				return false;
			}

			try
			{
				return guestManager.getInstance().isGuestLinkAvailable(dialogId) === true;
			}
			catch
			{
				return false;
			}
		},
	};
}

import { Reflection, Type } from 'main.core';

import { Logger } from 'call.adapter.logger';
import { type UserProfileOpener } from 'call.component.view.sync-calls-page';

// The port of the profile satisfied by the slider of the portal. The address is put together out of a
// number and nothing else, so no answer of the server can send the reader anywhere. The address keeps a
// name a real link: a press with a modifier stays with the browser, the plain one goes to the slider.

const LOG_PREFIX = 'SyncCallsPage: user profile';

const PROFILE_PATH = '/company/personal/user/';

// the options the calendar opens the same card with
const SLIDER_OPTIONS: Record<string, unknown> = {
	loader: 'intranet:profile',
	cacheable: false,
	allowChangeHistory: true,
	contentClassName: 'bitrix24-profile-slider-content',
	width: 1100,
};

type SidePanelInstance = {
	open: (url: string, options: Record<string, unknown>) => void;
};

export type ImUserProfileOpenerOptions = {
	// the unit suite hands a double in; the slider is a global of the portal otherwise
	openSlider?: (url: string, options: Record<string, unknown>) => void;
};

function isProfileOwner(userId: number): boolean
{
	return Number.isInteger(userId) && userId > 0;
}

function openInSidePanel(url: string, options: Record<string, unknown>): void
{
	const sidePanel = Reflection.getClass('BX.SidePanel.Instance') as unknown as SidePanelInstance | null;

	if (!Type.isFunction(sidePanel?.open))
	{
		Logger.error(`${LOG_PREFIX}: the slider of the portal is not there`);

		return;
	}

	sidePanel.open(url, options);
}

export function createImUserProfileOpener(options: ImUserProfileOpenerOptions = {}): UserProfileOpener
{
	const openSlider = options.openSlider ?? openInSidePanel;

	// no address for an identifier that is no positive whole number: the layer draws such a name as text
	const linkOf = (userId: number): string => {
		return isProfileOwner(userId) ? `${PROFILE_PATH}${userId}/` : '';
	};

	return {
		linkOf,
		open: (userId: number): void => {
			const url = linkOf(userId);

			if (url !== '')
			{
				openSlider(url, SLIDER_OPTIONS);
			}
		},
	};
}

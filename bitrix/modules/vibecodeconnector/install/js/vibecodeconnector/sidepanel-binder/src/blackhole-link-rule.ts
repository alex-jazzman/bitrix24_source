import { Extension, Page } from 'main.core';
import { type LinkOptions, type RuleOptions } from 'main.sidepanel';

import { isOpenAppInIframeEnabled, SELF_EXTENSION } from './app-page-rule';
import { openAppSliderByUrl } from './open-app-slider';

export function createBlackholeLinkRules(): RuleOptions[]
{
	const domains: string[] = Extension.getSettings(SELF_EXTENSION).get('blackholeDomains', []);
	if (domains.length === 0)
	{
		return [];
	}

	const hosts = domains.map((domain) => domain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');

	return [{
		condition: [new RegExp(`^https?://app-[^./?#]+\\.(?:[\\w-]+\\.)*(?:${hosts})/?(?:[?#]|$)`, 'i')],
		allowCrossDomain: true,
		handler: (event: MouseEvent, link: LinkOptions): boolean => {
			if (!isOpenAppInIframeEnabled() || new URL(link.url).host === window.location.host)
			{
				return false;
			}

			event.preventDefault();
			void openAppSliderByUrl(link.url).then((opened) => opened || Page.redirect(link.url));

			return true;
		},
	}];
}

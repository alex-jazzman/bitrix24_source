import { Loc, Type } from 'main.core';
import {
	SidePanel,
	type LinkOptions,
	type MinimizeOptions,
	type RuleOptions,
	type SliderEvent,
} from 'main.sidepanel';

export const ReadSkeletonUrl = '/bitrix/components/bitrix/mail.client/templates/.default/read-skeleton.html?v=4';
export const MessageSliderWidth = 1080;

function getSiteDir(): string
{
	return `/${String(Loc.getMessage('SITE_DIR') ?? '/').replaceAll(/[$()*+.?[\\\]^{|}]/g, '\\$&')}/`
		.replaceAll(/\/+/g, '/')
	;
}

// the slider draws its skeleton at every opening, and a slider kept in the background comes back with the letter drawn
function closeLoaderOfLoadedSlider(event: SliderEvent): void
{
	const slider = event.getSlider();
	if (slider?.isLoaded())
	{
		setTimeout(() => slider.closeLoader(), 0);
	}
}

export function getMessageRule(): RuleOptions
{
	return {
		condition: [new RegExp(`(?<url>${getSiteDir()}mail/message/(?<id>\\d+))`)],
		options: {
			width: MessageSliderWidth,
			skeleton: ReadSkeletonUrl,
			events: {
				onOpenStart: closeLoaderOfLoadedSlider,
			},
		},
		minimizeOptions: (link: LinkOptions): MinimizeOptions => ({
			entityType: 'mail:message',
			entityId: link.matches?.groups?.id ?? '',
			entityName: Loc.getMessage('MAIL_SIDEPANEL_BINDINGS_MESSAGE') ?? '',
			url: link.matches?.groups?.url ?? link.url,
		}),
	};
}

/**
 * A letter opens in a slider from any page of the portal, and intranet binds the loader of the legacy form to its
 * address. This extension rides the intranet bindings as their dependency, so its rule is bound ahead of theirs,
 * and the slider takes the first rule that matches: the skeleton of the reading form stands in place of that
 * loader. Sliders belong to the top window, so a page inside a slider binds nothing.
 */
export function bindMessageRule(): boolean
{
	const isSliderIframe = window !== window.top
		&& (window.location.search.includes('IFRAME=') || window.location.search.includes('IFRAME%3D'));
	if (isSliderIframe || !Type.isObject(SidePanel.Instance))
	{
		return false;
	}

	SidePanel.Instance.bindAnchors({ rules: [getMessageRule()] });

	return true;
}

bindMessageRule();

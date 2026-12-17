import { Dom, Loc, Type } from 'main.core';
import { Tour } from '../tour/tour';

export type AhaOptions = {
	id: string,
	target: HTMLElement | (() => HTMLElement | null),
	canShow: () => boolean,
	onFirstShow?: () => void,
	onFinish?: () => void,
	onAction: () => void,
};

export class Aha extends Tour
{
	constructor(options: AhaOptions)
	{
		super({
			...options,
			steps: [{
				target: options.target,
				title: Loc.getMessage('CRM_DUPLICATE_SEARCH_ONBOARDING_AHA_TITLE') ?? '',
				text: Loc.getMessage('CRM_DUPLICATE_SEARCH_ONBOARDING_AHA_TEXT') ?? '',
				events: {
					onShow: (event) => {
						const guide = event?.getData()?.guide;
						const popup = guide?.getPopup()?.getPopupContainer();
						if (!popup)
						{
							return;
						}

						let classList = 'crm-whats-new-slide-air';
						if (Type.isArrayFilled(guide.steps[0].buttons))
						{
							classList += ' --with-buttons';
						}

						Dom.addClass(popup, `${classList} crm-duplicate-search-onboarding-aha`);
					},
				},
			}],
			action: { text: Loc.getMessage('CRM_DUPLICATE_SEARCH_ONBOARDING_AHA_CTA') ?? '', run: options.onAction },
			overlay: false,
			onEvents: true,
		});
	}
}

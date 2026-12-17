import { Loc } from 'main.core';
import { SidePanel } from 'main.sidepanel';
import { COMPANY_USAGE_SLIDER_WIDTH } from '../const/company-slider';

export const COMPANY_USAGE_SOURCE_KEY = 'vibecodeconnector.ai-limits.usage-source';

export class OpenCompanyUsage
{
	open(windowId: string, opener: HTMLElement): boolean
	{
		if (!['day', 'week', 'month'].includes(windowId))
		{
			return false;
		}

		const manager = SidePanel.Instance;
		const parentWindow = opener.ownerDocument.defaultView ?? window;
		const parent = manager.getSliderByWindow(parentWindow);

		return manager.open(`/ai-limits/company/usage/${windowId}/`, {
			width: COMPANY_USAGE_SLIDER_WIDTH,
			cacheable: false,
			allowChangeHistory: false,
			autoFocus: true,
			data: { [COMPANY_USAGE_SOURCE_KEY]: 'company' },
			ariaLabel: Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_USAGE_TITLE_${windowId.toUpperCase()}`) ?? '',
			focusTrap: {
				looped: true,
				restoreFocus: () => {
					return opener.isConnected && (!parent || parent.isOpen()) && manager.getTopSlider() === parent
						? opener : null;
				},
			},
		});
	}
}

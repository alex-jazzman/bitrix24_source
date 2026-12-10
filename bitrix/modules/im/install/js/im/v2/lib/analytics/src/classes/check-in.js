import { sendData } from 'ui.analytics';

import { AnalyticsCategory, AnalyticsEvent, AnalyticsSection, AnalyticsTool } from '../const';

export class CheckIn
{
	onOpenCheckInPopup(): void
	{
		this.#onPopupOpen(AnalyticsSection.chat);
	}

	onOpenCheckInPopupFromTextarea(): void
	{
		this.#onPopupOpen(AnalyticsSection.chatTextarea);
	}

	#onPopupOpen(section: $Values<typeof AnalyticsSection>): void
	{
		sendData({
			event: AnalyticsEvent.popupOpen,
			tool: AnalyticsTool.checkin,
			category: AnalyticsCategory.shift,
			c_section: section,
		});
	}
}

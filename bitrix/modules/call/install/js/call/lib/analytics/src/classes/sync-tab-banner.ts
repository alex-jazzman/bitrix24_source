import {
	AnalyticsCategory,
	AnalyticsEvent,
	AnalyticsTool,
	AnalyticsType,
} from '../const';
import { sendCallAnalytics } from '../payload';

export class SyncTabBanner
{
	onBannerView(): void
	{
		this.#sendData(AnalyticsEvent.syncTabBannerView);
	}

	onButtonClick(): void
	{
		this.#sendData(AnalyticsEvent.syncTabBannerButtonClick);
	}

	#sendData(event: string): void
	{
		sendCallAnalytics({
			tool: AnalyticsTool.im,
			category: AnalyticsCategory.syncPopup,
			type: AnalyticsType.syncTabPromo,
			event,
		});
	}
}

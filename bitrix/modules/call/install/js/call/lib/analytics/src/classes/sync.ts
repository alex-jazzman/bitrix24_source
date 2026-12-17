import {
	AnalyticsCategory,
	AnalyticsEvent,
	AnalyticsSection,
	AnalyticsSubSection,
	AnalyticsType,
} from '../const';
import { sendCallAnalytics } from '../payload';
import { getCallTool } from '../utils';

export class Sync
{
	onOpenSection(): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.sync,
			event: AnalyticsEvent.openSection,
			type: AnalyticsType.sync,
		});
	}

	onStartCallClick(): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.sync,
			event: AnalyticsEvent.clickCallButton,
			type: AnalyticsType.video,
			c_section: AnalyticsSection.syncPage,
			c_sub_section: AnalyticsSubSection.mainButton,
		});
	}

	onJoinClick(): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.sync,
			event: AnalyticsEvent.clickJoin,
			type: AnalyticsType.video,
			c_section: AnalyticsSection.syncPage,
		});
	}

	onJoinCall(): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.sync,
			event: AnalyticsEvent.joinCall,
			type: AnalyticsType.video,
			c_section: AnalyticsSection.syncPage,
		});
	}

	onCreateEventClick(): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.sync,
			event: AnalyticsEvent.clickCreateEvent,
			c_section: AnalyticsSection.syncPage,
		});
	}

	onOpenSlotsClick(): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.sync,
			event: AnalyticsEvent.clickOpenSlots,
			c_section: AnalyticsSection.syncPage,
		});
	}

	onBookingClick(): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.sync,
			event: AnalyticsEvent.clickBooking,
			c_section: AnalyticsSection.syncPage,
		});
	}
}

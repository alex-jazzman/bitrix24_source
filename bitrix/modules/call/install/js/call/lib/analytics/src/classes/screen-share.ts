import { AnalyticsCategory, AnalyticsEvent, AnalyticsSection } from '../const';
import { buildPrefixedParam, sendCallAnalytics } from '../payload';
import { type BaseCallTypeParams } from '../types';
import { getCallTool } from '../utils';

export type ScreenShareStoppedParams = BaseCallTypeParams & {
	status: string;
	screenShareLength: number;
};

export class ScreenShare
{
	onScreenShareBtnClick({ callId, callType }: BaseCallTypeParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.clickScreenshare,
			type: callType,
			c_section: AnalyticsSection.callWindow,
			...buildPrefixedParam('p5', 'callId', callId),
		});
	}

	onScreenShareStarted({ callId, callType }: BaseCallTypeParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.startScreenshare,
			type: callType,
			c_section: AnalyticsSection.callWindow,
			...buildPrefixedParam('p5', 'callId', callId),
		});
	}

	onScreenShareStopped({ callId, callType, status, screenShareLength }: ScreenShareStoppedParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.finishScreenshare,
			type: callType,
			c_section: AnalyticsSection.callWindow,
			status,
			...buildPrefixedParam('p1', 'shareLength', screenShareLength),
			...buildPrefixedParam('p5', 'callId', callId),
		});
	}
}

import {
	AnalyticsCategory,
	AnalyticsElement,
	AnalyticsEvent,
	AnalyticsSection,
	type AnalyticsElementValue,
} from '../const';
import { buildPrefixedParam, sendCallAnalytics } from '../payload';
import { type BaseCallTypeParams } from '../types';
import { getCallTool, normalizeChatId } from '../utils';

export type InviteUserParams = BaseCallTypeParams & { chatId: string };

export type ToggleCameraParams = BaseCallTypeParams & { video: boolean };
export type ToggleMicrophoneParams = BaseCallTypeParams & {
	muted: boolean;
	source?: AnalyticsElementValue;
};
export type ClickUserParams = BaseCallTypeParams & { layout: string };

export class CallWindow
{
	onInviteUser(params: InviteUserParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.addUser,
			type: params.callType,
			c_section: AnalyticsSection.callWindow,
			...buildPrefixedParam('p4', 'chatId', normalizeChatId(params.chatId)),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onToggleCamera(params: ToggleCameraParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: params.video ? AnalyticsEvent.cameraOn : AnalyticsEvent.cameraOff,
			type: params.callType,
			c_section: AnalyticsSection.callWindow,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onToggleMicrophone(params: ToggleMicrophoneParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: params.muted ? AnalyticsEvent.micOff : AnalyticsEvent.micOn,
			type: params.callType,
			c_section: AnalyticsSection.callWindow,
			c_element: params.source ?? AnalyticsElement.micButton,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onClickUser(params: ClickUserParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.clickUserFrame,
			type: params.callType,
			c_section: AnalyticsSection.callWindow,
			c_sub_section: params.layout.toLowerCase(),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onFloorRequest(params: BaseCallTypeParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.handOn,
			type: params.callType,
			c_section: AnalyticsSection.callWindow,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onShowChat(params: BaseCallTypeParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.clickChat,
			type: params.callType,
			c_section: AnalyticsSection.callWindow,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onOpenCallSettings(params: BaseCallTypeParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.openSettings,
			type: params.callType,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}
}

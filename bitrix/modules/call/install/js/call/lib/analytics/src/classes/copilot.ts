import {
	AnalyticsCategory,
	AnalyticsEvent,
	AnalyticsSection,
	AnalyticsStatus,
	AnalyticsTool,
	AnalyticsType,
} from '../const';
import { buildPrefixedParam, sendCallAnalytics } from '../payload';
import { type BaseCallParams, type BaseCallTypeParams } from '../types';
import { getCallTool, toAnalyticsErrorStatus } from '../utils';

// a failure may carry no usable code, so the code alone cannot tell one from a success
type FailureParams = {
	isFailure: boolean;
	errorCode?: unknown;
};

type AIRecordStartParams = BaseCallTypeParams & FailureParams & {
	chatUserCount: number;
	isAutostart?: boolean;
	userCount?: number;
};

type AIRecordStatusChangedParams = BaseCallTypeParams & FailureParams & {
	isAIOn: boolean;
};

type OpenFollowUpTabParams = BaseCallParams & {
	tabName: string;
};

type AIRestrictionsPopupShowParams = BaseCallParams & {
	popupType: string;
};

type CopilotNotifyShowParams = BaseCallParams & {
	isCopilotActive: boolean;
};

export class Copilot
{
	#callAutoStartRecordSent: Array<string> = [];

	onAIRecordStart(params: AIRecordStartParams): void
	{
		if (params?.isAutostart && this.#callAutoStartRecordSent.includes(params.callId))
		{
			return;
		}

		this.#callAutoStartRecordSent.push(params.callId);

		sendCallAnalytics({
			tool: AnalyticsTool.ai,
			category: AnalyticsCategory.callsOperations,
			event: AnalyticsEvent.aiRecordStart,
			type: params.callType,
			c_section: AnalyticsSection.callFollowup,
			status: this.#getStatus(params),
			p1: params?.isAutostart ? 'launchType_auto' : 'launchType_manual',
			...buildPrefixedParam('p2', 'chatUserCount', params.chatUserCount),
			...this.#buildUserCountParam(params.userCount),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onAIRecordStatusChanged(params: AIRecordStatusChangedParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: params.isAIOn ? AnalyticsEvent.aiOn : AnalyticsEvent.aiOff,
			type: params.callType,
			status: this.#getStatus(params),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	#getStatus(params: FailureParams): string
	{
		return params.isFailure ? toAnalyticsErrorStatus(params.errorCode) : AnalyticsStatus.success;
	}

	// Zero stands for a count nobody took, so unlike other counts it leaves the field out.
	#buildUserCountParam(userCount?: number): { p3?: string }
	{
		return userCount ? buildPrefixedParam('p3', 'userCount', userCount) : {};
	}

	onOpenFollowUpTab(params: OpenFollowUpTabParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callFollowup,
			event: AnalyticsEvent.openTab,
			type: params.tabName,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onOpenFollowUpSlider(params: BaseCallParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callFollowup,
			event: AnalyticsEvent.openSlider,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onFollowUpCreateEventClick(params: BaseCallParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callFollowup,
			event: AnalyticsEvent.clickCreateEvent,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onFollowUpCreateTaskClick(params: BaseCallParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callFollowup,
			event: AnalyticsEvent.clickCreateTask,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onAIRestrictionsPopupShow(params: AIRestrictionsPopupShowParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.viewPopup,
			type: params.popupType,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onCopilotNotifyShow(params: CopilotNotifyShowParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.viewNotification,
			type: params.isCopilotActive ? AnalyticsType.aiOn : AnalyticsType.turnOnAi,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onAIRecordTimeCodeClick(params: BaseCallParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callFollowup,
			event: AnalyticsEvent.clickTimeCode,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onAIPlayRecord(params: BaseCallParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callFollowup,
			event: AnalyticsEvent.playRecord,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onClickAIOff(params: BaseCallTypeParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.clickAiOff,
			type: params.callType,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onSelectAIOff(params: BaseCallTypeParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.aiOff,
			type: params.callType,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onSelectAIDelete(params: BaseCallTypeParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callFollowup,
			event: AnalyticsEvent.delete,
			type: params.callType,
			c_section: AnalyticsSection.call,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}
}

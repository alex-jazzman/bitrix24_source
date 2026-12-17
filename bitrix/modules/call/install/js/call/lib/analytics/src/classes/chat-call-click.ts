import { ChatType } from 'im.v2.const';
import { getCollabId } from 'im.v2.lib.analytics';

import { CallTypes } from 'call.const';

import {
	AnalyticsCategory,
	AnalyticsElement,
	AnalyticsEvent,
	AnalyticsSection,
	AnalyticsSubSection,
	AnalyticsTool,
	AnalyticsType,
} from '../const';
import { buildOptionalParam, buildPrefixedParam, sendCallAnalytics } from '../payload';
import { type BaseCallParams } from '../types';
import { getCallTool } from '../utils';

type DialogData = {
	readonly type: string;
	readonly chatId?: number;
	readonly entityLink?: { readonly id: string | number };
};

export type ChatCallClickParams = { callType: string; dialog: DialogData };
export type ChatMessageCallClickParams = { dialog: DialogData };
export type ContextMenuCallClickParams = { callType: string; context: DialogData };

export type ConferenceClickParams = { chatId: string };

export class ChatCallClick
{
	onChatHeaderStartCallClick(params: ChatCallClickParams): void
	{
		this.#sendTaskCardCallClick(params.dialog, params.callType);

		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.messenger,
			event: AnalyticsEvent.clickCallButton,
			type: this.#getCallTypeParam(params.dialog.type),
			c_section: this.#getSectionParamByChatType(params.dialog.type),
			c_sub_section: AnalyticsSubSection.window,
			c_element: this.#getCallElementParam(params.callType),
			...this.#buildCollabParam(params.dialog),
			...buildPrefixedParam('p5', 'chatId', params.dialog.chatId),
		});
	}

	onContextMenuStartCallClick(params: ContextMenuCallClickParams): void
	{
		this.#sendTaskCardCallClick(params.context, params.callType);

		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.messenger,
			event: AnalyticsEvent.clickCallButton,
			type: this.#getCallTypeParam(params.context.type),
			c_section: this.#getSectionParamByChatType(params.context.type),
			c_sub_section: AnalyticsSubSection.contextMenu,
			c_element: this.#getCallElementParam(params.callType),
			...this.#buildCollabParam(params.context),
			...buildPrefixedParam('p5', 'chatId', params.context.chatId),
		});
	}

	#getCallElementParam(callType: string): string
	{
		return callType === CallTypes.video.id ? AnalyticsElement.videocall : AnalyticsElement.audiocall;
	}

	#getCallTypeParam(type: string): string
	{
		return type === ChatType.user ? AnalyticsType.private : AnalyticsType.group;
	}

	#buildCollabParam(dialogData: DialogData): { p4?: string }
	{
		const { type, chatId } = dialogData;
		const isCollab = type === ChatType.collab;
		const hasChatId = chatId !== undefined;
		if (!isCollab || !hasChatId)
		{
			return {};
		}

		return buildOptionalParam('p4', getCollabId(chatId));
	}

	#getSectionParamByChatType(chatType: string): string
	{
		const isTaskChat = chatType === ChatType.taskComments;
		if (!isTaskChat)
		{
			return AnalyticsSection.chatWindow;
		}

		return this.#isTaskCardSliderOpen() ? AnalyticsSection.taskCard : AnalyticsSection.taskChat;
	}

	#isTaskCardSliderOpen(): boolean
	{
		const topSlider = (BX as any).SidePanel?.Instance?.getTopSlider();

		return topSlider !== null && topSlider !== undefined && /\/tasks\/task\/view\/\d+\//.test(topSlider.getUrl());
	}

	#getTaskIdParam(dialogData: DialogData): string
	{
		const isTaskChat = dialogData?.type === ChatType.taskComments;
		if (!isTaskChat)
		{
			return '';
		}

		const taskId = Number.parseInt(String(dialogData?.entityLink?.id), 10);
		if (!Number.isInteger(taskId))
		{
			return 'taskId_0';
		}

		return `taskId_${taskId}`;
	}

	#sendTaskCardCallClick(dialogData: DialogData, callType: string): void
	{
		const isTaskChat = dialogData?.type === ChatType.taskComments;
		if (!isTaskChat)
		{
			return;
		}

		const taskIdParam = this.#getTaskIdParam(dialogData);
		if (!taskIdParam)
		{
			return;
		}

		sendCallAnalytics({
			tool: AnalyticsTool.task,
			category: AnalyticsCategory.chatOperations,
			event: AnalyticsEvent.clickCallButton,
			type: callType === CallTypes.audio.id ? AnalyticsType.audio : AnalyticsType.video,
			...this.#buildTaskClickPlaceParams(),
			p1: taskIdParam,
		});
	}

	#buildTaskClickPlaceParams(): { c_section?: string; c_sub_section?: string }
	{
		return this.#isTaskCardSliderOpen()
			? { c_sub_section: AnalyticsSubSection.taskCard }
			: { c_section: AnalyticsSection.chatTasks }
		;
	}

	onStartConferenceClick(params: ConferenceClickParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.clickStartConf,
			type: AnalyticsType.videoconf,
			c_section: AnalyticsSection.chatWindow,
			c_element: AnalyticsElement.startButton,
			...buildPrefixedParam('p5', 'chatId', params.chatId),
		});
	}

	onChatCreationMessageStartCallClick(params: ConferenceClickParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.messenger,
			event: AnalyticsEvent.clickCallButton,
			type: AnalyticsType.groupCall,
			c_section: AnalyticsSection.chatWindow,
			c_sub_section: AnalyticsSubSection.window,
			c_element: AnalyticsElement.initialBanner,
			...buildPrefixedParam('p5', 'chatId', params.chatId),
		});
	}

	onChatStartConferenceClick(params: ConferenceClickParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.clickStartConf,
			type: AnalyticsType.videoconf,
			c_section: AnalyticsSection.chatWindow,
			c_element: AnalyticsElement.initialBanner,
			...buildPrefixedParam('p5', 'chatId', params.chatId),
		});
	}

	onJoinConferenceClick(params: BaseCallParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.clickJoin,
			type: AnalyticsType.videoconf,
			c_section: AnalyticsSection.chatList,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onStartCallMessageClick(params: ChatMessageCallClickParams): void
	{
		this.#onCallMessageClick(params, AnalyticsElement.startMessage);
	}

	onFinishCallMessageClick(params: ChatMessageCallClickParams): void
	{
		this.#onCallMessageClick(params, AnalyticsElement.finishMessage);
	}

	#onCallMessageClick(params: ChatMessageCallClickParams, element: string): void
	{
		this.#sendTaskCardCallClick(params.dialog, CallTypes.video.id);

		sendCallAnalytics({
			tool: AnalyticsTool.im,
			category: AnalyticsCategory.messenger,
			event: AnalyticsEvent.clickCallButton,
			type: this.#getCallTypeParam(params.dialog.type),
			c_section: this.#getSectionParamByChatType(params.dialog.type),
			c_element: element,
			...this.#buildCollabParam(params.dialog),
			...buildPrefixedParam('p5', 'chatId', params.dialog.chatId),
		});
	}
}

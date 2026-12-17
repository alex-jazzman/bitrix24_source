import { AnalyticsCategory, AnalyticsEvent } from '../const';
import { buildPrefixedParam, sendCallAnalytics } from '../payload';
import { type BaseCallTypeParams } from '../types';
import { getCallTool } from '../utils';

export type DocumentWithTypeParams = BaseCallTypeParams & { type: string };

export class Documents
{
	onDocumentBtnClick(params: BaseCallTypeParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callDocs,
			event: AnalyticsEvent.click,
			...buildPrefixedParam('p4', 'callType', params.callType),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onDocumentCreate(params: DocumentWithTypeParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callDocs,
			event: AnalyticsEvent.create,
			type: params.type,
			...buildPrefixedParam('p4', 'callType', params.callType),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onDocumentClose(params: DocumentWithTypeParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callDocs,
			event: AnalyticsEvent.save,
			type: params.type,
			...buildPrefixedParam('p4', 'callType', params.callType),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onDocumentUpload(params: DocumentWithTypeParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callDocs,
			event: AnalyticsEvent.upload,
			type: params.type,
			...buildPrefixedParam('p4', 'callType', params.callType),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onLastResumeOpen(params: BaseCallTypeParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callDocs,
			event: AnalyticsEvent.openResume,
			...buildPrefixedParam('p4', 'callType', params.callType),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}
}

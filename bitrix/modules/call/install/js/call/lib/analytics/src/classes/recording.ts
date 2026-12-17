import {
	AnalyticsCategory,
	AnalyticsElement,
	AnalyticsEvent,
	AnalyticsSection,
	AnalyticsStatus,
	AnalyticsStorageType,
} from '../const';
import { buildPrefixedParam, sendCallAnalytics } from '../payload';
import { type BaseCallParams, type BaseCallTypeParams } from '../types';
import { buildErrorStatus, getCallTool } from '../utils';

type AnalyticsStorageTypeValue = typeof AnalyticsStorageType[keyof typeof AnalyticsStorageType];
type RecordWithErrorParams = BaseCallTypeParams & { errorCode?: string };
export type RecordStateParams = RecordWithErrorParams & { storageType?: AnalyticsStorageTypeValue };
export type RecordStartParams = RecordWithErrorParams & {
	recordType: string;
	storageType?: AnalyticsStorageTypeValue;
};
export type RecordStopParams = BaseCallTypeParams & {
	subSection?: string;
	element?: string;
	recordTime?: number;
	storageType?: AnalyticsStorageTypeValue;
};

export class Recording
{
	onRecordBtnClick(params: BaseCallTypeParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.clickRecord,
			type: params.callType,
			c_section: AnalyticsSection.callWindow,
			c_element: AnalyticsElement.recordButton,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onRecordStart(params: RecordStartParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.recordStart,
			type: params.callType,
			c_section: AnalyticsSection.callWindow,
			status: params.errorCode ? buildErrorStatus(params.errorCode) : AnalyticsStatus.success,
			...buildPrefixedParam('p1', 'recordType', params.recordType),
			...buildPrefixedParam('p3', 'recordType', params.storageType),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onRecordPaused(params: RecordStateParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.recordPaused,
			type: params.callType,
			c_section: AnalyticsSection.callWindow,
			status: params.errorCode ? buildErrorStatus(params.errorCode) : AnalyticsStatus.success,
			...buildPrefixedParam('p3', 'recordType', params.storageType),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onRecordResumed(params: RecordStateParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.recordResumed,
			type: params.callType,
			c_section: AnalyticsSection.callWindow,
			status: params.errorCode ? buildErrorStatus(params.errorCode) : AnalyticsStatus.success,
			...buildPrefixedParam('p3', 'recordType', params.storageType),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onRecordDelete(params: RecordStateParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.recordDelete,
			type: params.callType,
			status: params.errorCode ? buildErrorStatus(params.errorCode) : AnalyticsStatus.success,
			...buildPrefixedParam('p3', 'recordType', params.storageType),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onRecordStop(params: RecordStopParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.recordStop,
			type: params.callType,
			c_section: AnalyticsSection.callWindow,
			c_sub_section: params.subSection,
			c_element: params.element,
			...buildPrefixedParam('p1', 'recordLength', params?.recordTime),
			...buildPrefixedParam('p3', 'recordType', params.storageType),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onCloudRecordPopupShow(params: BaseCallParams & { popupType: string }): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callRecord,
			event: AnalyticsEvent.viewPopup,
			type: params.popupType,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}
}

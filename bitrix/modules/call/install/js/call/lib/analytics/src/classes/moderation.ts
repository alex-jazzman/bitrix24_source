import { AnalyticsCategory, AnalyticsEvent } from '../const';
import { buildPrefixedParam, sendCallAnalytics } from '../payload';
import { type BaseCallTypeParams } from '../types';
import { getCallTool } from '../utils';

export type StreamTypeParams = BaseCallTypeParams & { typeOfStream: 'mic' | 'cam' | 'screenshare' };
export type SettingTypeParams = BaseCallTypeParams & { typeOfSetting: 'mic' | 'cam' | 'screenshare' };

export class Moderation
{
	onCallSettingsChanged(params: SettingTypeParams): void
	{
		let event = '';

		switch (params.typeOfSetting)
		{
			case 'mic':
				event = AnalyticsEvent.restrictMic;
				break;
			case 'cam':
				event = AnalyticsEvent.restrictCamera;
				break;
			case 'screenshare':
				event = AnalyticsEvent.restrictScreenshare;
				break;
			default:
				break;
		}

		if (event)
		{
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event,
				type: params.callType,
				/* p1: params.settingEnabled, */
				...buildPrefixedParam('p5', 'callId', params.callId),
			});
		}
	}

	onTurnOffAllParticipansStream(params: StreamTypeParams): void
	{
		let event = '';

		switch (params.typeOfStream)
		{
			case 'mic':
				event = AnalyticsEvent.allMicOff;
				break;
			case 'cam':
				event = AnalyticsEvent.allCamerasOff;
				break;
			case 'screenshare':
				event = AnalyticsEvent.allScreenshareOff;
				break;
			default:
				break;
		}

		if (event)
		{
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event,
				type: params.callType,
				...buildPrefixedParam('p5', 'callId', params.callId),
			});
		}
	}

	onTurnOffParticipantStream(params: SettingTypeParams): void
	{
		let event = '';

		switch (params.typeOfSetting)
		{
			case 'mic':
				event = AnalyticsEvent.userMicOff;
				break;
			case 'cam':
				event = AnalyticsEvent.userCameraOff;
				break;
			case 'screenshare':
				event = AnalyticsEvent.userScreenshareOff;
				break;
			default:
				break;
		}

		if (event)
		{
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event,
				type: params.callType,
				...buildPrefixedParam('p5', 'callId', params.callId),
			});
		}
	}

	onAllowPermissionToSpeakResponse(params: BaseCallTypeParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.approveRequest,
			type: params.callType,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onDisallowPermissionToSpeakResponse(params: BaseCallTypeParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.denyRequest,
			type: params.callType,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}
}

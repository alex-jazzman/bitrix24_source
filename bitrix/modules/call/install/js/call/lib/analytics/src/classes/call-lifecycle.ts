import { ChatType } from 'im.v2.const';
import { getCollabId, getUserType } from 'im.v2.lib.analytics';

import {
	AnalyticsAIStatus,
	AnalyticsCategory,
	AnalyticsDeviceStatus,
	AnalyticsElement,
	AnalyticsEvent,
	AnalyticsSection,
	AnalyticsStatus,
	AnalyticsType,
	AnalyticsVpnStatus,
} from '../const';
import {
	buildCallIdParam,
	buildOptionalParam,
	buildPrefixedParam,
	sendCallAnalytics,
	type CallIdentifier,
} from '../payload';
import { type BaseCallParams, type BaseCallTypeParams } from '../types';
import {
	buildErrorStatus,
	cutKeepingSurrogatePairWhole,
	dropUnpairedSurrogates,
	getCallTool,
	normalizeChatId,
} from '../utils';

const CALL_ALREADY_FINISHED_STATUS = 'call_already_finished';

type MediaParams = {
	video: boolean;
	audio?: boolean;
};

type AssociatedEntity = {
	id?: string;
	userCounter?: number;
	advanced: { chatType: string; entityId?: string | number };
};

export type StartVideoconfParams = BaseCallParams & {
	withVideo: boolean;
	status: string;
	mediaParams: MediaParams;
	userCounter: number;
	isCopilotActive: boolean;
	isVpnActive: boolean;
};

export type JoinVideoconfParams = BaseCallParams & {
	withVideo: boolean;
	status: string;
	mediaParams: Required<MediaParams>;
	isVpnActive: boolean;
};

export type StartCallParams = BaseCallTypeParams & {
	status: string;
	mediaParams: MediaParams;
	associatedEntity: AssociatedEntity;
	isCopilotActive: boolean;
	isVpnActive: boolean;
};

export type StartCallErrorParams = {
	callType: string;
	callId?: CallIdentifier;
	errorCode: string;
	errorMessage?: string;
	errorName: string;
	isVpnActive: boolean;
	isOffline?: boolean;
};

export type JoinCallParams = BaseCallTypeParams & {
	status: string;
	isVpnActive: boolean;
	section?: string;
	element?: string;
	mediaParams?: Required<MediaParams>;
	associatedEntity: AssociatedEntity;
};

type CallErrorParams = BaseCallTypeParams & {
	errorCode: string;
	errorMessage?: string;
	isVpnActive: boolean;
};

export type JoinCallErrorParams = Omit<CallErrorParams, 'callId'> & {
	callId?: CallIdentifier;
	errorName: string;
	isRoomClosed?: boolean;
	isOffline?: boolean;
};

export type DisconnectCallParams = BaseCallTypeParams & {
	subSection?: string;
	mediaParams: Required<MediaParams>;
};

export type FinishCallParams = BaseCallTypeParams & {
	status: string;
	callLength: number;
	callUsersCount: number;
	chatId: string;
};

/**
 * The one code whose message is not a reason of its own but the body of a non-OK response from the
 * media server, taken whole (`getCallConnectionData` of call.core). Free-form content of an
 * external service does not belong in a dimension that travels in the query string, so the key is
 * left out for it: the code itself still reaches the data as the status, and the body stays in the
 * accident log, where it is read for diagnostics. The literal repeats `JoinRequestFailedCodes` of
 * call.core because call.core depends on this library: importing the dictionary back would close
 * a dependency cycle. `call/tests/static/analytics-raw-body-code-matches-core.mjs` guards the two
 * copies against drifting apart.
 */
const RAW_RESPONSE_BODY_ERROR_CODE = 'UnexpectedResponse';

/**
 * A failure that says nothing is still a failure of some kind, and its name is what tells the kinds
 * apart: without it the event arrives with an empty text field and dissolves in the bulk of
 * `CLIENT_UNCLASSIFIED`. The prefix keeps the two sources of p3 apart, so a name is never read as
 * a message of the same wording.
 */
const ERROR_NAME_PARAM_PREFIX = 'errorName_';

/**
 * Underscores of the message become hyphens: a value of p1-p5 with two of them drops the whole
 * event, and the `msg_` prefix already spends the only one allowed. The limit counts the prefix
 * in - the reconnect series prefixes after cutting, and copying that here would move the tail of
 * long values already in the data. A message empty of its own, or empty once the lone halves of
 * surrogate pairs are gone, leaves the key out for the reason `buildCallIdParam` gives.
 */
function buildErrorMessageParam(
	errorMessage: string | undefined,
	errorCode: string,
	errorName: string,
): { p3?: string }
{
	if (errorCode === RAW_RESPONSE_BODY_ERROR_CODE)
	{
		return {};
	}

	// A text of nothing but lone halves is empty once they are gone, and an empty one yields to the name.
	const message = errorMessage ? dropUnpairedSurrogates(errorMessage.replaceAll('_', '-')) : '';

	if (message)
	{
		return { p3: cutKeepingSurrogatePairWhole(`msg_${message}`, 100) };
	}

	const name = errorName ? dropUnpairedSurrogates(errorName.replaceAll('_', '-')) : '';

	if (!name)
	{
		return {};
	}

	return { p3: cutKeepingSurrogatePairWhole(`${ERROR_NAME_PARAM_PREFIX}${name}`, 100) };
}

export class CallLifecycle
{
	// Outcome of a failed connect. A closed room is a normal result (`call_already_finished`), sent as
	// an outcome and not an `error_*` code so it stays off the connection-errors dashboard. Everything
	// else keeps `error_${errorCode}`. An offline failure is not reported at all — see onJoinCallError.
	// Agreed with analytics; do not "unify" this with the CamelCase server codes.
	#buildJoinErrorStatus(params: JoinCallErrorParams): string
	{
		if (params.isRoomClosed)
		{
			return CALL_ALREADY_FINISHED_STATUS;
		}

		return buildErrorStatus(params.errorCode);
	}

	onAnswerConference(params: BaseCallParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.clickAnswer,
			type: AnalyticsType.videoconf,
			c_section: AnalyticsSection.callPopup,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onDeclineConference(params: BaseCallParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.clickDeny,
			type: AnalyticsType.videoconf,
			c_section: AnalyticsSection.callPopup,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onStartVideoconf(params: StartVideoconfParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.startCall,
			type: AnalyticsType.videoconf,
			c_element: params.withVideo ? AnalyticsElement.videoButton : AnalyticsElement.audioButton,
			status: params.status,
			p1: params.mediaParams.video ? AnalyticsDeviceStatus.videoOn : AnalyticsDeviceStatus.videoOff,
			...buildPrefixedParam('p2', 'chatUserCount', params.userCounter),
			p3: params.isCopilotActive ? AnalyticsAIStatus.aiOn : AnalyticsAIStatus.aiOff,
			p4: params.isVpnActive ? AnalyticsVpnStatus.vpnOn : AnalyticsVpnStatus.vpnOff,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onJoinVideoconf(params: JoinVideoconfParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.connect,
			type: AnalyticsType.videoconf,
			c_element: params.withVideo ? AnalyticsElement.videoButton : AnalyticsElement.audioButton,
			status: params.status,
			p1: params.mediaParams.video ? AnalyticsDeviceStatus.videoOn : AnalyticsDeviceStatus.videoOff,
			p2: params.mediaParams.audio ? AnalyticsDeviceStatus.micOn : AnalyticsDeviceStatus.micOff,
			p4: params.isVpnActive ? AnalyticsVpnStatus.vpnOn : AnalyticsVpnStatus.vpnOff,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onStartCall(params: StartCallParams): void
	{
		const chatType = params.associatedEntity?.advanced?.chatType;

		if (chatType === ChatType.collab && params.status === AnalyticsStatus.success)
		{
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.collabCall,
				event: AnalyticsEvent.startCallCollab,
				type: params.callType,
				status: params.status,
				...buildOptionalParam('p4', getCollabId(Number(normalizeChatId(params.associatedEntity.id)))),
				...buildPrefixedParam('p5', 'callId', params.callId),
			});
		}
		else if (chatType === ChatType.collab && params.status !== AnalyticsStatus.success)
		{
			return;
		}

		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.startCall,
			type: params.callType,
			status: params.status,
			p1: params.mediaParams.video ? AnalyticsDeviceStatus.videoOn : AnalyticsDeviceStatus.videoOff,
			...buildPrefixedParam('p2', 'chatUserCount', params.associatedEntity?.userCounter),
			p3: params.isCopilotActive ? AnalyticsAIStatus.aiOn : AnalyticsAIStatus.aiOff,
			p4: params.isVpnActive ? AnalyticsVpnStatus.vpnOn : AnalyticsVpnStatus.vpnOff,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onStartCallError(params: StartCallErrorParams): void
	{
		// A network failure while the client is confirmed offline is the user's own connectivity, not a
		// server/infra error: it is not reported to analytics at all, so it never reaches the dashboard.
		if (params.isOffline)
		{
			return;
		}

		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.startCall,
			type: params.callType,
			status: buildErrorStatus(params.errorCode),
			p4: params.isVpnActive ? AnalyticsVpnStatus.vpnOn : AnalyticsVpnStatus.vpnOff,
			...buildCallIdParam(params.callId),
			...buildErrorMessageParam(params.errorMessage, params.errorCode, params.errorName),
		});
	}

	onJoinCall(params: JoinCallParams): void
	{
		const chatType = params.associatedEntity?.advanced?.chatType;

		if (chatType === ChatType.collab && params.status === AnalyticsStatus.success)
		{
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.collabCall,
				event: AnalyticsEvent.connectCallCollab,
				type: params.callType,
				status: params.status,
				...buildPrefixedParam('p4', 'collabId', params.associatedEntity.advanced.entityId),
				...buildPrefixedParam('p5', 'callId', params.callId),
			});
		}
		else if (chatType === ChatType.collab && params.status !== AnalyticsStatus.success)
		{
			return;
		}

		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.connect,
			type: params.callType,
			...buildOptionalParam('c_section', params.section),
			...buildOptionalParam('c_element', params.element),
			status: params.status,
			...this.#buildDeviceParams(params.mediaParams),
			p3: getUserType(),
			p4: params.isVpnActive ? AnalyticsVpnStatus.vpnOn : AnalyticsVpnStatus.vpnOff,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	#buildDeviceParams(mediaParams?: Required<MediaParams>): { p1?: string; p2?: string }
	{
		if (!mediaParams)
		{
			return {};
		}

		return {
			p1: mediaParams.video ? AnalyticsDeviceStatus.videoOn : AnalyticsDeviceStatus.videoOff,
			p2: mediaParams.audio ? AnalyticsDeviceStatus.micOn : AnalyticsDeviceStatus.micOff,
		};
	}

	onJoinCallError(params: JoinCallErrorParams): void
	{
		// A network failure while the client is confirmed offline is the user's own connectivity, not a
		// server/infra error: it is not reported to analytics at all, so it never reaches the dashboard.
		// A closed room is a real server response (not an offline failure) and is still reported below.
		if (params.isOffline && !params.isRoomClosed)
		{
			return;
		}

		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.connect,
			type: params.callType,
			status: this.#buildJoinErrorStatus(params),
			p4: params.isVpnActive ? AnalyticsVpnStatus.vpnOn : AnalyticsVpnStatus.vpnOff,
			...buildCallIdParam(params.callId),
			...buildErrorMessageParam(params.errorMessage, params.errorCode, params.errorName),
		});
	}

	onDisconnectCall(params: DisconnectCallParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.disconnect,
			type: params.callType,
			c_section: AnalyticsSection.callWindow,
			c_sub_section: params.subSection,
			status: AnalyticsStatus.quit,
			p1: params.mediaParams.video ? AnalyticsDeviceStatus.videoOn : AnalyticsDeviceStatus.videoOff,
			p2: params.mediaParams.audio ? AnalyticsDeviceStatus.micOn : AnalyticsDeviceStatus.micOff,
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onFinishCall(params: FinishCallParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.finishCall,
			type: params.callType,
			c_section: AnalyticsSection.callWindow,
			status: params.status,
			...buildPrefixedParam('p1', 'callLength', params.callLength),
			...buildPrefixedParam('p3', 'maxUserCount', params.callUsersCount),
			...buildPrefixedParam('p4', 'chatId', normalizeChatId(params.chatId)),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}
}

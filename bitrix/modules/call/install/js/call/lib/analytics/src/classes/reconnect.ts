import { AnalyticsCategory, AnalyticsEvent, AnalyticsVpnStatus } from '../const';
import { buildPrefixedParam, sendCallAnalytics } from '../payload';
import { type BaseCallTypeParams } from '../types';
import { cutKeepingSurrogatePairWhole, dropUnpairedSurrogates, getCallTool, safeDecode } from '../utils';

export type ReconnectParams = BaseCallTypeParams & {
	reconnectionReason?: string;
	reconnectionReasonInfo?: string;
	isVpnActive: boolean;
};

export type ReconnectResultParams = BaseCallTypeParams & {
	status: string;
	reconnectionReason?: string;
	attemptCount: number;
	isVpnActive: boolean;
};

// Applied to the text before the `msg_` prefix, unlike the failures of start and entry: moving the
// limit would move the tail of long reasons already in the data.
const REASON_TEXT_MAX_LENGTH = 100;

/**
 * The free text of a reason for p3. Underscores become hyphens: a value of p1-p5 with two of them
 * drops the whole event, and the `msg_` prefix already spends the only one allowed. Lone halves of
 * surrogate pairs go and the cut keeps a pair whole, or ui.analytics throws on the value.
 */
function toReasonText(reason: string | undefined): string | undefined
{
	if (!reason)
	{
		return reason;
	}

	return cutKeepingSurrogatePairWhole(dropUnpairedSurrogates(reason.replaceAll('_', '-')), REASON_TEXT_MAX_LENGTH);
}

export class Reconnect
{
	onReconnect(params: ReconnectParams): void
	{
		const reconnectionReasonInfo = toReasonText(
			params.reconnectionReasonInfo?.replace('Handling a remote offer failed: InvalidAccessError: ', '*'),
		);

		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.reconnect,
			type: params.callType,
			status: params.reconnectionReason,
			p2: params.isVpnActive ? AnalyticsVpnStatus.vpnOn : AnalyticsVpnStatus.vpnOff,
			...buildPrefixedParam('p3', 'msg', reconnectionReasonInfo),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}

	onReconnectResult(params: ReconnectResultParams): void
	{
		const reconnectionReason = toReasonText(params.reconnectionReason);

		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.call,
			event: AnalyticsEvent.reconnectResult,
			type: params.callType,
			// Whitespace is collapsed after decoding, the same way buildErrorStatus does it for the
			// connect event: a refusal that arrives percent-encoded must not split one status in two.
			status: safeDecode(params.status).replaceAll(/\s+/g, '_'),
			p2: params.isVpnActive ? AnalyticsVpnStatus.vpnOn : AnalyticsVpnStatus.vpnOff,
			...buildPrefixedParam('p3', 'msg', reconnectionReason),
			...buildPrefixedParam('p4', 'attemptCount', params.attemptCount),
			...buildPrefixedParam('p5', 'callId', params.callId),
		});
	}
}

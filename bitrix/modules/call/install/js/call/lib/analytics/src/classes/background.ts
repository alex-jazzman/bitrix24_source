import { AnalyticsBackgroundEffect, AnalyticsCategory, AnalyticsEvent, AnalyticsSection } from '../const';
import { buildCallIdParam, buildPrefixedParam, sendCallAnalytics } from '../payload';
import { getCallTool } from '../utils';

// The background effect lives outside a call as well (lobby, device settings), so its events carry
// the call identifier only when there is a call around them. The type field of these events is the
// effect or the reason the feature is unavailable, not the type of the call.
export type BackgroundBaseParams = { callId?: string };
export type BackgroundUnavailableParams = BackgroundBaseParams & {
	reason: string;
	// Taken and deliberately left out of the event: the name of the adapter is all but unique, and a
	// dimension of near-unique values costs the reports their granularity. It goes to the log of the
	// call instead, where support reads it; the markup carries the criterion that rejected the machine.
	rendererString?: string;
	cores?: number;
	memory?: number | null;
	avgFrameMs?: number;
};
export type BackgroundEffectParams = BackgroundBaseParams & { mode: string };
export type BackgroundErrorParams = BackgroundBaseParams & { errorType: string };

// string values mirror BlurMode / GateReason of call.lib.background-blur; kept as local
// literals so the analytics bundle does not pull that extension into every page graph
const BlurMode = {
	Soft: 'soft',
	Hard: 'hard',
	Image: 'image',
};

const GateReason = {
	Flag: 'flag',
	Desktop: 'desktop',
	Browser: 'browser',
};

const BackgroundEffectByMode: Record<string, string> = {
	[BlurMode.Soft]: AnalyticsBackgroundEffect.blurSoft,
	[BlurMode.Hard]: AnalyticsBackgroundEffect.blurHard,
	[BlurMode.Image]: AnalyticsBackgroundEffect.image,
};

export class Background
{
	// The background item is missing on this machine: which criterion rejected it and what it saw.
	// The flag being off and the desktop app are not reported - nothing was measured there.
	onBackgroundUnavailable(params: BackgroundUnavailableParams): void
	{
		if (params.reason === GateReason.Flag || params.reason === GateReason.Desktop)
		{
			return;
		}

		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callBackground,
			event: params.reason === GateReason.Browser
				? AnalyticsEvent.backgroundHiddenBrowser
				: AnalyticsEvent.backgroundHiddenPerformance,
			type: params.reason,
			...buildPrefixedParam('p1', 'cores', params.cores ?? 0),
			// A browser that does not expose navigator.deviceMemory measured nothing, and `memoryGb_0`
			// reads as a machine with no memory at all - so the key is left out instead. A real zero
			// still goes out: only nil and an empty string count as empty to the builder.
			...buildPrefixedParam('p2', 'memoryGb', params.memory),
			...buildPrefixedParam('p3', 'avgFrameMs', Math.round(params.avgFrameMs ?? 0)),
			...buildCallIdParam(params.callId),
		});
	}

	onBackgroundEffectChange(params: BackgroundEffectParams): void
	{
		const effect = BackgroundEffectByMode[params.mode];

		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callBackground,
			event: effect ? AnalyticsEvent.backgroundEffectOn : AnalyticsEvent.backgroundEffectOff,
			type: effect ?? params.mode,
			...buildCallIdParam(params.callId),
		});
	}

	onBackgroundError(params: BackgroundErrorParams): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callBackground,
			event: AnalyticsEvent.backgroundError,
			type: params.errorType,
			...buildCallIdParam(params.callId),
		});
	}

	onBackgroundPromoShow(params: BackgroundBaseParams = {}): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callBackground,
			event: AnalyticsEvent.backgroundPromoShow,
			c_section: AnalyticsSection.callWindow,
			...buildCallIdParam(params.callId),
		});
	}

	onBackgroundPromoClose(params: BackgroundBaseParams = {}): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callBackground,
			event: AnalyticsEvent.backgroundPromoClose,
			c_section: AnalyticsSection.callWindow,
			...buildCallIdParam(params.callId),
		});
	}

	// the device settings were opened after the promo was shown: the funnel reached the feature
	onBackgroundPromoSettingsOpen(params: BackgroundBaseParams = {}): void
	{
		sendCallAnalytics({
			tool: getCallTool(),
			category: AnalyticsCategory.callBackground,
			event: AnalyticsEvent.backgroundPromoSettings,
			c_section: AnalyticsSection.callWindow,
			...buildCallIdParam(params.callId),
		});
	}
}

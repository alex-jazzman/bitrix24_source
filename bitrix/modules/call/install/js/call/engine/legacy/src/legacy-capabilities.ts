import type { CallCapabilities } from 'call.engine.registry';

type CoreUtilLimits = {
	getUserLimit(): number,
	isWebRTCSupported(): boolean,
	getConferenceProvider(): string,
	isLegacyCall(provider: string): boolean,
};

// Legacy CallCapabilities backed by call.core Util.
export function createLegacyCapabilities(util: CoreUtilLimits): CallCapabilities
{
	return {
		getUserLimit: () => util.getUserLimit(),
		isWebRTCSupported: () => util.isWebRTCSupported(),
		// The same pair the controller resolves when it starts a chat call.
		isClassicChatCall: () => util.isLegacyCall(util.getConferenceProvider()),
	};
}

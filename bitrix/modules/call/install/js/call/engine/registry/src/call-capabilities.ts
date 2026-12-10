// Capability port: what CallAvailability needs from the active engine.
// Legacy engine backs it with call.core Util; CoreCallEngine returns safe defaults.
export interface CallCapabilities
{
	getUserLimit(): number;
	isWebRTCSupported(): boolean;
	// Whether a chat call started now would go to the classic (non-JWT) scheme. The answer follows
	// the scheme switched while the page is open, so it is asked at the moment of the start.
	isClassicChatCall(): boolean;
}

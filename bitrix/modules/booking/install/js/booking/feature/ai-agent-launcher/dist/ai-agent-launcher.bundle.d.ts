/* eslint-disable */
type AiAgentLaunchResult = {
	success: boolean;
	errors: AiAgentLaunchError[];
};

type AiAgentLaunchError = {
	message: string;
	code: string;
	customData: Record<string, unknown>;
};

declare namespace BX.Booking.Feature {
	const aiAgentLauncherFeature: AiAgentLauncherFeature;

	class AiAgentLauncherFeature {
		launch(): Promise<AiAgentLaunchResult>;
	}

	const AiAgentErrorCode: Readonly<{
		START_ACCESS_DENIED: "AI_AGENT_START_ACCESS_DENIED";
	}>;
}

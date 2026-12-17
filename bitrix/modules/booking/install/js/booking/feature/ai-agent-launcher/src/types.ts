export type AiAgentLaunchError = {
	message: string,
	code: string,
	customData: Record<string, unknown>,
};

export type AiAgentLaunchResult = {
	success: boolean,
	errors: AiAgentLaunchError[],
};

export type RejectedLaunch = {
	errors?: AiAgentLaunchError[],
};

export type CopilotPrompt = {
	code: string,
	promptType: string,
	text: string,
	title: string
};

export type CopilotRole = {
	code: CopilotRoleCode,
	name: string,
	desc: string,
	default: boolean,
	avatar: {
		small: string,
		medium: string,
		large: string,
	},
	prompts: CopilotPrompt[],
};

export type CopilotAIModel = {
	code: CopilotAIModelCode,
	name: string,
	recommended: boolean,
	default: boolean,
	supportsReasoning: boolean,
};

export type CopilotMcpAuth = {
	id: number,
	name: string,
	icon: ?string,
};

export type CopilotGenerationState = {
	status: 'generating' | 'stopped' | 'completed' | 'error',
	initiatorId: number,
	messageId?: number,
};

export type CopilotGreeting = {
	id: number,
	text: string,
	timeRange: ?string,
	days: string[],
};

export type CopilotRoleCode = string;
export type CopilotAIModelCode = string;

export type AvatarSize = 'S' | 'M' | 'L';

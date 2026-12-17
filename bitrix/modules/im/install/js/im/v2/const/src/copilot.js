export const CopilotRole = {
	universalCode: 'copilot_assistant',
};

export const CopilotGenerationStatus = {
	generating: 'generating',
	stopped: 'stopped',
	completed: 'completed',
	error: 'error',
};

// restoring is the set of the chat being read on its opening, saving is a choice of the user being
// written: both are a request in flight, but only the first one leaves the user without a set to edit
export const CopilotMcpSelectionStatus = {
	restoring: 'restoring',
	saving: 'saving',
	ready: 'ready',
	partial: 'partial',
	error: 'error',
	unavailable: 'unavailable',
};

// Refusal codes of the MCP selection saving. They come from aiassistant as plain strings: the
// constants behind them are private there, so im keeps its own dictionary of the codes it reacts to.
export const CopilotMcpSelectionError = {
	authIdsInvalid: 'MCP_AUTH_IDS_INVALID',
	authNotAvailable: 'MCP_AUTH_NOT_AVAILABLE',
	featureUnavailable: 'MCP_FEATURE_UNAVAILABLE',
	persistenceFailed: 'PERSISTENCE_FAILED',
};

export const AiAssistantSearchBlockName = 'aiAssistantSearch';

// The server sends COPILOT_SIMPLE_REASONING_PLAN; the message model converts params keys to
// camelCase before the field whitelist sees them, so this is both the incoming key and the field.
export const CopilotSimpleReasoningPlanField = 'copilotSimpleReasoningPlan';

// Seconds from startedAt past which a plan is no longer played. Normative and shared with the server
// (ReasoningPlanPosition::STALE_PLAN_LIMIT): the model refuses offsets beyond it, the show stops on it.
export const CopilotSimpleReasoningStalePlanLimit = 900;

export type CopilotSimpleReasoningStep = {
	code: string,
	offset: number,
};

// Offsets are cumulative seconds from startedAt, rolled by the server once per turn. The first
// position has offset zero, so the show starts as soon as the placeholder arrives.
export type CopilotSimpleReasoningPlan = {
	startedAt: number,
	steps: CopilotSimpleReasoningStep[],
};

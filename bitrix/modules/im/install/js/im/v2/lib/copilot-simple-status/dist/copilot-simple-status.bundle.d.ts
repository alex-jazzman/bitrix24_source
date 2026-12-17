/* eslint-disable */
type RecentGenerationPhase = 'active' | 'stopping' | 'stopped' | 'completed' | 'error';

type RecentGenerationState = Readonly<{
	version: 1;
	revision: number;
	phase: RecentGenerationPhase;
}>;

type RecentGenerationTextLabels = Readonly<{
	thinking?: string;
	stopping: string;
	stopped: string;
}>;

type RecentGenerationMessage = Readonly<{
	componentId?: string;
	componentParams?: Readonly<{
		aiAssistantRecentState?: unknown;
		copilotProcess?: boolean;
		copilotStopped?: boolean;
		[key: string]: unknown;
	}>;
	text?: string;
	[key: string]: unknown;
}>;

type RecentGenerationBlock = Readonly<{
	id: string | number;
	type: string;
	title?: string;
	text?: string;
	elements?: readonly Readonly<{
		text: string;
	}>[];
	[key: string]: unknown;
}>;

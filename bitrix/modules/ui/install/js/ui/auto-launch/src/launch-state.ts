export const LaunchState = {
	IDLE: 'idle',
	RUNNING: 'running',
	DONE: 'done',
} as const;

export type LaunchState = typeof LaunchState[keyof typeof LaunchState];

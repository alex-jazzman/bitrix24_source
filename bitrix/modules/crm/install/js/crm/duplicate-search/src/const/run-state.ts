// Run states as they travel on the wire, with no `status`/`phase` among them.
export const RunState = Object.freeze({
	Preparing: 'preparing',
	Waiting: 'waiting',
	CollectingKeys: 'collecting_keys',
	Grouping: 'grouping',
	AutoMerging: 'auto_merging',
	Deferred: 'deferred',
	Stopping: 'stopping',
	Stopped: 'stopped',
	Done: 'done',
	Failed: 'failed',
	Cancelled: 'cancelled',
});

export type RunStateValue = typeof RunState[keyof typeof RunState];

export const ActiveRunStates: readonly RunStateValue[] = Object.freeze([
	RunState.Preparing,
	RunState.Waiting,
	RunState.CollectingKeys,
	RunState.Grouping,
	RunState.AutoMerging,
	RunState.Deferred,
	RunState.Stopping,
]);

export const FinalRunStates: readonly RunStateValue[] = Object.freeze([
	RunState.Stopped,
	RunState.Done,
	RunState.Failed,
	RunState.Cancelled,
]);

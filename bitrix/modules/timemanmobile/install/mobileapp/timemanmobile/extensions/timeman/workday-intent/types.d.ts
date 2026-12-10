declare type WorkdayIntentCheck = {
	trigger: string,
	isSettled: boolean,
	isOpenStarted: boolean,
	// The check asked for the busy slot and waited for it in the queue: it holds the lock until its open or its end.
	isQueued: boolean,
	// The check waited in the queue of the slot past its time and takes its call out of the queue.
	isQueueGivenUp: boolean,
	// In ms, the latest moment the looks at the queue end the queued check; 0 for a check that did not queue.
	queueWaitEndsAt: number,
	// The wait for the open after the slot is taken, or for the slot in the queue.
	slotTimer: number | null,
};

// The fields of the answer of getWorkdayIntentBoxData the checks read, not the whole answer.
declare type WorkdayIntentBoxData = {
	canOpen: boolean,
	refusalReason?: string | null,
	checkedAt?: number,
	schedule?: {
		mode: string,
		targetStartTimestamp: number,
		targetStartBasis?: string,
	} | null,
};

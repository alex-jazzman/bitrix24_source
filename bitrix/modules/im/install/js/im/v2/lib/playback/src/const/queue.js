export const PlaybackQueuePhase = {
	idle: 'idle',
	active: 'active',
	awaitingPortion: 'awaitingPortion',
	stopped: 'stopped',
};

export const PlaybackQueueStopReason = {
	endOfHistory: 'endOfHistory',
	portionFailed: 'portionFailed',
	anchorNotFound: 'anchorNotFound',
	decodeLimit: 'decodeLimit',
	closed: 'closed',
	deleted: 'deleted',
	accessLost: 'accessLost',
};

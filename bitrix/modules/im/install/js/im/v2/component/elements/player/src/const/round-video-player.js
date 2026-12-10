export const PlaybackMode = {
	autoplay: 'autoplay',
	manual: 'manual',
};

export const PlaybackState = {
	loading: 'loading',
	playing: 'playing',
	paused: 'paused',
};

export type PlaybackCommands = {
	toggle: () => void,
	startWithSound: () => void,
	changeRate: () => void,
};

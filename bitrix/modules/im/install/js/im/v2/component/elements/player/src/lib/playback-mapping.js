import { AudioPlaybackRate, PlaybackTrackState } from 'im.v2.const';
import { type PlaybackService } from 'im.v2.lib.playback';

export { buildPlaybackTrack } from 'im.v2.lib.playback';

export type PlaybackView = {
	isPlaying: boolean,
	isLoading: boolean,
	isLoaded: boolean,
	timeCurrent: number,
	timeTotal: number,
	rate: $Values<typeof AudioPlaybackRate>,
};

export const buildPlaybackView = (
	service: PlaybackService,
	isCurrent: boolean,
	fallbackDuration: number,
): PlaybackView => {
	const state = service.getState();

	if (!isCurrent)
	{
		return {
			isPlaying: false,
			isLoading: false,
			isLoaded: false,
			timeCurrent: 0,
			timeTotal: fallbackDuration,
			rate: state.rate,
		};
	}

	const timeTotal = service.getSnapshot()?.duration || fallbackDuration;

	return {
		isPlaying: state.trackState === PlaybackTrackState.playing,
		isLoading: state.trackState === PlaybackTrackState.loading,
		isLoaded: timeTotal > 0,
		timeCurrent: state.position,
		timeTotal,
		rate: state.rate,
	};
};

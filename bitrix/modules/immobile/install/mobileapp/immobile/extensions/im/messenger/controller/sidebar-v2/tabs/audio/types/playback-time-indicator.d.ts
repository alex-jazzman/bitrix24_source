import { IAudioPlayerController } from './sidebar-audio-player';

/**
 * The row hands its own record and the player to the indicator: the playing time comes from the
 * player, not from the item list of the tab.
 */
type PlaybackTimeIndicatorProps = {
	fileId: string | number,
	audioController: IAudioPlayerController,
	testId: string,
	currentTime?: number,
	duration?: number
}

type PlaybackTimeIndicatorState = {
	currentTime?: number,
	duration?: number
}

export { PlaybackTimeIndicatorProps, PlaybackTimeIndicatorState };

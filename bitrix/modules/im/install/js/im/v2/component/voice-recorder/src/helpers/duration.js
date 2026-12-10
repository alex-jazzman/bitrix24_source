const SECONDS_IN_MINUTE = 60;

// the shared formatter of the messenger pads the minutes, and a padded "00:07" reads as a moment on a
// scale rather than as a length: the panel says lengths, so it writes the minutes as they are
export const formatDurationText = (seconds: number): string => {
	const minutes = Math.floor(seconds / SECONDS_IN_MINUTE);
	const restSeconds = Math.floor(seconds % SECONDS_IN_MINUTE);

	return `${minutes}:${restSeconds.toString().padStart(2, '0')}`;
};

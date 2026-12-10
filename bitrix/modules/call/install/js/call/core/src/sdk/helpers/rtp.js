import { LOG_LEVEL } from '../const';

// Soft ceiling for the microphone audio sender, in bits per second. Keeps audio bounded so it
// does not compete with video for bandwidth while staying above the Opus voice range.
export const AUDIO_MAX_BITRATE = 32000;

// Effective maxBitrate for an audio sender: never above the soft ceiling. Returns maxBitrate when
// bitrate is missing (null/undefined/NaN), otherwise Math.min(bitrate, maxBitrate). Keeps the audio
// ceiling durable against later bitrate changes driven by video quality switches.
export function clampAudioBitrate(bitrate, maxBitrate = AUDIO_MAX_BITRATE)
{
	if (bitrate === null || bitrate === undefined || Number.isNaN(bitrate))
	{
		return maxBitrate;
	}

	return Math.min(bitrate, maxBitrate);
}

// Raise networkPriority and clamp maxBitrate on every encoding of an RTCRtpSendParameters object so
// microphone audio does not starve behind video traffic. Mutates and returns params in place, since
// RTCRtpSender.setParameters() must receive the very object produced by the preceding
// getParameters() call. The ceiling is applied as the minimum of any existing limit and maxBitrate,
// so a stricter cap already set (e.g. by an earlier audio quality downshift) is preserved rather than
// raised on the next microphone publication. A no-op when encodings are absent. SDP-level FEC is
// applied elsewhere and must never leak into RTP encodings here.
export function applyAudioSenderEncodings(params, maxBitrate)
{
	if (!params || !Array.isArray(params.encodings) || params.encodings.length === 0)
	{
		return params;
	}

	params.encodings.forEach((encoding) => {
		Object.assign(encoding, {
			networkPriority: 'high',
			priority: 'high',
			maxBitrate: clampAudioBitrate(encoding.maxBitrate, maxBitrate),
		});
	});

	return params;
}

// Read the microphone sender parameters, apply applyAudioSenderEncodings and push them with
// setParameters. Shared by the media-server and legacy clients; logFn(message, level) delegates to
// each client's own logger. No-op when the sender or its encodings are absent; silent back-off on any
// setParameters failure.
export async function setAudioSenderParams(sender, maxBitrate, logFn)
{
	if (!sender)
	{
		return;
	}

	let params;
	try
	{
		params = sender.getParameters();
	}
	catch (e)
	{
		logFn(`Setting audio sender params failed: ${e}`, LOG_LEVEL.WARNING);

		return;
	}

	if (!params || !params.encodings || params.encodings.length === 0)
	{
		logFn('Setting audio sender params failed: has no encodings in the sender parameters', LOG_LEVEL.WARNING);

		return;
	}

	try
	{
		await sender.setParameters(applyAudioSenderEncodings(params, maxBitrate));
		logFn('Setting audio sender params succeeded', LOG_LEVEL.INFO);
	}
	catch (e)
	{
		logFn(`Setting audio sender params failed: ${e}`, LOG_LEVEL.WARNING);
	}
}

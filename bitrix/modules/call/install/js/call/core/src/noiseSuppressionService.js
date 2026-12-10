import { MediaKind, MediaLog, MediaLogEvent, MediaLogLevel } from 'call.lib.media-log';

const lsKey = {
	enableNoiseSuppression: 'bx-call-settings-enable-noise-suppression',
};

const NOISE_SUPPRESSION_WORKLET_PATH = '/bitrix/js/call/lib/noise-suppression-worklet/src/noise-suppression-worklet.js?nocache=23022026';

// addModule fetches the worklet together with the two megabytes of rnnoise behind it and compiles the
// lot, and the microphone is not published until it returns. A capture still waiting here has already
// cost the call more than the effect is worth: give up and transmit the raw device instead.
const WORKLET_LOAD_TIMEOUT = 1500;

export class NoiseSuppressionService
{
	// What the capture layer reports as the cost of the noise suppression: the two awaits below are the
	// only ones that can take seconds, and neither of them is bounded by a timeout.
	lastTimings = { resumeMs: 0, workletMs: 0 };

	async turn(stream)
	{
		this.lastTimings = { resumeMs: 0, workletMs: 0 };

		if (!this.audioCtx)
		{
			this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
			this.destination = this.audioCtx.createMediaStreamDestination();
		}
		else if (!this.#isDestinationLive())
		{
			// The output track was stopped from the outside (a legacy engine tears its local stream down
			// before recapturing). Rebuild the destination only - keeping the context keeps the sample rate
			// the processed stream is clocked by.
			this.inputSource?.disconnect();
			this.noiseSuppressionNode?.disconnect();
			this.destination = this.audioCtx.createMediaStreamDestination();
		}

		if (this.audioCtx.state === 'suspended')
		{
			const resumeStartedAt = performance.now();
			await this.audioCtx.resume();
			this.lastTimings.resumeMs = Math.round(performance.now() - resumeStartedAt);
		}

		try
		{
			if (stream && (!this.inputSource || this.inputStream !== stream))
			{
				this.inputStream?.getAudioTracks().forEach(track => {
					const trackInNewStream = stream.getTrackById(track.id);
					if (!trackInNewStream)
					{
						track.stop();
					}
				});
				// The replaced source node stays wired into the graph until it is unplugged explicitly.
				this.inputSource?.disconnect();
				this.inputSource = this.audioCtx.createMediaStreamSource(stream);
				this.inputStream = stream;
			}
			else if (!stream && !this.inputSource)
			{
				return;
			}

			if (!this.noiseSuppressionNode)
			{
				const workletStartedAt = performance.now();
				try
				{
					await this.#addWorkletModule();
				}
				finally
				{
					// the time a capture gave up on is the number the whole measurement is about
					this.lastTimings.workletMs = Math.round(performance.now() - workletStartedAt);
				}
				this.noiseSuppressionNode = new AudioWorkletNode(this.audioCtx, 'NoiseSuppressorWorklet');
			}

			if (this.previousEnable === Boolean(this.previousEnable)
				&& this.previousEnable !== this.enable)
			{
				this.inputSource.disconnect();
			}

			if (this.enable)
			{
				this.inputSource.connect(this.noiseSuppressionNode);
				this.noiseSuppressionNode.connect(this.destination);
			}
			else
			{
				this.inputSource.connect(this.destination);
			}

			this.previousEnable = this.enable;
		}
		catch (error)
		{
			// turn(stream) is the getUserMedia path, which falls back to the raw stream: on any
			// init error roll back so noiseSuppressionInputStream stays null; don't stop input
			// tracks (they belong to that raw stream). The toggle path (no stream) leaves the
			// running graph intact.
			if (stream)
			{
				this.audioCtx?.close();
				this.audioCtx = null;
				this.destination = null;
				this.inputSource = null;
				this.inputStream = null;
				this.noiseSuppressionNode = null;
				this.previousEnable = null;
			}
			else
			{
				MediaLog.write({
					event: MediaLogEvent.MicNoiseSuppression,
					level: MediaLogLevel.Error,
					kind: MediaKind.Microphone,
					action: 'fail',
					enabled: this.enable,
					error: MediaLog.describeError(error),
				});
			}

			throw error;
		}
	}

	// The module keeps loading after the deadline and lands in the browser cache on its own, so the next
	// capture has a chance at the effect this one let go.
	async #addWorkletModule(): Promise<void>
	{
		const loading = this.audioCtx.audioWorklet.addModule(NOISE_SUPPRESSION_WORKLET_PATH);
		// the deadline may win the race, and the rejection of a loser nobody awaits surfaces as unhandled
		loading.catch(() => {});

		let deadline = null;
		try
		{
			await Promise.race([
				loading,
				new Promise((resolve, reject) => {
					deadline = setTimeout(
						() => reject(new DOMException(
							`The noise suppression worklet did not load in ${WORKLET_LOAD_TIMEOUT} ms`,
							'TimeoutError',
						)),
						WORKLET_LOAD_TIMEOUT,
					);
				}),
			]);
		}
		finally
		{
			clearTimeout(deadline);
		}
	}

	#isDestinationLive(): boolean
	{
		return Boolean(this.destination?.stream?.getAudioTracks()?.some((track) => track.readyState === 'live'));
	}

	stop()
	{
		if (this.audioCtx)
		{
			this.audioCtx.close();
			this.audioCtx = null;
			this.destination = null;
		}

		if (this.inputSource)
		{
			this.inputSource = null;
			this.inputStream.getAudioTracks().forEach(track => {
				track.stop();
			});
			this.inputStream = null;
		}

		if (this.noiseSuppressionNode)
		{
			this.noiseSuppressionNode = null;
		}

		if (this.previousEnable === Boolean(this.previousEnable))
		{
			this.previousEnable = null;
		}
	}

	get enable(): boolean
	{
		return localStorage ? (localStorage.getItem(lsKey.enableNoiseSuppression) !== 'N') : true;
	}

	set enable(enableNoiseSuppression: boolean)
	{
		if (localStorage)
		{
			localStorage.setItem(lsKey.enableNoiseSuppression, enableNoiseSuppression ? 'Y' : 'N');
		}
	}
}
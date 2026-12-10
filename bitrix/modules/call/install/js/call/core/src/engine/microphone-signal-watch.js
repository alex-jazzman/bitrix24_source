import { Hardware } from '../call_hardware';

export const SYSTEM_MUTE_DELAY_MS = 1000;
export const SILENCE_DELAY_MS = 5000;
export const SIGNAL_POLL_INTERVAL_MS = 250;
// A context the autoplay policy keeps suspended for this long is given up on: its samples say nothing,
// while the probe holds a clone of the device.
export const PROBE_START_TIMEOUT_MS = 30000;
// The probe only looks for a sample that is not zero: a short window is enough.
export const PROBE_FFT_SIZE = 128;

/**
 * Reads the samples of a device track through a context of its own, so the published graph
 * (noise suppression) is neither touched nor able to hide the input with its own silence.
 */
export class SignalProbe
{
	#context: AudioContext;
	#clone: MediaStreamTrack;
	#source: MediaStreamAudioSourceNode;
	#analyser: AnalyserNode;
	#samples: Float32Array;
	#stopped: boolean = false;

	static create(track: MediaStreamTrack): ?SignalProbe
	{
		const AudioContextClass = window.AudioContext || window.webkitAudioContext;
		if (!AudioContextClass || !track || typeof track.clone !== 'function')
		{
			return null;
		}

		let context = null;
		let clone = null;
		try
		{
			context = new AudioContextClass();
			clone = track.clone();
			// A clone takes over the enabled flag and never follows the original afterwards: a track the user
			// muted would feed the probe zeros for good. The clone is only read here and is never published.
			clone.enabled = true;
			const source = context.createMediaStreamSource(new MediaStream([clone]));
			const analyser = context.createAnalyser();
			analyser.fftSize = PROBE_FFT_SIZE;
			source.connect(analyser);
			context.resume?.().catch(() => {});

			return new SignalProbe({ context, clone, source, analyser });
		}
		catch
		{
			clone?.stop();
			context?.close().catch(() => {});

			return null;
		}
	}

	constructor({ context, clone, source, analyser })
	{
		this.#context = context;
		this.#clone = clone;
		this.#source = source;
		this.#analyser = analyser;
		this.#samples = new Float32Array(analyser.fftSize);
	}

	/**
	 * A context that is not running yet hands out zeros whatever the input carries,
	 * so its samples say nothing about the microphone.
	 */
	get isRunning(): boolean
	{
		return !this.#stopped && this.#context.state === 'running';
	}

	hasSignal(): boolean
	{
		if (this.#stopped)
		{
			return false;
		}

		this.#analyser.getFloatTimeDomainData(this.#samples);

		return this.#samples.some((sample) => sample !== 0);
	}

	stop(): void
	{
		if (this.#stopped)
		{
			return;
		}

		this.#stopped = true;
		this.#source.disconnect();
		this.#clone.stop();
		this.#context.close().catch(() => {});
	}
}

/**
 * Watches a device microphone track for two faults the user choice in Hardware does not show:
 * the track muted by the system (reported after SYSTEM_MUTE_DELAY_MS) and an input that never
 * delivers a single non-zero sample while it is expected to (reported once after SILENCE_DELAY_MS).
 * Never changes Hardware.isMicrophoneMuted.
 */
export class MicrophoneSignalWatch
{
	#track: MediaStreamTrack;
	#onSystemMuteChanged: (muted: boolean) => void;
	#onSilence: () => void;
	#systemMuteDelay: number;
	#silenceDelay: number;
	#pollInterval: number;
	#probeStartTimeout: number;

	#trackMutedLongEnough: boolean = false;
	#isMutedBySystem: boolean = false;
	#systemMuteTimer: ?number = null;

	#probe: ?SignalProbe = null;
	#pollTimer: ?number = null;
	#silentFor: number = 0;
	#probeIdleFor: number = 0;
	#silenceCheckClosed: boolean = false;

	#disposed: boolean = false;

	constructor({
		track,
		onSystemMuteChanged,
		onSilence,
		systemMuteDelay = SYSTEM_MUTE_DELAY_MS,
		silenceDelay = SILENCE_DELAY_MS,
		pollInterval = SIGNAL_POLL_INTERVAL_MS,
		probeStartTimeout = PROBE_START_TIMEOUT_MS,
	})
	{
		this.#track = track;
		this.#onSystemMuteChanged = onSystemMuteChanged;
		this.#onSilence = onSilence;
		this.#systemMuteDelay = systemMuteDelay;
		this.#silenceDelay = silenceDelay;
		this.#pollInterval = pollInterval;
		this.#probeStartTimeout = probeStartTimeout;

		this.#track.addEventListener('mute', this.#onTrackMute);
		this.#track.addEventListener('unmute', this.#onTrackUnmute);
		this.#track.addEventListener('ended', this.#onTrackEnded);
		Hardware.subscribe(Hardware.Events.onChangeMicrophoneMuted, this.#onUserMutedChanged);

		if (this.#track.readyState === 'ended')
		{
			this.#release();

			return;
		}

		if (this.#track.muted)
		{
			this.#startSystemMuteTimer();
		}

		this.#startProbe();
	}

	get track(): MediaStreamTrack
	{
		return this.#track;
	}

	get isMutedBySystem(): boolean
	{
		return this.#isMutedBySystem;
	}

	/**
	 * The system mute whether or not it is shown: it is held back while the user has the microphone
	 * off and comes out the moment the user turns it on.
	 */
	get isTrackMutedBySystem(): boolean
	{
		return !this.#disposed && this.#trackMutedLongEnough;
	}

	dispose(): void
	{
		this.#release();
	}

	#release(): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#disposed = true;
		this.#track.removeEventListener?.('mute', this.#onTrackMute);
		this.#track.removeEventListener?.('unmute', this.#onTrackUnmute);
		this.#track.removeEventListener?.('ended', this.#onTrackEnded);
		Hardware.unsubscribe(Hardware.Events.onChangeMicrophoneMuted, this.#onUserMutedChanged);
		this.#clearSystemMuteTimer();
		this.#stopProbe();
	}

	#onTrackMute = (): void => {
		if (this.#systemMuteTimer === null && !this.#trackMutedLongEnough)
		{
			this.#startSystemMuteTimer();
		}
	};

	#onTrackUnmute = (): void => {
		this.#clearSystemMuteTimer();
		this.#trackMutedLongEnough = false;
		this.#updateVisibleState();
		// A mute that stayed hidden leaves the silence check open: it goes on with a probe of its own.
		this.#startProbe();
	};

	#onTrackEnded = (): void => {
		const wasMutedBySystem = this.#isMutedBySystem;
		this.#release();

		// A system mute belongs to the track: once it has ended there is nothing muted any more.
		if (wasMutedBySystem)
		{
			this.#isMutedBySystem = false;
			this.#onSystemMuteChanged(false);
		}
	};

	/**
	 * A track stopped by the page itself ends without the ended event.
	 */
	#releaseIfTrackEnded(): boolean
	{
		if (this.#track.readyState !== 'ended')
		{
			return false;
		}

		this.#onTrackEnded();

		return true;
	}

	#onUserMutedChanged = (): void => {
		this.#updateVisibleState();
	};

	#startSystemMuteTimer(): void
	{
		this.#systemMuteTimer = setTimeout(() => {
			this.#systemMuteTimer = null;
			if (this.#releaseIfTrackEnded())
			{
				return;
			}

			this.#trackMutedLongEnough = true;
			// A muted track hands out zeros only: the probe has nothing to read until unmute.
			this.#stopProbe();
			this.#updateVisibleState();
		}, this.#systemMuteDelay);
	}

	#clearSystemMuteTimer(): void
	{
		if (this.#systemMuteTimer !== null)
		{
			clearTimeout(this.#systemMuteTimer);
			this.#systemMuteTimer = null;
		}
	}

	#updateVisibleState(): void
	{
		if (this.#disposed)
		{
			return;
		}

		const isMutedBySystem = this.#trackMutedLongEnough && !Hardware.isMicrophoneMuted;
		if (isMutedBySystem === this.#isMutedBySystem)
		{
			return;
		}

		this.#isMutedBySystem = isMutedBySystem;
		if (isMutedBySystem)
		{
			// One fault, one notification: the silence of a muted track is the same fault.
			this.#closeSilenceCheck();
		}

		this.#onSystemMuteChanged(isMutedBySystem);
	}

	#startProbe(): void
	{
		if (this.#disposed || this.#silenceCheckClosed || this.#probe || this.#trackMutedLongEnough)
		{
			return;
		}

		this.#probe = SignalProbe.create(this.#track);
		if (!this.#probe)
		{
			this.#silenceCheckClosed = true;

			return;
		}

		this.#probeIdleFor = 0;
		// Past the first one, a probe is created only after a held system mute: a device coming back
		// may warm up with zeros, so the silence counted by the previous probe starts over.
		this.#silentFor = 0;
		this.#pollTimer = setInterval(() => this.#pollSignal(), this.#pollInterval);
	}

	#stopProbe(): void
	{
		if (this.#pollTimer !== null)
		{
			clearInterval(this.#pollTimer);
			this.#pollTimer = null;
		}

		this.#probe?.stop();
		this.#probe = null;
	}

	#closeSilenceCheck(): void
	{
		this.#silenceCheckClosed = true;
		this.#stopProbe();
	}

	#pollSignal(): void
	{
		if (this.#releaseIfTrackEnded())
		{
			return;
		}

		const probe = this.#probe;
		if (!probe)
		{
			return;
		}

		if (probe.isRunning === false)
		{
			this.#probeIdleFor += this.#pollInterval;
			if (this.#probeIdleFor >= this.#probeStartTimeout)
			{
				this.#closeSilenceCheck();
			}

			return;
		}

		if (probe.hasSignal())
		{
			// The input has proved it delivers sound; nothing is left to check on this track.
			this.#closeSilenceCheck();

			return;
		}

		if (this.#track.muted || Hardware.isMicrophoneMuted)
		{
			return;
		}

		this.#silentFor += this.#pollInterval;
		if (this.#silentFor >= this.#silenceDelay)
		{
			this.#closeSilenceCheck();
			this.#onSilence();
		}
	}
}

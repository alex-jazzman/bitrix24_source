import { HardwareEvents, HardwareManager } from 'call.lib.hardware'
import { Event, Type } from 'main.core';
import { AvailabilityGate, backgroundBlurService, BlurMode, GateReason } from 'call.lib.background-blur';
import { MediaKind, MediaLog, MediaLogEvent, MediaLogLevel, MediaReason, MediaSource } from 'call.lib.media-log';
import { NoiseSuppressionService } from './noiseSuppressionService';
import { LOCAL_STREAM_QUALITY_HEIGHT } from './stream_quality';
import { CALL_HARDWARE_PERMISSIONS_STATE } from './sdk/const';

const lsKey = {
	enableMicAutoParameters: 'bx-im-settings-enable-mic-auto-parameters',
	enableMirroring: 'bx-im-settings-camera-enable-mirroring',
};

const CallEvents = {
	...HardwareEvents,
	onChangeMirroringVideo: 'onChangeMirroringVideo',
	onChangeMicrophoneMuted: 'onChangeMicrophoneMuted',
	onChangeCameraOn: 'onChangeCameraOn',
	onChangeMicrophonePermission: 'onChangeMicrophonePermission',
	onChangeCameraPermission: 'onChangeCameraPermission',
	onChangeMaxLocalStreamQualityHeight: 'onChangeMaxLocalStreamQualityHeight',
	onBackgroundBlurInitFailed: 'onBackgroundBlurInitFailed',
	onNoiseSuppressionSwitched: 'onNoiseSuppressionSwitched',
};

// How long a capture waits for the worker and the segmentation model before it gives up on the effect.
const BACKGROUND_BLUR_INIT_TIMEOUT = 30000;

// How long a noise suppression switch waits for the one before it to release the graph.
const NOISE_SUPPRESSION_SWITCH_TIMEOUT = 10000;

function waitFor(timeout: number): Promise<void>
{
	return new Promise((resolve) => {
		setTimeout(resolve, timeout);
	});
}

// Name of the error the background blur service raises when its pipeline never became ready.
const BACKGROUND_BLUR_INIT_ERROR = 'BackgroundBlurInitFailed';

// a write through a property names no caller
function createSystemTrace()
{
	return { source: MediaSource.System, reason: MediaReason.Unspecified };
}

/**
 * Why the camera state changed. A decision - the user's own or the room's - moves the user's intent to
 * broadcast video together with the actual state; a technical failure moves the actual state alone, so the
 * intent survives it and the engine can bring the camera back. A write with no reason is a decision.
 */
export const CameraStateReason = Object.freeze({
	User: 'user',
	Policy: 'policy',
	Failure: 'failure',
});

class CallHardwareManager extends HardwareManager
{
	Events = CallEvents;
	#noiseSuppression: NoiseSuppressionService;
	#noiseSuppressionSwitch: Promise<void> = Promise.resolve();
	#noiseSuppressionSwitchId: number = 0;
	#maxLocalStreamQualityHeight: number = LOCAL_STREAM_QUALITY_HEIGHT.HIGH;
	// answers whether the call being run right now can publish a composed track; see the getter
	#processedVideoCarrierCheck = null;
	// Captures that have not returned yet, from the first wait on - see cancelPendingCameraCapture.
	#pendingCameraCaptures = new Set();
	#lastMicCaptureTimings = { gumMs: 0, noiseSuppressionMs: 0, resumeMs: 0, workletMs: 0, applied: false, seq: 0 };

	constructor()
	{
		super();

		this._isCameraOn = false;
		this._cameraIntent = false;
		this._isMicrophoneMuted = false;
		this.#noiseSuppression = new NoiseSuppressionService();
		this.CALL_HARDWARE_PERMISSIONS_STATE = CALL_HARDWARE_PERMISSIONS_STATE;
	}

	get enableMicAutoParameters(): boolean
	{
		return localStorage ? (localStorage.getItem(lsKey.enableMicAutoParameters) !== 'N') : true;
	}

	set enableMicAutoParameters(enableMicAutoParameters: boolean)
	{
		if (localStorage)
		{
			localStorage.setItem(lsKey.enableMicAutoParameters, enableMicAutoParameters ? 'Y' : 'N')
		}
	}

	get enableMirroring(): boolean
	{
		return localStorage ? (localStorage.getItem(lsKey.enableMirroring) !== 'N') : true;
	}

	set enableMirroring(enableMirroring: boolean)
	{
		if (this.enableMirroring !== enableMirroring)
		{
			this.emit(this.Events.onChangeMirroringVideo, {enableMirroring: enableMirroring});

			if (DesktopApi.isDesktop())
			{
				DesktopApi.emit(this.Events.onChangeMirroringVideo, [enableMirroring]);
			}
			if (localStorage)
			{
				localStorage.setItem(lsKey.enableMirroring, enableMirroring ? 'Y' : 'N');
			}
		}
	}

	get isCameraOn()
	{
		return this._isCameraOn;
	}

	set isCameraOn(isCameraOn)
	{
		this.setIsCameraOn({ isCameraOn, trace: createSystemTrace() });
	}

	/**
	 * What the user asked for, as opposed to what the camera is actually doing. Never written directly:
	 * it follows the actual state on every change but a technical failure.
	 */
	get cameraIntent(): boolean
	{
		return this._cameraIntent;
	}

	/*

	the setter 'isCameraOn' is duplicated by that function
	to emit additional params in 'onChangeCameraOn' event

	for task-565624 off all participants mic/cam/screenshare

	*/

	setIsCameraOn(options)
	{
		const reason = options.reason ?? CameraStateReason.Policy;
		const isCameraOn = options.isCameraOn;

		// Outside the equality guard on purpose: a decision has to reach the intent even when the actual
		// state is already there - a room banning video after a failure had already put the camera out.
		if (reason !== CameraStateReason.Failure)
		{
			this._cameraIntent = isCameraOn;
		}

		if (this._isCameraOn === isCameraOn)
		{
			return;
		}

		this._isCameraOn = isCameraOn;
		this.emit(this.Events.onChangeCameraOn, { ...options, reason });
	}

	/**
	 * Hardware outlives a call, the intent must not: left behind, it would turn the camera on in the next
	 * call on its own. Called when the call connection is torn down.
	 */
	resetCameraIntent()
	{
		this._cameraIntent = this._isCameraOn;
	}

	get isMicrophoneMuted()
	{
		return this._isMicrophoneMuted;
	}

	set isMicrophoneMuted(isMicrophoneMuted)
	{
		if (this._isMicrophoneMuted !== isMicrophoneMuted)
		{
			this._isMicrophoneMuted = isMicrophoneMuted;
			this.emit(this.Events.onChangeMicrophoneMuted, {
				isMicrophoneMuted: this._isMicrophoneMuted,
				trace: createSystemTrace(),
			});
		}
	}

	/*

	the setter 'isMicrophoneMuted' is duplicated by that function
	to emit additional params in 'onChangeMicrophoneMuted' event

	for task-565624 off all participants mic/cam/screenshare

	*/

	setIsMicrophoneMuted(options)
	{
		if (this._isMicrophoneMuted !== options.isMicrophoneMuted)
		{
			this._isMicrophoneMuted = options.isMicrophoneMuted;
			this.emit(this.Events.onChangeMicrophoneMuted, options);
		}
	}

	async getUserMedia(constraints, options = {})
	{
		// Registered before the first wait: the call can end while the camera or noise suppression
		// is still starting, and a capture cancelled then must not go on to start the effect.
		const abort = new AbortController();
		this.#pendingCameraCaptures.add(abort);

		// the caller's signal covers the time the request spent queued before reaching this layer
		if (options.signal?.aborted)
		{
			abort.abort();
		}
		else if (options.signal)
		{
			Event.bind(options.signal, 'abort', () => abort.abort());
		}

		try
		{
			return await this.#captureUserMedia(constraints, abort.signal);
		}
		finally
		{
			this.#pendingCameraCaptures.delete(abort);
		}
	}

	async #captureUserMedia(constraints, signal)
	{
		const captureStartedAt = performance.now();
		const stream = await super.getUserMedia(constraints);
		const gumMs = Math.round(performance.now() - captureStartedAt);
		if (!stream)
		{
			return stream;
		}

		let processedStream = stream;

		if (stream.getAudioTracks?.()?.length > 0)
		{
			const noiseSuppressionStartedAt = performance.now();
			let applied = false;
			let suppressionError = null;
			try
			{
				processedStream = await this.addNoiseSuppression(stream);
				applied = this.enableNoiseSuppression;
			}
			catch (error)
			{
				suppressionError = error;
			}
			this.#recordMicCaptureTimings({
				gumMs,
				noiseSuppressionMs: Math.round(performance.now() - noiseSuppressionStartedAt),
				applied,
				error: suppressionError,
			});
		}

		return this.#addBackgroundBlur(processedStream, signal);
	}

	// This layer is the only one that sees the stages of a microphone capture apart. The seconds between
	// joining a call and the microphone reaching the room are spent here, and nothing downstream can tell
	// which stage took them.
	#recordMicCaptureTimings({ gumMs, noiseSuppressionMs, applied, error }): void
	{
		const { resumeMs, workletMs } = this.#noiseSuppression.lastTimings;
		this.#lastMicCaptureTimings = {
			gumMs,
			noiseSuppressionMs,
			resumeMs,
			workletMs,
			applied,
			// a capture served from the stream manager's cache leaves this number untouched, which is how
			// the layer that logs the stages tells whose capture they belong to
			seq: this.#lastMicCaptureTimings.seq + 1,
		};

		// one record closes the capture, and its action is the outcome: a capture that gave up on the
		// effect reports the stages it spent under fallback_raw instead of claiming readiness next to it
		MediaLog.write({
			event: MediaLogEvent.MicNoiseSuppression,
			level: error ? MediaLogLevel.Warning : MediaLogLevel.Info,
			kind: MediaKind.Microphone,
			action: error ? 'fallback_raw' : 'ready',
			// enabled is the setting, applied is what the microphone handed over really goes through:
			// they part when the setting is on and the effect did not survive the capture
			enabled: this.enableNoiseSuppression,
			applied,
			gumMs,
			noiseSuppressionMs,
			resumeMs,
			workletMs,
			...(error ? { error: MediaLog.describeError(error) } : {}),
		});
	}

	get lastMicCaptureTimings(): Object
	{
		return { ...this.#lastMicCaptureTimings };
	}

	// The camera track leaves this layer processed or not at all: what the pipeline captures stays
	// behind it, and the call gets the track the worker composes.
	async #addBackgroundBlur(stream, signal)
	{
		// cheap checks go first: the gate getter creates a WebGL context on its first call,
		// an audio-only capture or a disabled effect must not pay for it
		// a probe running now, or one interrupted earlier, leaves the service reading as disabled
		// while the mode it measures is still wanted: that capture has to reach the probe and wait
		// on the same verdict, not return early with the camera untouched
		if (
			(!backgroundBlurService.isEnabled && !backgroundBlurService.hasPendingProbedMode)
			|| stream.getVideoTracks?.()?.length === 0
		)
		{
			return stream;
		}

		if (!this.isBackgroundBlurSupported)
		{
			this.#dropEffectThisMachineCannotRun();

			return stream;
		}

		// cancelled while the camera was still being captured: nothing of the effect has started yet
		if (signal.aborted)
		{
			return this.#releaseAbandonedCapture(stream);
		}

		return this.#composeCameraTrack(stream, signal);
	}

	/**
	 * Gives up on the camera captures that have not returned yet. With the effect on,
	 * what stands between a captured camera and the track the call gets is a measurement, a
	 * picture and a model - tens of seconds of it in the worst case - and the stop that arrives
	 * inside that window is deferred to its end, because the capture layer will not release a
	 * kind while a request for it is in flight. Until then the camera light stays on and the
	 * worker composes for a call that has already ended.
	 */
	cancelPendingCameraCapture()
	{
		this.#pendingCameraCaptures.forEach((abort) => abort.abort());
	}

	/**
	 * A capture nobody waits for any more: the call it was started for is over, or the camera
	 * was switched off while the effect was starting. The camera is let go here instead of at
	 * the end of that wait, and the stream comes back without the video track - which the
	 * capture layer reads as a kind that did not arrive.
	 *
	 * Quiet, unlike the failure next to it: this is what the caller asked for, and the camera
	 * state it left behind is the one it wants.
	 */
	#releaseAbandonedCapture(stream)
	{
		stream.getVideoTracks().forEach((track) => {
			track.stop();
			stream.removeTrack(track);
		});

		return stream;
	}

	async #composeCameraTrack(stream, signal)
	{
		// A stored preference is not a measurement: on a machine this build never probed - after a
		// model bump, a hardware change or a cleared verdict - nothing yet says the pipeline can
		// run here. The camera is not handed to the call untouched while that is being decided:
		// the stored mode is a standing request to hide this room, and publishing raw behind it -
		// even with the interface honestly showing the effect as off - broadcasts exactly what the
		// user asked to keep out of the call, before they can see it happening. So the capture
		// waits for the verdict, the way it already waits for a pipeline to start.
		if (!AvailabilityGate.isProven())
		{
			const measured = await this.#measureBeforeCapture(signal);
			if (signal.aborted)
			{
				return this.#releaseAbandonedCapture(stream);
			}

			if (!measured)
			{
				// nothing was decided inside the budget: there is no verdict to trust and no effect to
				// publish behind, so the camera is left off with the offer to turn it on without the
				// effect - which is where a choice this consequential belongs
				return this.#handleBackgroundBlurInitFailure(
					stream,
					new Error('The background effect could not be measured in time'),
				);
			}

			// measured and refused, or switched off by the user while it ran: the raw camera is what
			// the interface promises now, and it is what goes out
			if (!backgroundBlurService.isEnabled)
			{
				return stream;
			}
		}

		try
		{
			const processed = await backgroundBlurService.processStream(stream, {
				readyTimeoutMs: BACKGROUND_BLUR_INIT_TIMEOUT,
				signal,
			});

			// the effect gave the capture up along with us and handed back the camera it was given
			return signal.aborted ? this.#releaseAbandonedCapture(processed) : processed;
		}
		catch (error)
		{
			// whatever the failure says, nobody is waiting for this camera any more
			if (signal.aborted)
			{
				return this.#releaseAbandonedCapture(stream);
			}

			if (error?.name === BACKGROUND_BLUR_INIT_ERROR)
			{
				return this.#handleBackgroundBlurInitFailure(stream, error);
			}

			console.error('Call: background blur failed, falling back to the raw stream', error);

			return stream;
		}
	}

	/**
	 * The camera is about to go out untouched while the stored choice still asks for the effect,
	 * and this time no measurement will change that: the browser lost an API the pipeline needs,
	 * the bar was raised, this renderer ended up on the denylist. The choice is not left standing
	 * over it. It hides nothing - the room goes out either way - and the menu item that would let
	 * the user see and change it is hidden by the very same check, so the choice would sit there
	 * unreachable, promising what no call delivers. Switched off, the interface says what actually
	 * goes out and the next call opens honestly.
	 *
	 * Two refusals are not about the machine at all, and neither may touch the stored choice.
	 * A feature flag that is off says the effect is not on offer right now - turned back on, it
	 * has to find the picture the user chose still chosen, not erased by a camera they happened
	 * to open in between. And in the desktop application the effect is the native one: this
	 * service does not compose it, and its stored mode is not what that interface shows.
	 */
	#dropEffectThisMachineCannotRun()
	{
		const { passed, reason } = AvailabilityGate.checkStatic();
		if (!passed && (reason === GateReason.Flag || reason === GateReason.Desktop))
		{
			return;
		}

		backgroundBlurService.setModeAutomatically(BlurMode.Off);
		// and it is said out loud: the choice being dropped here was made to keep this room out of
		// the call, and the camera below publishes it. Nothing else would tell the user - no
		// pipeline ever ran, so there is no effect to be seen stopping.
		backgroundBlurService.reportUnavailable(reason ?? 'the environment does not support it');
	}

	// The probe is bounded here rather than in the service: what is being protected is the capture,
	// and a camera that never appears is a failure of its own. The budget is the one a pipeline
	// start already gets - the same wait, for the same reason. A measurement that outlives it is
	// not wasted: it still lands, and the mode it restores republishes through the usual path.
	async #measureBeforeCapture(signal): Promise<boolean>
	{
		let budgetTimeout = null;

		try
		{
			return await Promise.race([
				backgroundBlurService.ensureProbedMode(),
				new Promise((resolve) => {
					budgetTimeout = setTimeout(() => resolve(false), BACKGROUND_BLUR_INIT_TIMEOUT);
				}),
				// giving the capture up ends the wait, not the measurement: it goes on and its
				// verdict serves the next one. Nothing unbinds this - the signal is aborted once
				// and goes away with the capture
				new Promise((resolve) => {
					Event.bind(signal, 'abort', () => resolve(false));
				}),
			]);
		}
		finally
		{
			clearTimeout(budgetTimeout);
		}
	}

	// The pipeline never became ready: its camera track is already released, so the camera is left off
	// instead of being published raw, and the call window offers to turn it on without the effect.
	// The stream comes back without the video track it was asked for - the capture layer reads that
	// as a kind that did not arrive and stops waiting for it.
	#handleBackgroundBlurInitFailure(stream, error)
	{
		console.error('Call: background blur pipeline did not start, the camera is left off', error);

		stream.getVideoTracks().forEach((track) => {
			track.stop();
			// and out of the stream with it: a consumer that finds a video track treats the capture
			// as a success and publishes what it got - an ended track is a black tile at the other
			// end and a camera state that says on while nothing goes out. Throwing instead would
			// fail the whole capture, and a combined one carries the microphone: an effect that
			// could not start is no reason to leave the call without audio.
			stream.removeTrack(track);
		});
		this.isCameraOn = false;
		this.emit(this.Events.onBackgroundBlurInitFailed, {});

		return stream;
	}

	get backgroundBlurMode(): string
	{
		return backgroundBlurService.mode;
	}

	set backgroundBlurMode(mode: string)
	{
		backgroundBlurService.setMode(mode);
	}

	// The same switch, but the funnel is told nobody chose it: an effect the code had to drop is a
	// failure to report, not a preference to count.
	setBackgroundBlurModeAutomatically(mode: string): void
	{
		backgroundBlurService.setModeAutomatically(mode);
	}

	get isBackgroundBlurEnabled(): boolean
	{
		return backgroundBlurService.isEnabled;
	}

	// What the capture and the reconciliation ask: can this machine run the effect. Not the menu
	// gate - that one also weighs the window width, and a narrowed window must not strand a running
	// pipeline by making the reconciliation give up on the track it publishes.
	get isBackgroundBlurSupported(): boolean
	{
		return !window.BXDesktopSystem
			&& AvailabilityGate.isUsable()
			&& backgroundBlurService.isSupported();
	}

	// resolves to whether the picture is the one being composed now - a caller that shows it as
	// chosen has to know when it never arrived
	setBackgroundImage(imageBackground: { url: string, id: string, isVideo: boolean }): Promise<boolean>
	{
		return backgroundBlurService.setImageBackground(imageBackground);
	}

	get backgroundImageId(): string
	{
		return backgroundBlurService.backgroundImageId;
	}

	// The picture the effect composes right now, gallery or no gallery.
	get backgroundImage(): ?{ url: string, id: string, isVideo: boolean }
	{
		return backgroundBlurService.backgroundImage;
	}

	// Tells whether the given track is what a running pipeline publishes: such a track carries the
	// effect already and follows a mode change without being replaced.
	isBackgroundBlurTrack(track: ?MediaStreamTrack): boolean
	{
		return backgroundBlurService.isProcessedTrack(track);
	}

	/**
	 * Whether the call being run right now can publish a track composed here. The effect leaves
	 * this layer as a camera track like any other, and a runtime that captures and publishes
	 * video its own way never receives it - offering the effect there promises what that call
	 * cannot send. Answered by the controller, which is the one that knows the call; outside a
	 * call, and with nobody to ask, the answer is yes.
	 */
	get canPublishProcessedVideo(): boolean
	{
		return this.#processedVideoCarrierCheck ? this.#processedVideoCarrierCheck() !== false : true;
	}

	// Registered once by the controller and read on every menu: the answer follows the call the
	// user is in, without this layer being told about each of them.
	setProcessedVideoCarrierCheck(check: ?Function): void
	{
		this.#processedVideoCarrierCheck = Type.isFunction(check) ? check : null;
	}

	/**
	 * Takes down the pipeline that publishes the given track, and with it the camera that pipeline
	 * captures from and the worker it runs on - the worker goes back to the warm pool, where the
	 * next capture picks it up already loaded. A track no pipeline produced is left alone.
	 */
	stopBackgroundPipelineFor(track: ?MediaStreamTrack): boolean
	{
		return Boolean(track) && backgroundBlurService.stopByOutputTrack(track);
	}

	async addNoiseSuppression(stream)
	{
		// A new capture gets a graph of its own: the outgoing audio recovers from a device change only when
		// the pipeline and the stream carrying it are renewed together, exactly as joining a call does.
		// Keeping the graph and restarting only the stream (or the other way round) leaves the remote side
		// mute.
		if (this.noiseSuppressionInputStream !== stream)
		{
			this.stopNoiseSuppression();
		}

		await this.turnNoiseSuppression(stream);

		const processedAudioTracks = this.#noiseSuppression.destination.stream.getAudioTracks();
		const videoTracks = stream.getVideoTracks();

		return new MediaStream([...videoTracks, ...processedAudioTracks]);
	}

	async turnNoiseSuppression(stream)
	{
		await this.#noiseSuppression.turn(stream);
	}

	// The toggle path: a refused switch leaves the running graph as it was, so the kept setting is rolled
	// back to describe the audio actually sent. Switches wait for each other - the checkbox stays clickable
	// while the graph is rebuilt, and two switches running at once would rewire the same input node.
	// Only the switch the user asked for last owns the setting: an older one neither applies its value nor
	// rolls back to what the newer one has already replaced, and it reports nothing. That is what keeps a
	// switch that lost its turn - to a newer click or to the timeout below - from speaking for the graph.
	switchNoiseSuppression(enable: boolean): Promise<void>
	{
		// The setting belongs to the last click alone: a switch overtaken while it waited, or one that
		// outlived its turn on the timeout below, neither applies its value nor rolls anything back.
		const switchId = ++this.#noiseSuppressionSwitchId;
		const isLatest = () => switchId === this.#noiseSuppressionSwitchId;
		// A switch waits for the one before it, but not forever: the graph is rebuilt behind a worklet that
		// is fetched over the network, and a single fetch left hanging would take the toggle down with it
		// until the page is reloaded.
		const itsTurn = Promise.race([this.#noiseSuppressionSwitch, waitFor(NOISE_SUPPRESSION_SWITCH_TIMEOUT)]);
		const switched = itsTurn.then(async () => {
			if (!isLatest())
			{
				return;
			}

			const previousEnable = this.enableNoiseSuppression;
			this.enableNoiseSuppression = enable;

			try
			{
				await this.turnNoiseSuppression();
			}
			catch (error)
			{
				if (isLatest())
				{
					this.enableNoiseSuppression = previousEnable;
				}

				throw error;
			}
			finally
			{
				if (isLatest())
				{
					this.emit(this.Events.onNoiseSuppressionSwitched, { enable: this.enableNoiseSuppression });
				}
			}
		});

		// The queue carries the turn of the next switch, not the outcome of this one: a refusal belongs to
		// the caller alone and must not reject the switch waiting behind it.
		this.#noiseSuppressionSwitch = switched.catch(() => {});

		return switched;
	}

	stopNoiseSuppression()
	{
		this.#noiseSuppression.stop();
	}

	get enableNoiseSuppression(): boolean
	{
		return this.#noiseSuppression.enable;
	}

	set enableNoiseSuppression(enableNoiseSuppression: boolean)
	{
		this.#noiseSuppression.enable = enableNoiseSuppression;
	}

	get noiseSuppressionInputStream(): ?MediaStream
	{
		return this.#noiseSuppression.inputStream;
	}

	get noiseSuppressionOutputStream(): ?MediaStream
	{
		return this.#noiseSuppression.destination?.stream ?? null;
	}

	get maxLocalStreamQualityHeight(): number
	{
		return this.#maxLocalStreamQualityHeight;
	}

	set maxLocalStreamQualityHeight(value: number)
	{
		if (this.#maxLocalStreamQualityHeight !== value)
		{
			this.#maxLocalStreamQualityHeight = value;
			this.emit(this.Events.onChangeMaxLocalStreamQualityHeight, { maxLocalStreamQualityHeight: value });
		}
	}

	async checkPermissions()
	{
		const permissions = await super.checkPermissions();
		const { microphonePermission, cameraPermission } = permissions ?? {};

		if (microphonePermission)
		{
			const parentMicHandler = microphonePermission.onchange;
			microphonePermission.onchange = (event) => {
				if (parentMicHandler) {
					parentMicHandler.call(microphonePermission, event);
				}

				this.emit(this.Events.onChangeMicrophonePermission, { state: event.target.state });
			};
		}

		if (cameraPermission)
		{
			const parentCamHandler = cameraPermission.onchange;
			cameraPermission.onchange = (event) => {
				if (parentCamHandler) {
					parentCamHandler.call(cameraPermission, event);
				}

				this.emit(this.Events.onChangeCameraPermission, { state: event.target.state });
			};
		}

		return permissions;
	}
}

export const Hardware = new CallHardwareManager();

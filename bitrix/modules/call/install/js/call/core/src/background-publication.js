import { Loc, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { BackgroundBlurEvent, BackgroundErrorType, BlurMode } from 'call.lib.background-blur';
import { Analytics } from 'call.lib.analytics';
import { MediaKind, MediaLog, MediaLogEvent, MediaLogLevel, MediaReason, MediaSource } from 'call.lib.media-log';

import { CameraTrack } from './camera-track';
import { CameraStateReason, Hardware } from './call_hardware';
import { CallStreamManager } from './media-stream-manager';
import { MediaStreamsKinds } from './sdk/const';
import Util from './util';

// a camera that cannot be re-captured would otherwise be asked again on every pass
const MaxReconcileAttempts = 3;

/**
 * What it takes to put a re-captured camera track in front of the participants, asked of the runtime
 * exactly as its own camera switch asks it. A switch alone replaces the track on the sender and
 * leaves the local renderer on the previous one; publishing the captured track once more is what
 * refreshes the self view. ServerPlainCall exposes both, and running them at once means two captures
 * of the same camera with different constraints and a pipeline over each - so they are chained.
 *
 * An empty list is a runtime that captures and publishes video its own way: the composed track has
 * no way of reaching anyone there. Every screen that offers the effect asks this first, so that it
 * is not offered where it cannot arrive.
 */
export function buildBackgroundRepublishSteps(call: Object | null): Array<() => any>
{
	const steps = [];
	if (!call)
	{
		return steps;
	}

	// Only where CallApi has a publication of its own to keep: a 1:1 call without a media server
	// reaches the participants through its own peer connection, and the switch there finds no sender
	// to replace the track on. It answers that with a refusal, and a refusal from a step that had
	// nothing to do used to fail the whole republish over a track already on its way out.
	if (Type.isFunction(call.CallApi?.switchActiveVideoDevice) && call.CallApi.isVideoPublished?.())
	{
		steps.push(() => call.CallApi.switchActiveVideoDevice(call.cameraId));
	}

	if (Type.isFunction(call.replaceLocalMediaStream))
	{
		steps.push(() => call.replaceLocalMediaStream());
	}
	else if (Type.isFunction(call.CallApi?.enableVideo))
	{
		steps.push(() => call.CallApi.enableVideo({ calledFrom: 'backgroundEffect', skipUnpause: true }));
	}

	return steps;
}

// Outside a call the answer is yes: the choice is stored and applied by the next capture, which
// goes through the capture layer whatever call it ends up serving.
export function canPublishProcessedVideo(call: Object | null): boolean
{
	return !call || buildBackgroundRepublishSteps(call).length > 0;
}

/**
 * Keeps what the camera publishes in line with the chosen background mode, for whichever screen
 * owns the call. The call window and the public conference run their own controllers over the
 * same runtimes, and the effect has to travel the same way in both: a contract split in two is
 * how one of them ends up publishing the room behind an interface that promises a background.
 *
 * The host supplies the call, a log and a voice for the one thing that is not the same on both
 * screens - telling the user their camera was switched off.
 */
export class BackgroundPublication
{
	#getCall;
	#log;
	#notify;
	// The call whose camera was switched off because a capture could not get a verdict in time,
	// and which is owed the news if the measurement comes back positive. The call itself, not a
	// flag: the measurement can outlive it, and what it says then is nothing to the next call.
	#cameraOffByFailure = null;
	#handlers = null;
	// a republish in flight: a second one started over it would fight the capture of the first
	#republishInFlight = false;
	// re-captures spent on the current call, so a camera that cannot be re-captured is asked a
	// bounded number of times rather than on every pass
	#attempts = 0;
	#attemptsCall = null;
	// whether a pass is already waiting behind a capture in flight
	#captureWaitPending = false;

	constructor({ getCall, log, notify })
	{
		this.#getCall = getCall;
		this.#log = log ?? (() => {});
		// what the user is told, in the voice of the screen they are looking at
		this.#notify = notify ?? (() => {});
	}

	// Everything the effect says to the call it runs in, and everything the call says back.
	// Both screens listen to the same three things: without them a conference publishes the room
	// behind a failure nobody explained.
	attach(): void
	{
		if (this.#handlers)
		{
			return;
		}

		this.#handlers = {
			modeChange: (event) => this.#onModeChange(event),
			error: (event) => this.#onError(event),
			initFailed: () => this.#onInitFailed(),
		};

		EventEmitter.subscribe(BackgroundBlurEvent.onModeChange, this.#handlers.modeChange);
		EventEmitter.subscribe(BackgroundBlurEvent.onError, this.#handlers.error);
		Hardware.subscribe(Hardware.Events.onBackgroundBlurInitFailed, this.#handlers.initFailed);
	}

	/**
	 * Whether this unit is still the one serving a call.
	 *
	 * Neither of the two things a running republish watches can answer that. The conference
	 * controller leaves the finished call in currentCall when the user walks out, and nothing
	 * in that teardown puts the camera state back - so a chain started before the exit would
	 * find both of them unchanged and go on, capturing the camera again for a call nobody is
	 * in. The handlers are the honest signal: detach() takes them away, and it is the one
	 * thing that always runs when this unit stops serving.
	 */
	#isActive(): boolean
	{
		return this.#handlers !== null;
	}

	detach(): void
	{
		if (!this.#handlers)
		{
			return;
		}

		EventEmitter.unsubscribe(BackgroundBlurEvent.onModeChange, this.#handlers.modeChange);
		EventEmitter.unsubscribe(BackgroundBlurEvent.onError, this.#handlers.error);
		Hardware.unsubscribe(Hardware.Events.onBackgroundBlurInitFailed, this.#handlers.initFailed);
		this.#handlers = null;
	}

	// The user has decided about the camera themselves, so a measurement that comes back later has
	// nothing left to tell them - see #offerCameraBackAfterFailure.
	forgetCameraTakenByFailure(): void
	{
		this.#cameraOffByFailure = null;
	}

	// whether a re-publication is running right now; the host asks before starting anything of
	// its own over the same camera
	get isRepublishInFlight(): boolean
	{
		return this.#republishInFlight;
	}

	/**
	 * Brings what the camera publishes in line with the chosen mode. Written as a reconciliation
	 * rather than as a reaction to one request on purpose: mode changes arrive faster than a
	 * re-publication completes, and a dropped request used to leave a raw track behind an effect
	 * the interface shows as on - or a live pipeline behind an effect already switched off.
	 */
	reconcile()
	{
		// a pass that arrives after the call window closed or the conference was left: the
		// camera of a call nobody is in is not this unit's to touch any more
		if (!this.#isActive())
		{
			return;
		}

		if (!Hardware.isBackgroundBlurSupported)
		{
			return;
		}

		// a new call starts with the budget full: what could not be re-captured in the previous one
		// is no reason to leave this one publishing through a pipeline nobody wants
		if (this.#attemptsCall !== this.#getCall())
		{
			this.#attemptsCall = this.#getCall();
			this.#attempts = 0;
		}

		// a republish in flight reconciles again when it settles: counting this pass would spend an
		// attempt on work that was never started, and a few quick mode switches would exhaust the budget
		if (this.#republishInFlight)
		{
			return;
		}

		const cameraTrack = CallStreamManager.getLocalStream(MediaStreamsKinds.Camera);
		const publishesLiveTrack = cameraTrack?.readyState === 'live';
		const publishesThroughPipeline = publishesLiveTrack && Hardware.isBackgroundBlurTrack(cameraTrack);
		// An ended track publishes nothing, whichever kind it was, and has to be re-captured. A track
		// that is missing entirely is a different state: the capture layer simply has not produced one
		// yet, and asking for a re-capture in the middle of a capture would fight it. The one case that
		// does need one with an empty manager - a republish that already failed - asks explicitly.
		const cameraTrackIsDead = Boolean(cameraTrack) && !publishesLiveTrack;

		// a blur <-> image switch recomposes the frames the pipeline already publishes: the track
		// stays as it is and nobody sees a gap
		if (publishesThroughPipeline && Hardware.isBackgroundBlurEnabled)
		{
			this.#attempts = 0;

			return;
		}

		// outside a call, or with the camera off, the choice is stored and applied by the next capture
		if (!this.#getCall() || !Hardware.isCameraOn)
		{
			this.#attempts = 0;

			return;
		}

		// the camera already publishes a raw track and the effect is off - nothing to change
		if (!publishesThroughPipeline && !cameraTrackIsDead && !Hardware.isBackgroundBlurEnabled)
		{
			this.#attempts = 0;

			return;
		}

		// A capture in flight is about to replace whatever the manager holds - and while the camera
		// is being captured for the first time it holds nothing at all. Re-capturing now would stop
		// that capture and start a second one over the same camera, and whichever landed last would
		// win. The reconciliation is repeated when the capture settles instead: it may well come
		// back with the pipeline already attached, and then there is nothing left to republish.
		if (this.#waitForCameraCapture())
		{
			return;
		}

		// a camera that cannot be re-captured would otherwise be asked again on every pass
		if (this.#attempts >= MaxReconcileAttempts)
		{
			this.#log('Giving up on republishing the local video with the background effect');

			return;
		}

		this.#attempts++;

		// turning the effect on publishes through a pipeline; turning it off publishes raw again -
		// a pipeline left in passthrough would keep the worker and its per-frame WebGL churn
		// running for the rest of the call
		this.#republish();
	}

	// Reschedules the reconciliation behind a camera capture in flight. Returns whether there was
	// one - and so whether this pass has nothing to do but wait for it.
	#waitForCameraCapture()
	{
		if (this.#captureWaitPending)
		{
			return true;
		}

		const pending = CallStreamManager.getPendingRequest(MediaStreamsKinds.Camera);
		if (!pending)
		{
			return false;
		}

		// a capture that fails leaves the manager empty, and the pass that follows is the one that
		// re-captures: both outcomes reconcile, only the flag has to be cleared either way
		const settled = () => {
			this.#captureWaitPending = false;
			this.reconcile();
		};

		this.#captureWaitPending = true;
		// both outcomes reconcile, and the catch is only there because a settled handler that
		// throws would otherwise surface as an unhandled rejection
		pending.then(settled, settled).catch(() => {});

		return true;
	}

	/**
	 * Re-captures the camera and hands the new track to the participants the way a camera switch does:
	 * the only track replacement the effect costs, and only when it is turned on mid-call. Every
	 * runtime is asked exactly what its own setCameraId asks of it.
	 */
	#republish()
	{
		if (this.#republishInFlight)
		{
			return;
		}

		const call = this.#getCall();
		// The call can end between a failed republish and the retry it asks for. Stopping the stream
		// and raising the flag before finding that out would leave the flag set for the rest of this
		// controller's life and block every later republish.
		if (!call)
		{
			return;
		}

		const steps = buildBackgroundRepublishSteps(call);

		// Some runtimes publish video their own way and never come through Hardware.getUserMedia,
		// so the effect cannot reach the participants at all. Nothing is retried and nothing is
		// stored either: the same check keeps the item out of this call's interface, so there is no
		// promise here to take back - and the choice belongs to the user, not to the call they
		// happened to be in when it was made.
		if (steps.length === 0)
		{
			this.#log('This call runtime cannot republish the local video, the background effect stays out of it');

			return;
		}

		let failed = false;
		// The chain outlives the tick that started it, and the user can switch the camera off or
		// leave the call in the middle of it. Every step is gated on the republish still being
		// wanted: a late capture must not be started, and a late track must not reach the sender
		// behind a camera button that already says off - or behind a conference the user has
		// already walked out of, which is what the first of the three answers.
		const stillWanted = () => this.#isActive() && this.#getCall() === call && Hardware.isCameraOn;
		const onFailure = (error) => {
			failed = true;
			this.#log('Could not republish the local video with the background effect', error);
			MediaLog.write({
				event: MediaLogEvent.CameraBackgroundFailed,
				level: MediaLogLevel.Warning,
				kind: MediaKind.Camera,
				source: MediaSource.Background,
				phase: 'republish',
				mode: Hardware.backgroundBlurMode,
				error: MediaLog.describeError(error),
			});
		};

		// The manager holds the raw camera track captured before the effect was turned on and would
		// hand it back to the re-capture as a cache hit, skipping the capture layer entirely. Dropping
		// it forces the runtime through Hardware.getUserMedia, where the pipeline is attached.
		//
		// A track a pipeline composes takes that pipeline with it - the manager releases both, so the
		// camera behind the old track and its worker are gone before the re-capture starts rather
		// than a watchdog tick later. On a weak machine that overlap is what delayed the new capture.
		CallStreamManager.stopStream(MediaStreamsKinds.Camera);
		this.#republishInFlight = true;
		// The camera is now neither published nor being captured, and stays that way until a step
		// below reaches the capture layer. Anyone waiting for the effect to appear - the preview in
		// the background dialog - reads this to tell that gap from a call that is not going to
		// republish at all.
		CameraTrack.setRepublishPending(true);

		// Every step is asked of the runtime because that runtime needs it: one replaces the track
		// on the sender, the other refreshes what the local view is looking at. A step that fails
		// leaves those two disagreeing, so the republish failed even if its neighbour went through
		// - it is retried as a whole. The chain runs to the end regardless: a runtime that throws
		// synchronously must not skip the settle handler.
		let chain = Promise.resolve();
		steps.forEach((step) => {
			chain = chain
				.then(() => (stillWanted() ? step() : null))
				.catch(onFailure);
		});

		chain.then(() => {
			this.#republishInFlight = false;
			CameraTrack.setRepublishPending(false);

			if (!stillWanted())
			{
				this.#log('The background republish was abandoned: the camera is off or the call is over');

				// whatever the chain captured before it was abandoned must not stay live behind a
				// camera button that says off. Only for this call, though: once the controller has
				// moved on, the stream in the manager belongs to the next one
				if (this.#getCall() === call)
				{
					CallStreamManager.stopStream(MediaStreamsKinds.Camera);
				}

				// the attempt was spent on work that was cancelled, not on a failing runtime
				this.#attempts = 0;

				return;
			}

			if (failed)
			{
				this.#handleFailure();

				return;
			}

			// the mode could have been switched again while this republish was in flight, and the
			// track that just went out may already be the wrong one
			this.reconcile();
		}).catch((error) => this.#log('The background republish did not settle cleanly', error));
	}

	/**
	 * The camera is stopped before the re-capture on purpose, to force the capture layer to run
	 * again - so a re-capture that fails leaves no video at all. Left alone that shows up as a lit
	 * camera button over nothing, which is exactly what the user cannot diagnose.
	 *
	 * The effect is dropped first: when the pipeline was the reason, the raw camera comes back and
	 * the call keeps its video, with the interface honestly showing the effect as off. Only when
	 * the camera itself is gone is it switched off for real, with a notification saying so.
	 */
	#handleFailure()
	{
		if (Hardware.isBackgroundBlurEnabled)
		{
			this.#log('Republishing with the background effect failed, falling back to the raw camera');
			Hardware.setBackgroundBlurModeAutomatically(BlurMode.Off);

			// the re-capture is asked for here rather than left to the reconciliation the mode change
			// triggers: the failed attempt left the manager without a camera track at all, and an
			// absent track reads there as "the raw camera is already published, nothing to do"
			this.#republish();

			return;
		}

		this.#log('Republishing the raw camera failed as well, the camera is switched off');
		MediaLog.write({
			event: MediaLogEvent.CameraForcedOff,
			level: MediaLogLevel.Warning,
			kind: MediaKind.Camera,
			source: MediaSource.Background,
			reason: MediaReason.BackgroundRepublishFailed,
		});
		Hardware.setIsCameraOn({
			isCameraOn: false,
			reason: CameraStateReason.Policy,
			trace: { source: MediaSource.Background, reason: MediaReason.BackgroundRepublishFailed },
		});
		this.#notify(Loc.getMessage('CALL_BACKGROUND_EFFECT_INIT_FAILED'));
	}

	/**
	 * The background effect is applied inside the capture, so it reaches the participants either with
	 * the track a running pipeline already publishes, or with a track captured anew.
	 */
	#onModeChange(event)
	{
		const automatic = event?.getData()?.automatic === true;

		MediaLog.write({
			event: MediaLogEvent.CameraBackgroundChanged,
			kind: MediaKind.Camera,
			source: automatic ? MediaSource.System : MediaSource.Background,
			mode: Hardware.backgroundBlurMode,
			automatic,
		});

		// a pipeline failure switches the effect off by itself and is already reported as an
		// error: counting it as a chosen mode too would distort the funnel of the feature
		if (!automatic)
		{
			Analytics.getInstance().onBackgroundEffectChange({
				mode: Hardware.backgroundBlurMode,
				callId: this.#getCall() ? Util.getAnalyticsCallIdentifier(this.#getCall()) : undefined,
			});
		}

		// an effect switched off by the code, with a pipeline still publishing behind it
		if (automatic && !Hardware.isBackgroundBlurEnabled)
		{
			this.#reportEffectDropped();
		}

		this.reconcile();
		this.#offerCameraBackAfterFailure(automatic);
	}

	/**
	 * An effect that stops in the middle of a call takes the hiding with it: what the camera
	 * publishes next is the room. The interface stops claiming an effect, but a picture that
	 * suddenly shows the room does not say why - so it is said out loud, to the one person who
	 * cannot see their own outgoing video.
	 *
	 * Only the drop of an effect that was actually composing counts. A probe drops the mode for
	 * its own duration, and nothing is published behind it then.
	 */
	#reportEffectDropped()
	{
		if (!this.#getCall())
		{
			return;
		}

		const cameraTrack = CallStreamManager.getLocalStream(MediaStreamsKinds.Camera);
		if (!Hardware.isBackgroundBlurTrack(cameraTrack))
		{
			return;
		}

		this.#notify(Loc.getMessage('CALL_BACKGROUND_EFFECT_STOPPED'));
	}

	/**
	 * Says that the camera this controller switched off can be switched back on. A capture that
	 * could not reach a verdict inside its budget leaves the camera off rather than publishing
	 * the room behind a stored effect - and the measurement it gave up on keeps running, so a
	 * machine that turns out to be capable restores the mode a minute later. That restore is
	 * the moment the reason for the camera being off disappears, and without a word about it
	 * the user is left with an error and a dark tile on hardware that works.
	 *
	 * What it does not do is turn the camera on. The user was told the camera stayed off and
	 * that switching it on is theirs to do; a camera that starts transmitting a minute later
	 * on its own contradicts exactly that, however capable the machine turned out to be. So
	 * the reason is announced as gone and the button is one click away.
	 *
	 * A measurement that comes back negative says nothing at all: there is nothing to offer.
	 */
	#offerCameraBackAfterFailure(automatic)
	{
		const call = this.#cameraOffByFailure;
		if (!call)
		{
			return;
		}

		// one word per failure, whichever way this mode change went: a choice the user made after
		// being told the effect failed is theirs, and nothing here is going to talk over it
		this.#cameraOffByFailure = null;

		// and only in the call it was taken from: a measurement can outlive the call that
		// started it, and what it says then means nothing on a different screen
		if (!automatic || call !== this.#getCall() || Hardware.isCameraOn || !Hardware.isBackgroundBlurEnabled)
		{
			return;
		}

		this.#log('The background effect was measured after all, the camera can be turned back on');
		this.#notify(Loc.getMessage('CALL_BACKGROUND_EFFECT_READY'));
	}

	/**
	 * An effect failure is reported twice: the funnel gets the type of the failure, the call log gets
	 * the message - support answers "why is my background gone" from the log of that very call.
	 */
	#onError(event)
	{
		const { type, message, fatal } = event.getData();

		Analytics.getInstance().onBackgroundError({
			errorType: type,
			callId: this.#getCall() ? Util.getAnalyticsCallIdentifier(this.#getCall()) : undefined,
		});

		this.#getCall()?.log(`Background effect error: type=${type}, fatal=${fatal}, message=${message}`);
		MediaLog.write({
			event: MediaLogEvent.CameraBackgroundFailed,
			level: fatal ? MediaLogLevel.Error : MediaLogLevel.Warning,
			kind: MediaKind.Camera,
			source: MediaSource.Background,
			errorType: type,
			fatal: fatal === true,
			message,
		});

		// A fatal error takes the effect with it: the mode drops to Off right after this, and by
		// then the pipeline is out of the service - the drop cannot be recognised there any more.
		// Here it still can, and what the user needs to know is the same either way.
		if (fatal)
		{
			this.#reportEffectDropped();
		}

		// The effect is composing, just not as fast as the camera delivers, and the participants
		// see it stutter. Dropping it would smooth the picture and uncover the room, which is
		// the user's trade to make and nobody else's - so they are told, and the switch stays
		// where they can reach it.
		if (type === BackgroundErrorType.Performance)
		{
			this.#notify(Loc.getMessage('CALL_BACKGROUND_EFFECT_SLOW'));
		}

		// The machine was asked and said no, and the choice that hid this room is being dropped
		// while the camera goes on publishing. This is the one thing the user has to hear: they
		// asked for the room to stay out of the call, and it is about to be in it. A line in the
		// log and a number in the funnel are for us; the sentence is for them.
		if (type === BackgroundErrorType.Unavailable)
		{
			this.#notify(Loc.getMessage('CALL_BACKGROUND_EFFECT_STOPPED'));
		}
	}

	#onInitFailed()
	{
		// The camera is off and the capture is over, but the measurement it waited for may still
		// be running: a machine slow to load the engine can pass it a minute later. What it
		// restores then is the mode, and the reconciliation behind it needs a camera that is on -
		// which is the one thing this failure took away.
		this.#cameraOffByFailure = this.#getCall();
		this.#notify(Loc.getMessage('CALL_BACKGROUND_EFFECT_INIT_FAILED'));
	}
}

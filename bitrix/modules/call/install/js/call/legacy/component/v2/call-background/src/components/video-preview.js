import {Logger} from 'call.adapter.logger';
import {Utils} from 'call.adapter.utils';
import {BackgroundBlurEvent, backgroundBlurService} from 'call.lib.background-blur';
import {EventEmitter} from 'main.core.events';

const VIDEO_CONSTRAINT_WIDTH = 1280;
const VIDEO_CONSTRAINT_HEIGHT = 720;

// The ceiling on the wait for the call to republish the camera through the effect. What ends the
// wait normally is the call itself - the track arriving, or the capture behind it finishing - so
// this is only the backstop for a state nobody clears. It matches the budget the call gives its
// own pipeline start, because a cold worker, wasm and model warm-up is exactly what is being
// waited through.
const PUBLISHED_EFFECT_WAIT_MS = 30000;
// How long the preview waits for its own pipeline to become ready. The same budget the capture
// layer gives the effect, and for the same reason: it is the same engine behind it - 11.7 MB of
// wasm and model that a page opened without a warm worker has to load before a single frame is
// composed. Without a deadline the preview would wait forever, and on a generator track that
// reports itself live while nothing comes out of it, no watchdog would ever notice.
const EFFECT_READY_TIMEOUT_MS = 30000;

// @vue/component
export const VideoPreview = {
	data()
	{
		return {
			noVideo: false
		};
	},
	computed:
	{
		videoClasses()
		{
			return {'--flipped': BX.Call.Hardware.enableMirroring};
		}
	},
	created()
	{
		// the preview holds no pipeline until an effect is actually chosen, so it has to hear the
		// choice to build one - and to take it down again when the effect is switched back off
		this.serviceModeChangeHandler = () => this.onServiceModeChange();
		EventEmitter.subscribe(BackgroundBlurEvent.onModeChange, this.serviceModeChangeHandler);

		// every start of a preview pipeline gets a number: one that finishes after the effect was
		// switched off again must take itself down instead of installing a pipeline nobody wants
		this.effectRequestId = 0;
		// A cold start takes seconds - worker, wasm, model, first frame - and until it reports back
		// there is no processedStream to see. A mode change in that window read the absence as
		// "nothing is being built", armed the wait again, and the next watchdog tick began a second
		// pipeline over the same capture; the first one then came back superseded and took the
		// shared raw track down with it. So a start is its own marker while it runs - and the mode
		// it ends up composing is service state, which the pipeline being built picks up anyway.
		this.ownPipelineStarting = false;
		this.awaitingPublishedEffectUntil = 0;
		// An effect that could not start inside its budget is not asked for again over the same
		// choice: every attempt costs a capture and ends in the same timeout, and the preview
		// would spend the dialog opening the camera in a loop. A new choice clears it.
		this.effectInitFailed = false;

		this.initHardware().then(() => {
			// the dialog can be closed before the devices are known: going on to pick them would
			// start the watchdog of a preview that no longer exists
			if (!this.unmounted)
			{
				this.getDefaultDevices();
			}
		}).catch(error => {
			console.error('VideoPreview: error initing hardware', error);
		});
	},
	beforeUnmount()
	{
		this.unmounted = true;
		this.stopTrackWatchdog();
		EventEmitter.unsubscribe(BackgroundBlurEvent.onModeChange, this.serviceModeChangeHandler);

		// a borrowed track belongs to the call, only an own capture is released here
		if (!this.streamIsBorrowed)
		{
			this.stopOwnStreams();
		}

		this.videoStream = null;
	},
	methods:
	{
		getDefaultDevices()
		{
			const publishedTrack = this.getPublishedCameraTrack();
			if (publishedTrack)
			{
				this.streamIsBorrowed = true;
				this.videoStream = new MediaStream([publishedTrack]);
				this.selectedCamera = publishedTrack.getSettings().deviceId;
				this.playLocalVideo();

				// turning the effect off republishes the call with a raw track and stops this one;
				// the preview must not keep showing a dead track - it re-acquires a source
				this.startTrackWatchdog();

				return;
			}

			// The call is capturing the camera right now - the dialog was opened while it republishes
			// through a pipeline of its own - and the track to show is the one it is about to publish.
			// Capturing here would open the camera a second time and stand a second segmentation next
			// to the one being built, in the very seconds it is starting up. The watchdog hands over
			// as soon as that track appears, and captures if the call ends up publishing nothing.
			if (this.callIsCapturingCamera())
			{
				this.awaitingPublishedEffectUntil = Date.now() + PUBLISHED_EFFECT_WAIT_MS;
				this.startTrackWatchdog();

				return;
			}

			const constraints = {audio: false, video: true};
			constraints.video = {};
			constraints.video.width = {ideal: VIDEO_CONSTRAINT_WIDTH};
			constraints.video.height = {ideal: VIDEO_CONSTRAINT_HEIGHT};

			if (BX.Call.Hardware.defaultCamera)
			{
				this.selectedCamera = BX.Call.Hardware.defaultCamera;
				constraints.video = {...constraints.video, ...{deviceId: {exact: this.selectedCamera}}};
			}
			else if (Object.keys(BX.Call.Hardware.cameraList).length === 0)
			{
				console.error('VideoPreview: no camera');
				return;
			}

			navigator.mediaDevices.getUserMedia(constraints).then((stream: MediaStream) => {
				// the raw capture is remembered synchronously: unmounting while the effect pipeline
				// is still starting must find something to stop, or the camera stays on forever
				this.rawStream = stream;
				if (this.unmounted)
				{
					this.stopOwnStreams();

					return;
				}

				if (stream.getVideoTracks().length === 0)
				{
					this.videoStream = stream;
					this.noVideo = true;
					console.error('VideoPreview: no video tracks');
					return;
				}

				if (!this.selectedCamera)
				{
					this.selectedCamera = stream.getVideoTracks()[0].getSettings().deviceId;
				}

				// a capture opened while the published track is still on its way stays raw: the
				// watchdog either hands over to that track or, when it never comes, starts the
				// pipeline here
				const requestId = ++this.effectRequestId;
				this.ownPipelineStarting = true;
				const effects = this.awaitingPublishedEffectUntil > 0
					? Promise.resolve(stream)
					: this.applyWebEffects(stream);

				effects.then((processedStream: ?MediaStream) => {
					this.ownPipelineStarting = false;
					// The effect never became ready, and its source went down with the pipeline. Nothing
					// here is showable, so the camera is opened again and the preview goes on raw - the
					// dialog keeps working, without the effect. Anything still alive is stopped first:
					// which of the two took the capture down depends on where the start failed.
					if (!processedStream)
					{
						this.stopOwnStreams();
						this.videoStream = null;
						this.stopTrackWatchdog();

						if (!this.unmounted)
						{
							this.getDefaultDevices();
						}

						return;
					}

					// equal streams mean no pipeline was built: nothing of ours to stop later
					const built = processedStream !== stream;

					// the effect was switched off while this pipeline was starting, so the off
					// branch found no processedStream to stop: this continuation owns it now
					if (built && (this.unmounted || requestId !== this.effectRequestId))
					{
						this.dropOwnPipeline(processedStream);

						return;
					}

					this.processedStream = built ? processedStream : null;
					if (this.unmounted)
					{
						this.stopOwnStreams();

						return;
					}

					this.videoStream = processedStream;
					this.playLocalVideo();

					// the pipeline can die later than its start: without a watch the preview would
					// stay on the generator track it produced and show a frozen frame
					this.startTrackWatchdog();
				});
			}).catch((error) => {
				console.error('VideoPreview: camera capture failed', error);
				this.noVideo = true;
			});
		},
		/**
		 * track.stop() fires no 'ended' event, so a track the preview stopped controlling is only
		 * noticed by polling. Two ways to lose one: a borrowed track the call republished away
		 * (effect toggled, camera switched), and a track of the preview's own pipeline that died
		 * after it had started. Either way a frozen frame is the worst thing to leave on screen.
		 */
		startTrackWatchdog()
		{
			this.stopTrackWatchdog();
			this.trackWatchdogId = setInterval(() => {
				const track = this.videoStream?.getVideoTracks()[0];
				if (this.unmounted)
				{
					// whatever started this one did so after the preview was taken down; a tick that only
					// returns would go on ticking forever, holding the component it was watching
					this.stopTrackWatchdog();

					return;
				}

				// choosing an effect makes the call republish through a pipeline of its own; the preview
				// hands over to that track as soon as it appears - whether it was showing a capture of its
				// own or the raw track the call published before the choice - and, while it is waiting,
				// composes nothing of its own
				const publishedTrack = this.getPublishedCameraTrack();
				if (publishedTrack && publishedTrack !== track)
				{
					this.awaitingPublishedEffectUntil = 0;
					if (!this.streamIsBorrowed)
					{
						this.stopOwnStreams();
					}
					this.streamIsBorrowed = true;
					this.videoStream = new MediaStream([publishedTrack]);
					this.playLocalVideo();

					return;
				}

				// The call is done working and no processed track came of it - there is no call to
				// republish, its camera is off, or the republish failed - so the preview composes the
				// effect itself after all. The deadline is only the backstop under it.
				if (
					this.awaitingPublishedEffectUntil > 0
					&& (!this.callIsCapturingCamera() || Date.now() >= this.awaitingPublishedEffectUntil)
				)
				{
					this.awaitingPublishedEffectUntil = 0;

					// the borrowed track is the raw camera of a call that is not going to republish it
					// through a pipeline. It belongs to the call and is not stopped here - the preview
					// simply lets it go and captures a source of its own to compose over
					if (this.streamIsBorrowed)
					{
						this.streamIsBorrowed = false;
						this.videoStream = null;
						this.stopTrackWatchdog();
						this.getDefaultDevices();

						return;
					}

					// the preview let a dying borrowed track go and has been waiting empty ever since:
					// there is nothing here to compose over, so a source is captured first
					if (!this.videoStream && !this.rawStream)
					{
						this.stopTrackWatchdog();
						this.getDefaultDevices();

						return;
					}

					// a capture that died in the meantime is handled by the branches below,
					// building a pipeline over its dead track would only fail
					if (
						backgroundBlurService.isEnabled
						&& !this.processedStream
						&& track?.readyState === 'live'
						&& this.rawStream?.getVideoTracks()[0] === track
					)
					{
						this.beginOwnPipeline();
					}
				}

				// still waiting for the call, with nothing of its own to show: there is no track here
				// to judge, and the branches below would read the absence as a capture that died and
				// open the camera - which is what the wait is for
				if (this.awaitingPublishedEffectUntil > 0 && !track)
				{
					return;
				}

				if (track?.readyState === 'live')
				{
					return;
				}

				this.stopTrackWatchdog();

				if (this.streamIsBorrowed)
				{
					this.streamIsBorrowed = false;
					this.videoStream = null;

					// The call took its track away - a camera switch, a mode change - and is capturing
					// another one right now. The preview shows nothing while that runs and captures
					// nothing either: opening the camera here is the very second capture the wait
					// exists to prevent, and with the effect on it would land in the middle of the
					// pipeline start it is waiting for. The watchdog goes on ticking - it hands over
					// when the track arrives, and captures if the call ends up publishing nothing.
					if (this.callIsCapturingCamera())
					{
						this.awaitingPublishedEffectUntil = Date.now() + PUBLISHED_EFFECT_WAIT_MS;
						this.startTrackWatchdog();

						return;
					}

					this.getDefaultDevices();

					return;
				}

				// the effect died under its own preview: the raw capture behind it is still the
				// honest picture, and only a camera that is gone as well warrants a re-capture
				this.processedStream = null;
				const rawTrack = this.rawStream?.getVideoTracks()[0];
				if (rawTrack?.readyState === 'live')
				{
					this.videoStream = this.rawStream;
					this.playLocalVideo();
					// the fallback needs watching too: an unplugged camera or a revoked permission ends
					// this track as well, and without the watchdog the preview would freeze for good
					this.startTrackWatchdog();

					return;
				}

				this.rawStream = null;
				this.videoStream = null;
				this.getDefaultDevices();
			}, 1000);
		},
		stopTrackWatchdog()
		{
			if (this.trackWatchdogId)
			{
				clearInterval(this.trackWatchdogId);
				this.trackWatchdogId = null;
			}
		},
		// takes the preview pipeline down through the service (a plain track.stop() would surface in
		// the worker as a broken stream) and releases the raw capture
		stopOwnStreams()
		{
			const processedTrack = this.processedStream?.getVideoTracks()[0];
			if (processedTrack)
			{
				backgroundBlurService.stopByOutputTrack(processedTrack);
			}

			[this.rawStream, this.processedStream].forEach((stream) => {
				stream?.getTracks().forEach((track) => track.stop());
			});
			this.rawStream = null;
			this.processedStream = null;
		},
		/**
		 * Whether the call is still on its way to publishing the camera. This is what the wait for
		 * its processed track hangs on, rather than a timer: the hand-over takes as long as the
		 * call's own pipeline needs to start, and a second segmenter and compositor started next
		 * to that one would land exactly in the minute the machine is already busiest - and take
		 * the single warm worker away from the pipeline the participants are waiting for.
		 */
		callIsCapturingCamera(): boolean
		{
			return BX.Call.CameraTrack.isCapturePending === true;
		},
		// the track the call already publishes carries the effect and follows mode switches without
		// being replaced, so the preview shows it instead of opening the camera a second time
		getPublishedCameraTrack(): ?MediaStreamTrack
		{
			if (Utils.platform.isBitrixDesktop())
			{
				return null;
			}

			const processed = BX.Call.CameraTrack.processed;
			if (processed)
			{
				return processed;
			}

			// With the effect off the call publishes the raw camera, and that track is exactly what the
			// preview has to show: capturing the same device again would run a second camera pipeline
			// for as long as the dialog stays open. With the effect on a raw published track means the
			// call is still republishing through its own pipeline - borrowing it would show untouched
			// video behind an interface that says otherwise, so the preview waits for the processed one.
			return backgroundBlurService.isEnabled ? null : BX.Call.CameraTrack.published;
		},
		/**
		 * A pipeline is built only once an effect is actually chosen. Pass-through is not free: every
		 * 720p frame is still uploaded to WebGL, drawn into an OffscreenCanvas and copied into a new
		 * VideoFrame, and while the dialog is open that runs next to the camera the call already
		 * publishes. onModeChange builds it on demand and takes it down again.
		 */
		/**
		 * Resolves to the composed stream, the given one when no effect is wanted, or null when
		 * the effect could not start.
		 *
		 * The deadline is what separates the last two. Without it processStream() hands back the
		 * generator track the moment it is created, long before the worker and MediaPipe are
		 * ready - and that track reports itself live while never producing a frame, so the
		 * watchdog reads it as healthy and the preview sits on a still picture for good.
		 *
		 * Null rather than the source stream, because by then the source is gone: stopping a
		 * pipeline stops the track it reads, and the deadline stops the pipeline. What the caller
		 * has to do is capture again, not show what it was holding.
		 */
		applyWebEffects(stream: MediaStream): Promise<?MediaStream>
		{
			if (
				Utils.platform.isBitrixDesktop()
				|| !backgroundBlurService.isSupported()
				|| !backgroundBlurService.isEnabled
				|| this.effectInitFailed
			)
			{
				return Promise.resolve(stream);
			}

			return backgroundBlurService
				.processStream(stream, { readyTimeoutMs: EFFECT_READY_TIMEOUT_MS })
				.catch((error) => {
					console.error('VideoPreview: background blur preview failed', error);
					this.effectInitFailed = true;

					return null;
				});
		},
		onServiceModeChange()
		{
			if (this.unmounted)
			{
				return;
			}

			// a choice made after a failed start is worth another attempt: the engine it waited for
			// may well have finished loading in the meantime
			this.effectInitFailed = false;

			// A borrowed track that carries the effect follows the call's mode changes by itself. A raw
			// one is the call publishing without the effect: it will only carry the chosen one if the
			// call republishes, so the preview waits for that track - and composes the effect over a
			// capture of its own when none comes, which outside a call is always.
			if (this.streamIsBorrowed)
			{
				if (
					backgroundBlurService.isEnabled
					&& !backgroundBlurService.isProcessedTrack(this.videoStream?.getVideoTracks()[0])
				)
				{
					this.awaitingPublishedEffectUntil = Date.now() + PUBLISHED_EFFECT_WAIT_MS;
					this.startTrackWatchdog();
				}

				return;
			}

			if (!this.rawStream)
			{
				return;
			}

			if (backgroundBlurService.isEnabled)
			{
				if (this.processedStream || this.ownPipelineStarting || this.awaitingPublishedEffectUntil > 0)
				{
					return;
				}

				// In a call the effect arrives on the track the call republishes through a pipeline
				// of its own. Building one here right away would run two captures, two segmenters
				// and two compositors over the same camera - and take the single warm worker away
				// from the call - for as long as the hand-over takes, exactly while the user is
				// judging how the effect performs. So the preview waits for that track for as long
				// as the call is working on it, and composes the effect itself once it is not:
				// outside a call, that is at the very first tick of the watchdog.
				this.awaitingPublishedEffectUntil = Date.now() + PUBLISHED_EFFECT_WAIT_MS;
				this.startTrackWatchdog();

				return;
			}

			this.awaitingPublishedEffectUntil = 0;

			// a pipeline that has not reported back yet is disowned by the bump: its continuation
			// takes it down instead of installing it after the effect was already switched off
			this.effectRequestId++;

			if (!this.processedStream)
			{
				return;
			}

			// Down with the pipeline: left in pass-through it would keep segmenting and compositing
			// every frame for as long as the dialog stays open.
			this.dropOwnPipeline(this.processedStream);
		},
		// Starts the preview's own pipeline over the raw capture it holds.
		beginOwnPipeline()
		{
			// the watchdog ticks on while a start is running, and a second one over the same
			// capture is exactly what the marker is there to prevent
			if (this.ownPipelineStarting)
			{
				return;
			}

			this.ownPipelineStarting = true;
			const requestId = ++this.effectRequestId;
			this.applyWebEffects(this.rawStream).then((processedStream: ?MediaStream) => {
				this.ownPipelineStarting = false;
				if (processedStream === this.rawStream)
				{
					return;
				}

				// the start ran out of its budget and took the capture it was reading with it; the
				// preview captures a new one rather than sitting on a track that is over
				if (!processedStream)
				{
					this.stopOwnStreams();
					this.videoStream = null;
					this.stopTrackWatchdog();

					if (!this.unmounted)
					{
						this.getDefaultDevices();
					}

					return;
				}

				// the effect was switched off, or the call published its own processed track, while
				// this pipeline was starting: nobody else holds it, so it is taken down here
				if (
					this.unmounted
					|| requestId !== this.effectRequestId
					|| this.streamIsBorrowed
					|| !backgroundBlurService.isEnabled
				)
				{
					this.dropOwnPipeline(processedStream);

					return;
				}

				this.processedStream = processedStream;
				this.videoStream = processedStream;
				this.playLocalVideo();
				this.startTrackWatchdog();
			});
		},
		// Stopping a pipeline takes the source track with it - WorkerPipeline.stop() stops its input -
		// so the capture is opened again instead of handing the video element a track that just died.
		dropOwnPipeline(processedStream: MediaStream)
		{
			const processedTrack = processedStream?.getVideoTracks()[0];
			if (processedTrack)
			{
				backgroundBlurService.stopByOutputTrack(processedTrack);
			}

			this.stopTrackWatchdog();
			this.processedStream = null;
			this.rawStream = null;
			this.videoStream = null;

			if (!this.unmounted)
			{
				this.getDefaultDevices();
			}
		},
		playLocalVideo()
		{
			Logger.warn('VideoPreview: playing local video');
			this.$refs['video'].volume = 0;
			this.$refs['video'].srcObject = this.videoStream;
			this.$refs['video'].play();
		},
		initHardware(): Promise
		{
			return BX.Call.Hardware.init();
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		}
	},
	template: `
		<div class="bx-im-call-background__video">
			<div v-if="noVideo" class="bx-im-call-background__no-cam_container">
				<div class="bx-im-call-background__no-cam_icon"></div>
				<div class="bx-im-call-background__no-cam_title">{{ loc('BX_IM_CALL_BG_NO_CAM') }}</div>
			</div>
			<video v-else :class="videoClasses" ref="video" muted autoplay playsinline></video>
		</div>
	`
};

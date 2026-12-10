import {
	BlurMode,
	KeepUpMinInputFps,
	KeepUpRatio,
	KeepUpWindows,
	MaxCompositeFailures,
	MaxPendingWrites,
	SegmentationBudgetMs,
	SegmentationMaxInterval,
	StatsIntervalMs,
	WorkerCommand,
	WorkerEvent,
} from '../const';
import { SegmentationEngine } from '../segmentation-engine';
import { measureFramePath } from './probe-runner';
import { WebglCompositor } from './webgl-compositor';
import type { BlurModeValue, ProbeRunPayload, WorkerInitPayload } from '../types';

const scope: any = self;

class PipelineWorker
{
	#compositor: WebglCompositor | null = null;
	#engine: SegmentationEngine | null = null;
	#assetsBasePath: string = '';
	#modelVersion: string = '';
	#mode: BlurModeValue = BlurMode.Off;
	#abortController: AbortController = new AbortController();
	#stopped: boolean = false;
	#broken: boolean = false;
	#compositeFailures: number = 0;
	// consecutive stats windows in which the effect published fewer frames than the camera
	// delivered; bounded so a machine that cannot keep up stops pretending it can
	#behindWindows: number = 0;
	// whether this run has already said it cannot keep up; the user is told once, not
	// every time the counter fills again
	#slowdownReported: boolean = false;
	#recoveryUsed: boolean = false;
	// frames of the interval the effect put out, and frames it failed to compose. Both are
	// reset with the rest of the interval below: a counter that keeps running while every
	// other field in the event restarts describes a different span than the numbers next to
	// it, and one failed frame would then read as a failing pipeline for the rest of the call
	#processedFrames: number = 0;
	#droppedFrames: number = 0;
	#segmentationMs: number = 0;
	// segmentation runs on every Nth frame under the adaptive interval, so the average has to be
	// taken over the runs and not over the frames: dividing by frames reports a 40 ms model as 8 ms
	#segmentationRuns: number = 0;
	#writtenFrames: number = 0;
	#rejectedWrites: number = 0;
	#statsStartedAt: number = 0;
	#arrivedFrames: number = 0;

	// the composed pixels, reused across frames: the VideoFrame constructor copies what it is
	// given, so the same buffer serves every frame
	#readbackBuffer: Uint8Array | null = null;

	#skippedFrames: number = 0;
	#pendingWrites: number = 0;
	#lastFrameAt: number = 0;
	#frameGapMaxMs: number = 0;
	#renderMs: number = 0;
	#renderMaxMs: number = 0;
	#convertMs: number = 0;
	#convertMaxMs: number = 0;
	#readWaitMs: number = 0;
	#readWaitMaxMs: number = 0;
	#writeWaitMs: number = 0;
	// the writes that number belongs to: a frame dropped before the writer, or one whose write
	// is still in flight when the interval closes, has no waiting to average in
	#completedWrites: number = 0;
	#writeWaitMaxMs: number = 0;
	#enginePromise: Promise<void> | null = null;
	// bumped by every teardown: an engine whose init resolves after it must destroy itself
	// instead of landing in #engine, where the next create would overwrite it and leak its
	// wasm, gpu and model resources with no handle left to destroy them by
	#engineGeneration: number = 0;
	// cancels the load in progress. It belongs to the engine generation and not to the pipeline
	// run: a load that outlived its pipeline keeps going in the pool and serves the next one warm
	#engineLoadController: AbortController | null = null;
	// adaptive segmentation cadence: 1 = every frame, grows with the observed GPU queue lag
	#segmentInterval: number = 1;
	#framesSinceSegment: number = 0;
	// bumped by every recycle: an init that resumes after its pipeline was recycled must not
	// report ready or start piping the dead streams it was given
	#runId: number = 0;

	constructor()
	{
		scope.addEventListener('message', (event: MessageEvent) => this.#handleMessage(event.data));
	}

	#handleMessage(data: any): void
	{
		switch (data?.type)
		{
			case WorkerCommand.probe:
				void this.#probe(data.payload);
				break;
			case WorkerCommand.init:
				void this.#init(data.payload);
				break;
			case WorkerCommand.setMode:
				void this.#setMode(data.payload.mode);
				break;
			case WorkerCommand.setBackground:
				this.#compositor?.setBackground(data.payload.background ?? null);
				break;
			case WorkerCommand.stop:
				this.#stop();
				break;
			case WorkerCommand.recycle:
				this.#recycle();
				break;
			default:
				break;
		}
	}

	async #init(payload: WorkerInitPayload): Promise<void>
	{
		const { readable, writable, assetsBasePath, modelVersion, mode, width, height } = payload;
		const runId = this.#runId;
		this.#assetsBasePath = assetsBasePath;
		this.#modelVersion = modelVersion;
		this.#mode = mode;

		if (!this.#ensureCompositor())
		{
			return;
		}

		(this.#compositor as WebglCompositor).setSize(width, height);

		try
		{
			await this.#ensureEngine();
		}
		catch (error)
		{
			if (runId !== this.#runId || this.#stopped)
			{
				return;
			}

			// a pipeline that cannot segment must not report ready: silently passing raw
			// frames through would betray the effect state the UI shows to the user
			this.#postError(error, true);

			return;
		}

		if (runId !== this.#runId || this.#stopped)
		{
			return;
		}

		this.#statsStartedAt = performance.now();
		this.#post(WorkerEvent.ready, {});
		this.#startProcessing(readable, writable);
	}

	// a recycled worker - and a worker that has just measured this machine - arrives with its
	// compositor and engine alive: only the streams and the sizes are new, and the expensive
	// setup is skipped. Returns whether a compositor is available; a failure is already reported.
	#ensureCompositor(): boolean
	{
		if (this.#compositor)
		{
			return true;
		}

		try
		{
			this.#compositor = new WebglCompositor();
			this.#compositor.onContextLost = () => this.#handleContextLost();
		}
		catch (error)
		{
			this.#postError(error, true);

			return false;
		}

		return true;
	}

	/**
	 * Measures this machine on a synthetic scene. It runs in the pipeline worker rather than in a
	 * worker of its own so that the engine it loads is the engine the effect then uses: a probe
	 * that terminated its worker made the user pay the wasm, model and GPU-delegate warm-up twice,
	 * the second time with the camera already waiting. The compositor is built here too, so what
	 * is measured is the segmentation of a real pipeline and not of a lone segmenter.
	 */
	async #probe(payload: ProbeRunPayload): Promise<void>
	{
		const { assetsBasePath, modelVersion, frames, width, height } = payload;
		this.#assetsBasePath = assetsBasePath;
		this.#modelVersion = modelVersion;

		if (!this.#ensureCompositor())
		{
			return;
		}

		(this.#compositor as WebglCompositor).setSize(width, height);
		// an engine is only built for a mode that composes: Off would skip the very load being measured
		this.#mode = BlurMode.Soft;

		try
		{
			await this.#ensureEngine();
			if (!this.#engine)
			{
				throw new Error('Probe engine is unavailable');
			}

			// the caller budgets loading and measuring apart, so it has to know where one ends
			this.#post(WorkerEvent.probeReady, {});

			const avgFrameMs = await measureFramePath(
				this.#engine,
				this.#compositor as WebglCompositor,
				width,
				height,
				frames,
			);

			// the mask and the background of the measurement are not the pipeline's: the worker goes
			// on to serve one, and it must start from a clean compositor
			this.#compositor?.clearStoredMask();
			this.#post(WorkerEvent.probeResult, { avgFrameMs });
		}
		catch (error)
		{
			this.#postError(error, true);
		}
	}

	#startProcessing(readable: ReadableStream, writable: WritableStream): void
	{
		// captured per run: a pipe torn down by a recycle must not surface its abort
		// as an error of the pipeline that reuses this worker afterwards
		const signal = this.#abortController.signal;

		void this.#pumpFrames(readable, writable, signal);
	}

	/**
	 * Hand-rolled pipe instead of pipeThrough/pipeTo. The sink of the output track lives in the
	 * main realm, so every write costs a message round trip whose latency grows with the main
	 * thread load - in a group call it reaches hundreds of milliseconds. Waiting for the sink to
	 * accept a frame before reading the next one would tie the capture rate to that latency
	 * (one frame per round trip), which is what froze the self view. Frames are handed over with
	 * a small window of writes in flight instead, and the ones that do not fit are dropped: a
	 * stale frame is worth less than a fresh one, and the camera keeps being drained either way.
	 */
	async #pumpFrames(readable: ReadableStream, writable: WritableStream, signal: AbortSignal): Promise<void>
	{
		const reader = readable.getReader();
		const writer = writable.getWriter();

		signal.addEventListener('abort', () => {
			reader.cancel().catch(() => {});
			writer.abort().catch(() => {});
		}, { once: true });

		try
		{
			while (!signal.aborted && !this.#stopped)
			{
				const readStartedAt = performance.now();
				const { value: frame, done } = await reader.read();
				if (done)
				{
					break;
				}

				const readWait = performance.now() - readStartedAt;
				this.#readWaitMs += readWait;
				this.#readWaitMaxMs = Math.max(this.#readWaitMaxMs, readWait);

				this.#trackArrival();

				// the sink already holds a full window: this frame will never be shown, so it is
				// dropped before any GPU work is spent on it. Composing it first would put
				// segmentation, blending and a canvas-to-VideoFrame copy on a GPU that is already
				// the reason the sink is slow - the camera is still drained, just for free
				if (this.#pendingWrites >= MaxPendingWrites)
				{
					frame.close();
					this.#skippedFrames++;
					this.#reportStats();

					continue;
				}

				const output = this.#transformFrame(frame);
				this.#reportStats();
				if (!output)
				{
					continue;
				}

				this.#pendingWrites++;
				const writeStartedAt = performance.now();
				writer.write(output)
					.then(() => true)
					.catch(() => false)
					.then((accepted) => {
						// The sink closes a frame it accepted, but a write the generator rejected -
						// a torn-down track, a recycled pipeline - leaves it holding a native video
						// buffer until the collector gets to it, and the camera pool is what runs
						// out. close() is idempotent, so the accepted frames are safe to close too.
						output.close();

						// recycle() zeroes the counter and swaps the controller, so a write left
						// in flight by the previous run must not settle against the new one: its
						// decrement would drive the counter negative and disable the window
						if (signal !== this.#abortController.signal)
						{
							return;
						}

						this.#pendingWrites--;

						// only a frame the sink took is a frame the other side can see, so the output
						// rate counts acceptances. A rejected write is swallowed here - the track it
						// belonged to is already gone - and counting it would let a sink that rejects
						// everything report a healthy rate while nothing leaves the pipeline
						if (!accepted)
						{
							this.#rejectedWrites++;

							return;
						}

						this.#writtenFrames++;
						const writeWait = performance.now() - writeStartedAt;
						this.#writeWaitMs += writeWait;
						this.#completedWrites++;
						this.#writeWaitMaxMs = Math.max(this.#writeWaitMaxMs, writeWait);
					});
			}
		}
		catch (error)
		{
			if (!this.#stopped && !signal.aborted)
			{
				this.#postError(error, true);
			}
		}
	}

	// the inter-arrival gap separates a starved source (camera or upstream back-pressure)
	// from a slow transform: a large gap with a fast render means frames never arrived
	#trackArrival(): void
	{
		const now = performance.now();
		if (this.#lastFrameAt > 0)
		{
			this.#frameGapMaxMs = Math.max(this.#frameGapMaxMs, now - this.#lastFrameAt);
		}
		this.#lastFrameAt = now;
		this.#arrivedFrames++;
	}

	// the composed pixels as a frame the sinks can take as they are handed it, instead of a
	// texture whose copy they have to pull off the GPU themselves - see readInto
	#createOutput(frame: any): any
	{
		const compositor = this.#compositor as WebglCompositor;
		const size = compositor.readSize;

		if (this.#readbackBuffer?.byteLength !== size)
		{
			this.#readbackBuffer = new Uint8Array(size);
		}

		if (!compositor.readInto(this.#readbackBuffer))
		{
			return null;
		}

		return new scope.VideoFrame(this.#readbackBuffer, {
			format: 'RGBA',
			codedWidth: compositor.readWidth,
			codedHeight: compositor.readHeight,
			timestamp: frame.timestamp,
		});
	}

	#transformFrame(frame: any): any
	{
		let output = null;
		let failure: unknown = null;

		// an engine destroyed by a lost WebGL context comes back asynchronously, and the frames
		// arriving in between must not be composed: passthrough is what would show the room the
		// user chose to hide. They are dropped instead, and recovery that never finishes ends in
		// revertToOff, where passthrough becomes honest again
		const enginePending = this.#mode !== BlurMode.Off && !this.#engine?.isReady;

		if (!this.#broken && this.#compositor && !enginePending)
		{
			try
			{
				const renderStartedAt = performance.now();
				this.#renderFrame(frame);
				const renderFinishedAt = performance.now();
				output = this.#createOutput(frame);

				// render (GL calls incl. segmentation) is timed apart from the handover of the
				// pixels, which is the half that used to be spent somewhere it could not be seen
				const convertFinishedAt = performance.now();
				const renderTime = renderFinishedAt - renderStartedAt;
				const convertTime = convertFinishedAt - renderFinishedAt;
				this.#renderMs += renderTime;
				this.#renderMaxMs = Math.max(this.#renderMaxMs, renderTime);
				this.#convertMs += convertTime;
				this.#convertMaxMs = Math.max(this.#convertMaxMs, convertTime);
			}
			catch (error)
			{
				output = null;
				failure = error;
			}
		}

		if (output)
		{
			frame.close();
			this.#compositeFailures = 0;
			this.#processedFrames++;

			return output;
		}

		this.#droppedFrames++;

		// with the effect already off on both sides an unprocessed frame is exactly what the
		// user asked for, and it also keeps the camera alive while the pipeline winds down
		if (this.#mode === BlurMode.Off)
		{
			return frame;
		}

		// hiding the background is the whole point of the feature, so a frame that failed to
		// compose must not go out as-is and show the room the user chose to hide. Frames are
		// dropped instead - and if the failure persists the mode is switched off for real, so
		// the picture comes back with an interface that no longer claims an effect is on
		frame.close();

		// waiting for the engine is not a compositing failure: spending the budget here would
		// switch the effect off in the middle of a recovery that is still on its way
		if (enginePending)
		{
			return null;
		}

		this.#compositeFailures++;

		if (this.#compositeFailures >= MaxCompositeFailures)
		{
			this.#compositeFailures = 0;
			this.#revertToOff(failure ?? new Error('background compositing failed'));
		}

		return null;
	}

	#renderFrame(frame: any): void
	{
		const compositor = this.#compositor as WebglCompositor;
		compositor.setSize(frame.displayWidth, frame.displayHeight);

		// the engine is guaranteed ready here: the caller drops the frame otherwise
		if (this.#mode === BlurMode.Off)
		{
			compositor.renderPassthrough(frame);

			return;
		}

		this.#framesSinceSegment++;
		if (this.#framesSinceSegment >= this.#segmentInterval || !compositor.hasStoredMask)
		{
			this.#framesSinceSegment = 0;
			const startedAt = performance.now();
			const mask = (this.#engine as SegmentationEngine).segmentFrame(frame, startedAt);
			const segmentationTime = performance.now() - startedAt;
			this.#segmentationMs += segmentationTime;
			this.#segmentationRuns++;

			// a segmentation that eats into the frame budget is run on fewer frames instead of
			// stalling the pipeline: the rest are composed with the stored mask of the last one
			this.#segmentInterval = Math.min(
				SegmentationMaxInterval,
				Math.max(1, Math.round(segmentationTime / SegmentationBudgetMs)),
			);

			if (mask)
			{
				try
				{
					compositor.storeMask(mask);
				}
				finally
				{
					// an unclosed mask keeps mediapipe's frame resources alive until GC,
					// which is enough to starve the camera buffer pool
					mask.close();
				}
			}
		}

		// A mode that hides the room needs a mask to hide it with. Without one the compositor
		// only blits the frame through, and that is the very picture the user asked to keep out
		// of the call - a segmentation that came back empty must not become a way to publish it.
		// So it counts as a compositing failure like any other: the frame is dropped, and a
		// failure that persists switches the effect off, where an untouched picture is honest.
		if (!compositor.render(frame, this.#mode))
		{
			throw new Error('the frame could not be composed with a segmentation mask');
		}
	}

	async #setMode(mode: BlurModeValue): Promise<void>
	{
		const runId = this.#runId;
		this.#mode = mode;

		if (mode === BlurMode.Off)
		{
			// The engine is not released here. Switching the effect off is usually followed by the
			// pipeline being taken down and this worker parked in the warm pool - and a worker parked
			// without its engine is warm in name only: turning the effect back on would load the wasm,
			// the model and the delegate again, with the camera waiting through all of it. Idle it
			// costs nothing: no frame is segmented while the mode is off. It goes with the worker -
			// on stop, on a lost context, or when the pool lets the worker go.
			this.#compositor?.clearStoredMask();

			return;
		}

		try
		{
			await this.#ensureEngine();
		}
		catch (error)
		{
			if (runId === this.#runId && !this.#stopped)
			{
				this.#revertToOff(error);
			}
		}
	}

	async #ensureEngine(): Promise<void>
	{
		if (this.#mode === BlurMode.Off || this.#engine || !this.#compositor)
		{
			return;
		}

		// deduplicated: a recycled worker whose engine is still loading must let the next
		// pipeline await the same load instead of starting a second one
		await (this.#enginePromise ?? this.#startEngineLoad());

		// A load can end without leaving an engine behind: the effect was switched off while it
		// ran, so what it built belonged to a generation nobody wants any more and was released.
		// If the effect is back on by the time it lands, nothing else would start another one -
		// the frame loop only waits for an engine, it never asks for one - and the pipeline would
		// drop every frame while the interface shows the effect as running.
		if (this.#wantsEngine() && !this.#engine && !this.#stopped && !this.#enginePromise)
		{
			await this.#startEngineLoad();
		}
	}

	// read through a call on purpose: the mode can change across the awaits above, and reading
	// the field inline would be judged against what it was known to be before them
	#wantsEngine(): boolean
	{
		return this.#mode !== BlurMode.Off;
	}

	/**
	 * Starts the one load in progress. However it ends - an engine, an error, or an engine
	 * released to a switch made while it ran - it stops being that load: the next caller must
	 * not await a settled promise as if it were still going to produce something.
	 */
	#startEngineLoad(): Promise<void>
	{
		const promise = this.#createEngine();
		this.#enginePromise = promise;
		// the swallowed rejection is only there so a load nobody awaits does not surface as an
		// unhandled one; whoever awaits the promise itself still sees the error
		promise.finally(() => {
			if (this.#enginePromise === promise)
			{
				this.#enginePromise = null;
			}
		}).catch(() => {});

		return promise;
	}

	async #createEngine(): Promise<void>
	{
		const generation = this.#engineGeneration;
		// the binary is several megabytes, and a load whose generation was torn down must not keep
		// downloading and inflating for nobody
		const loadController = new AbortController();
		this.#engineLoadController = loadController;
		const signal = loadController.signal;
		const engine = new SegmentationEngine({
			assetsBasePath: this.#assetsBasePath,
			modelVersion: this.#modelVersion,
			canvas: (this.#compositor as WebglCompositor).canvas,
			signal,
		});
		try
		{
			await engine.init();
		}
		catch (error)
		{
			// A load that was cancelled is not a load that failed. The effect was switched off, or
			// the worker taken down, while the model was still coming: nobody is waiting for this
			// engine any more. Reported as a failure it would be reported as a fatal one - the
			// pipeline stops, and the capture layer takes the camera down with it. Choosing "no
			// background" during a slow load would put the camera out instead of bringing back the
			// plain one, which is the opposite of what was asked for.
			if (signal.aborted || generation !== this.#engineGeneration || this.#stopped || this.#mode === BlurMode.Off)
			{
				engine.destroy();

				return;
			}

			throw error;
		}
		finally
		{
			if (this.#engineLoadController === loadController)
			{
				this.#engineLoadController = null;
			}
		}

		// The worker was taken down while this was loading: what it built belongs to nobody, and
		// this is the only place that can still release it. An effect merely switched off is not
		// that case - the engine is kept, and the next switch on has it ready.
		if (generation !== this.#engineGeneration || this.#stopped)
		{
			engine.destroy();

			return;
		}

		this.#engine = engine;
	}

	#destroyEngine(): void
	{
		// a create still in flight belongs to the generation being torn down here; forgetting
		// its promise is not enough, because its engine would still be assigned when it lands
		this.#engineGeneration++;
		this.#engineLoadController?.abort();
		this.#engineLoadController = null;
		this.#engine?.destroy();
		this.#engine = null;
		this.#enginePromise = null;
	}

	// the running pipeline stays alive in passthrough, but the effect state must follow:
	// the main side is told to switch the mode off instead of pretending the effect is on
	#revertToOff(error: unknown): void
	{
		this.#mode = BlurMode.Off;
		this.#destroyEngine();
		this.#postError(error, false);
		this.#post(WorkerEvent.modeReverted, {});
	}

	#handleContextLost(): void
	{
		this.#destroyEngine();

		if (this.#recoveryUsed || !this.#compositor?.recover())
		{
			this.#broken = true;
			this.#postError(new Error('WebGL context lost'), true);

			return;
		}

		this.#recoveryUsed = true;
		this.#ensureEngine().catch((error) => this.#revertToOff(error));
	}

	#reportStats(): void
	{
		const now = performance.now();
		const elapsed = now - this.#statsStartedAt;
		if (elapsed < StatsIntervalMs)
		{
			return;
		}

		const fps = Math.round((this.#writtenFrames * 1000) / elapsed);
		const inputFps = Math.round((this.#arrivedFrames * 1000) / elapsed);

		this.#post(WorkerEvent.stats, {
			fps,
			inputFps,
			processedFrames: this.#processedFrames,
			droppedFrames: this.#droppedFrames,
			segmentationMs: this.#segmentationRuns > 0 ? this.#segmentationMs / this.#segmentationRuns : 0,
			segmentationRuns: this.#segmentationRuns,
			skippedFrames: this.#skippedFrames,
			frameGapMaxMs: Math.round(this.#frameGapMaxMs),
			renderMs: this.#processedFrames > 0 ? this.#renderMs / this.#processedFrames : 0,
			renderMaxMs: Math.round(this.#renderMaxMs),
			convertMs: this.#processedFrames > 0 ? this.#convertMs / this.#processedFrames : 0,
			convertMaxMs: Math.round(this.#convertMaxMs),
			readWaitMaxMs: Math.round(this.#readWaitMaxMs),
			writeWaitMs: this.#completedWrites > 0 ? this.#writeWaitMs / this.#completedWrites : 0,
			writeWaitMaxMs: Math.round(this.#writeWaitMaxMs),
			rejectedWrites: this.#rejectedWrites,
		});

		this.#trackKeepUp(fps, inputFps);

		this.#statsStartedAt = now;
		this.#processedFrames = 0;
		this.#droppedFrames = 0;
		this.#writtenFrames = 0;
		this.#rejectedWrites = 0;
		this.#segmentationMs = 0;
		this.#segmentationRuns = 0;
		this.#arrivedFrames = 0;
		this.#skippedFrames = 0;
		this.#frameGapMaxMs = 0;
		this.#renderMs = 0;
		this.#renderMaxMs = 0;
		this.#convertMs = 0;
		this.#convertMaxMs = 0;
		this.#readWaitMs = 0;
		this.#readWaitMaxMs = 0;
		this.#writeWaitMs = 0;
		this.#writeWaitMaxMs = 0;
		this.#completedWrites = 0;
	}

	/**
	 * Frames the camera delivered and the effect could not put out: a GPU that cannot compose in
	 * time drops them in the transform, a busy main thread drops them at the sink window. Either
	 * way the participants get a stuttering picture, and switching the effect off is what gives
	 * them a smooth one back - the raw track goes to the sender without the worker round trip.
	 *
	 * This is what the pre-call probe cannot do: it measures a synthetic scene at a fixed size,
	 * while the pipeline runs the camera at the size the call negotiated, next to everything else
	 * the machine is doing. A machine that passed the gate and then cannot hold the rate is
	 * caught here, on the real thing, and several windows in a row are required so that one busy
	 * second does not cost the user their background.
	 */
	#trackKeepUp(fps: number, inputFps: number): void
	{
		// a pipeline waiting for its engine to come back drops every frame by design: that is the
		// recovery path judging itself, not this machine failing to compose
		if (
			this.#mode === BlurMode.Off
			|| this.#engine?.isReady !== true
			|| inputFps < KeepUpMinInputFps
			|| fps >= inputFps * KeepUpRatio
			|| this.#isSinkBound()
		)
		{
			this.#behindWindows = 0;

			return;
		}

		this.#behindWindows++;

		if (this.#behindWindows < KeepUpWindows)
		{
			return;
		}

		this.#behindWindows = 0;

		// The frames that do go out are composed - what suffers is their rate, not the hiding.
		// Switching the effect off here would trade a stuttering picture for an exposed room,
		// which is not a trade this code gets to make on the quiet: the effect was chosen to
		// hide something. So the pipeline keeps composing and says so, once, and switching it
		// off stays where it belongs - with the person who can see both sides of the trade.
		if (this.#slowdownReported)
		{
			return;
		}

		this.#slowdownReported = true;
		this.#post(WorkerEvent.slowdown, { fps, inputFps });
	}

	/**
	 * Whether the rate of this interval was set at the writer rather than by the transform. The two
	 * look the same from the output rate alone and mean opposite things: a transform that cannot
	 * compose fast enough is this machine failing, while frames piling up at a sink that will not
	 * take them is not something dropping the effect returns a single frame from. Telling the user
	 * the effect cannot keep up there points them at the one part that is demonstrably working -
	 * segmentation and rendering are measured per frame, and they are in single-digit ms.
	 *
	 * The two are told apart by where the frames went: the ones this interval never handed over
	 * because the write window was full, against everything the source delivered and the transform
	 * did not put out.
	 */
	#isSinkBound(): boolean
	{
		const lost = this.#arrivedFrames - this.#writtenFrames;

		return lost > 0 && this.#skippedFrames + this.#rejectedWrites >= lost / 2;
	}

	// releases the streams of the finished pipeline but keeps the compositor and the engine, loaded
	// or still loading: the next init on this worker skips the wasm, model and delegate warm-up cost
	#recycle(): void
	{
		if (this.#stopped)
		{
			return;
		}

		this.#runId++;
		this.#abortController.abort();
		this.#abortController = new AbortController();
		this.#compositor?.setBackground(null);
		this.#compositor?.clearStoredMask();
		// consecutive failures belong to the run that had them: a pipeline stopped a couple of
		// failures short of the limit would hand the next one a spent budget, and the effect it
		// starts would be switched off for good by a single hiccup. The one recovery from a lost
		// WebGL context is spent the same way: a worker that used it once would otherwise take the
		// first loss in the next call for a second one and kill the effect outright.
		this.#compositeFailures = 0;
		this.#recoveryUsed = false;
		this.#behindWindows = 0;
		this.#slowdownReported = false;
		this.#processedFrames = 0;
		this.#droppedFrames = 0;
		this.#segmentationMs = 0;
		this.#segmentationRuns = 0;
		this.#writtenFrames = 0;
		this.#rejectedWrites = 0;
		this.#arrivedFrames = 0;
		this.#skippedFrames = 0;
		this.#pendingWrites = 0;
		this.#lastFrameAt = 0;
		this.#frameGapMaxMs = 0;
		this.#renderMs = 0;
		this.#renderMaxMs = 0;
		this.#convertMs = 0;
		this.#convertMaxMs = 0;
		this.#readWaitMs = 0;
		this.#readWaitMaxMs = 0;
		this.#writeWaitMs = 0;
		this.#writeWaitMaxMs = 0;
		this.#completedWrites = 0;
		this.#segmentInterval = 1;
		this.#framesSinceSegment = 0;
	}

	#stop(): void
	{
		if (this.#stopped)
		{
			return;
		}

		this.#stopped = true;
		this.#abortController.abort();
		this.#destroyEngine();
		this.#compositor?.destroy();
		this.#compositor = null;
		scope.close();
	}

	#postError(error: unknown, fatal: boolean): void
	{
		this.#post(WorkerEvent.error, {
			message: error instanceof Error ? error.message : String(error),
			fatal,
		});
	}

	#post(type: string, payload: Record<string, any>): void
	{
		scope.postMessage({ type, payload });
	}
}

void new PipelineWorker();

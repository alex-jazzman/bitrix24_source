import { AssetsBasePath, BlurMode, MODEL_VERSION, WorkerCommand, WorkerEvent, WorkerPath } from '../const';
import type { BlurModeValue, PipelineOptions, PipelineStats } from '../types';

// MediaStreamTrackProcessor / MediaStreamTrackGenerator are Chromium-only
// and are missing from the bundled TS DOM lib, hence the any-typed access below.
const globalScope: any = globalThis;

export class WorkerPipeline
{
	#inputTrack: MediaStreamTrack;
	#outputTrack: MediaStreamTrack | null = null;
	#worker: Worker | null = null;
	#warmWorker: Worker | null = null;
	#mode: BlurModeValue;
	#background: ImageBitmap | null;
	#onError: PipelineOptions['onError'];
	#onStats: PipelineOptions['onStats'];
	#onModeReverted: PipelineOptions['onModeReverted'];
	#onSlowdown: PipelineOptions['onSlowdown'];
	#stopped: boolean = false;
	// whether the source track belongs to the pipeline. It does only once start() has handed its
	// frames to the worker: a start that failed gives the camera back to the caller alive.
	#ownsInput: boolean = false;
	#isReady: boolean = false;
	#fatal: boolean = false;
	#ready: Promise<void>;
	#resolveReady: () => void = () => {};
	#rejectReady: (error: Error) => void = () => {};
	#messageListener = (event: MessageEvent): void => this.#handleWorkerMessage(event.data);
	#errorListener = (): void => {
		const error = new Error('Background blur worker failed');
		this.#fatal = true;
		this.#rejectReady(error);
		this.#onError(error, true);
	};

	static isSupported(): boolean
	{
		return typeof globalScope.MediaStreamTrackProcessor !== 'undefined'
			&& typeof globalScope.MediaStreamTrackGenerator !== 'undefined'
			&& typeof globalScope.OffscreenCanvas !== 'undefined'
			&& typeof globalScope.VideoFrame !== 'undefined'
			&& typeof globalScope.Worker !== 'undefined';
	}

	constructor(options: PipelineOptions)
	{
		this.#inputTrack = options.track;
		this.#mode = options.mode;
		this.#background = options.background;
		this.#onError = options.onError;
		this.#onStats = options.onStats;
		this.#onModeReverted = options.onModeReverted;
		this.#onSlowdown = options.onSlowdown;
		this.#warmWorker = options.worker ?? null;

		this.#ready = new Promise((resolve, reject) => {
			this.#resolveReady = resolve;
			this.#rejectReady = reject;
		});
		// a caller that does not wait for the readiness must not turn its rejection into an unhandled one
		this.#ready.catch(() => {});
	}

	get inputTrack(): MediaStreamTrack
	{
		return this.#inputTrack;
	}

	// Settles when the worker has its compositor and its segmentation model up, which is when the
	// output track starts carrying composed frames.
	whenReady(): Promise<void>
	{
		return this.#ready;
	}

	get outputTrack(): MediaStreamTrack | null
	{
		return this.#outputTrack;
	}

	// tells an init failure apart from a failure on frames the pipeline was already composing
	get isReady(): boolean
	{
		return this.#isReady;
	}

	/**
	 * Either the pipeline runs and owns the source track, or this throws having taken nothing:
	 * the camera handed in is still live, and what to do without the effect is the caller's
	 * decision. The worker is built first because it is the one step a policy can refuse
	 * outright - a Content-Security-Policy blocking the script, an exhausted worker limit -
	 * and the source must not be consumed before that is known.
	 */
	start(): MediaStreamTrack
	{
		this.#worker = this.#warmWorker ?? new Worker(WorkerPath);
		this.#warmWorker = null;
		this.#worker.addEventListener('message', this.#messageListener);
		this.#worker.addEventListener('error', this.#errorListener);

		let processor = null;
		let generator = null;
		try
		{
			processor = new globalScope.MediaStreamTrackProcessor({ track: this.#inputTrack });
			generator = new globalScope.MediaStreamTrackGenerator({ kind: 'video' });
			this.#transfer(processor, generator);
		}
		catch (error)
		{
			// the transfer never happened, so these are still ours to release; the source track is
			// not ours at all, and stop() is told as much by #ownsInput staying false
			WorkerPipeline.#discard(processor, generator);

			throw error;
		}

		if (this.#background)
		{
			this.setBackground(this.#background);
			this.#background = null;
		}

		this.#outputTrack = generator;
		// the frames of the source go to the worker from here on: releasing the camera is the
		// pipeline's job now, and stop() is where it happens
		this.#ownsInput = true;

		return generator;
	}

	// releases what a failed start had already built. Every step is best-effort: the failure is
	// already on its way to the caller and must not be replaced by one from the cleanup.
	static #discard(processor: any, generator: any): void
	{
		try
		{
			generator?.stop();
		}
		catch
		{
			// nothing left to do about it
		}

		try
		{
			void processor?.readable?.cancel();
		}
		catch
		{
			// nothing left to do about it
		}
	}

	// hands the source and the sink to the worker. Both streams are transferred, so this runs
	// exactly once, and a failure in it leaves the pipeline holding nothing of the caller.
	#transfer(processor: any, generator: any): void
	{
		const settings = this.#inputTrack.getSettings();

		this.#worker?.postMessage(
			{
				type: WorkerCommand.init,
				payload: {
					readable: processor.readable,
					writable: generator.writable,
					assetsBasePath: WorkerPipeline.#getAssetsBasePath(),
					modelVersion: MODEL_VERSION,
					mode: this.#mode,
					width: settings.width ?? 640,
					height: settings.height ?? 480,
				},
			},
			[processor.readable, generator.writable],
		);
	}

	setMode(mode: BlurModeValue): void
	{
		this.#mode = mode;
		this.#worker?.postMessage({ type: WorkerCommand.setMode, payload: { mode } });
	}

	// the bitmap is detached by the transfer, callers must pass a copy they own
	setBackground(background: ImageBitmap | null): void
	{
		if (!this.#worker)
		{
			this.#background = background;

			return;
		}

		this.#worker.postMessage(
			{ type: WorkerCommand.setBackground, payload: { background } },
			background ? [background] : [],
		);
	}

	/**
	 * Tears the pipeline down. With `recycle` a healthy worker is not terminated but handed back
	 * to the caller with its loaded engine intact, ready to serve the next pipeline without
	 * paying the wasm and model warm-up again; an unhealthy worker is terminated regardless.
	 */
	stop(options: { recycle?: boolean } = {}): Worker | null
	{
		if (this.#stopped)
		{
			return null;
		}

		this.#stopped = true;
		this.#rejectReady(new Error('Background blur pipeline stopped'));

		const worker = this.#worker;
		this.#worker = null;
		this.#background?.close();
		this.#background = null;
		this.#outputTrack?.stop();
		// a start that never got as far as taking the source leaves it to the caller: it is the
		// camera they are still holding, and stopping it here would hand them back a dead track
		if (this.#ownsInput)
		{
			this.#inputTrack.stop();
		}

		if (!worker)
		{
			return null;
		}

		worker.removeEventListener('message', this.#messageListener);
		worker.removeEventListener('error', this.#errorListener);

		// a not-yet-ready worker is recyclable on purpose: an init that outlived the caller's
		// timeout keeps loading in the pool and serves the next attempt warm
		if (options.recycle === true && !this.#fatal)
		{
			worker.postMessage({ type: WorkerCommand.recycle });

			return worker;
		}

		worker.postMessage({ type: WorkerCommand.stop });
		worker.terminate();

		return null;
	}

	#handleWorkerMessage(data: any): void
	{
		if (this.#stopped)
		{
			return;
		}

		if (data?.type === WorkerEvent.ready)
		{
			this.#isReady = true;
			this.#resolveReady();

			return;
		}

		if (data?.type === WorkerEvent.error)
		{
			const error = new Error(data.payload.message);
			if (data.payload.fatal === true)
			{
				this.#fatal = true;
				this.#rejectReady(error);
			}

			this.#onError(error, data.payload.fatal === true);

			return;
		}

		if (data?.type === WorkerEvent.stats)
		{
			this.#onStats?.(data.payload as PipelineStats);

			return;
		}

		if (data?.type === WorkerEvent.slowdown)
		{
			this.#onSlowdown?.(data.payload?.fps, data.payload?.inputFps);

			return;
		}

		if (data?.type === WorkerEvent.modeReverted)
		{
			this.#mode = BlurMode.Off;
			this.#onModeReverted?.();
		}
	}

	static #getAssetsBasePath(): string
	{
		// the worker resolves wasm and model urls against the portal origin
		return `${globalScope.location.origin}${AssetsBasePath}`;
	}
}

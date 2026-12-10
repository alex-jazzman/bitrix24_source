import {
	AssetsBasePath,
	MODEL_VERSION,
	PROBE_VERSION,
	NegativeVerdictTtlMs,
	ProbeFrameHeight,
	ProbeFrameWidth,
	ProbeMeasureTimeoutMs,
	ProbeWarmupTimeoutMs,
	StorageKeyProbeVerdict,
	WebBackgroundDefaults,
	WorkerCommand,
	WorkerEvent,
	WorkerPath,
} from './const';
import type { ProbeVerdict, WebBackgroundSettings } from './types';

type StoredVerdict = ProbeVerdict & { key: string };

// what a measurement carries when it was called off rather than beaten by the machine
const ProbeInterrupted = 'BackgroundProbeInterrupted';

const fnv1a = (value: string): string => {
	let hash = 2166136261;
	for (let index = 0; index < value.length; index++)
	{
		hash ^= value.charCodeAt(index);
		hash = Math.imul(hash, 16777619);
	}

	return (hash >>> 0).toString(36);
};

// a different renderer, core count or model makes the stored measurement meaningless, and so do
// the server-side probe settings: the same machine passes or fails depending on how many frames
// are measured and how strict the threshold is, so a verdict taken under other settings is stale.
// The probe version covers the same thing from the other side - what the number even means
export const buildProbeCacheKey = (
	rendererString: string,
	cores: number,
	modelVersion: string = MODEL_VERSION,
	probeFrames: number = WebBackgroundDefaults.probeFrames,
	probeThresholdMs: number = WebBackgroundDefaults.probeThresholdMs,
	probeVersion: string = PROBE_VERSION,
): string => {
	return fnv1a(
		`${rendererString}|${cores}|${modelVersion}|${probeFrames}|${probeThresholdMs}|${probeVersion}`,
	);
};

export const isVerdictExpired = (verdict: ProbeVerdict, now: number = Date.now()): boolean => {
	return verdict.final && !verdict.passed && now - verdict.at > NegativeVerdictTtlMs;
};

export const readVerdict = (cacheKey: string): ProbeVerdict | null => {
	let stored: StoredVerdict | null = null;
	try
	{
		stored = JSON.parse(window.localStorage.getItem(StorageKeyProbeVerdict) ?? 'null');
	}
	catch
	{
		// storage is unavailable or holds a broken value, the session measures again
		return null;
	}

	if (!stored || stored.key !== cacheKey || typeof stored.at !== 'number')
	{
		return null;
	}

	const verdict: ProbeVerdict = {
		passed: stored.passed === true,
		final: stored.final === true,
		avgFrameMs: Number.isFinite(stored.avgFrameMs) ? Number(stored.avgFrameMs) : 0,
		at: stored.at,
	};

	return isVerdictExpired(verdict) ? null : verdict;
};

export const storeVerdict = (cacheKey: string, verdict: ProbeVerdict): void => {
	try
	{
		window.localStorage.setItem(StorageKeyProbeVerdict, JSON.stringify({ key: cacheKey, ...verdict }));
	}
	catch
	{
		// incognito and blocked storage keep the verdict in memory for this session only
	}
};

type Measurement = { avgFrameMs: number, worker: Worker };

// Where a worker that survived the measurement is handed over. The pool that keeps it lives in
// the service, and the probe is driven by the gate, so the two are wired through here rather than
// by giving the gate a dependency on the service.
type WarmWorkerSink = (worker: Worker) => void;
let warmWorkerSink: WarmWorkerSink | null = null;

export const setWarmWorkerSink = (sink: WarmWorkerSink | null): void => {
	warmWorkerSink = sink;
};

const measureInWorker = (frames: number, signal?: AbortSignal): Promise<Measurement> => {
	return new Promise((resolve, reject) => {
		// a reader that left before the run even started costs nothing at all
		if (signal?.aborted === true)
		{
			reject(new Error('Background blur probe was abandoned'));

			return;
		}

		const worker = new Worker(WorkerPath);
		let timerId: number = 0;

		// the worker outlives a successful measurement, so the probe has to let go of it
		// completely: a listener left behind would take the messages of the pipeline that
		// reuses it for probe failures and terminate a perfectly healthy worker
		const detach = (): void => {
			window.clearTimeout(timerId);
			document.removeEventListener('visibilitychange', handleVisibilityChange);
			signal?.removeEventListener('abort', handleAbort);
			worker.removeEventListener('message', handleMessage);
			worker.removeEventListener('error', handleError);
		};

		const armTimer = (timeoutMs: number, message: string): void => {
			window.clearTimeout(timerId);
			timerId = window.setTimeout(() => fail(message), timeoutMs);
		};

		// Called off, not failed. The gate counts measurements that could not run, and two of
		// them retire the effect for a week - so a closed dialog and a tab put in the background
		// must not look like a machine unable to load the engine. Marked on the error the way
		// the capture layer marks a withheld stream, because the reason has to survive the
		// rejection that carries it.
		const interrupt = (message: string): void => {
			const reason = new Error(message);
			reason.name = ProbeInterrupted;

			detach();
			worker.terminate();
			reject(reason);
		};

		const fail = (message: string): void => {
			detach();
			worker.terminate();
			reject(new Error(message));
		};

		const handleMessage = (event: MessageEvent): void => {
			const { type, payload } = event.data ?? {};
			if (type === WorkerEvent.probeReady)
			{
				// the engine is up: what is left is pure measurement and must not drag on
				armTimer(ProbeMeasureTimeoutMs, 'Background blur probe timed out');

				return;
			}

			if (type === WorkerEvent.probeResult)
			{
				detach();
				resolve({ avgFrameMs: payload.avgFrameMs, worker });

				return;
			}

			if (type === WorkerEvent.error)
			{
				fail(payload?.message ?? 'Background blur probe failed');
			}
		};

		const handleError = (): void => fail('Background blur probe worker failed');

		const handleVisibilityChange = (): void => {
			if (document.hidden)
			{
				interrupt('Background blur probe was interrupted');
			}
		};

		// nobody is waiting for the answer any more: without this the worker went on downloading
		// and compiling 11 MB of wasm and then held a warm engine, all for a dialog already closed
		const handleAbort = (): void => interrupt('Background blur probe was abandoned');

		worker.addEventListener('message', handleMessage);
		worker.addEventListener('error', handleError);
		document.addEventListener('visibilitychange', handleVisibilityChange);
		signal?.addEventListener('abort', handleAbort);
		armTimer(ProbeWarmupTimeoutMs, 'Background blur probe engine load timed out');

		worker.postMessage({
			type: WorkerCommand.probe,
			payload: {
				assetsBasePath: `${window.location.origin}${AssetsBasePath}`,
				modelVersion: MODEL_VERSION,
				frames,
				width: ProbeFrameWidth,
				height: ProbeFrameHeight,
			},
		});
	});
};

export const runProbe = async (settings: WebBackgroundSettings, signal?: AbortSignal): Promise<ProbeVerdict> => {
	if (document.hidden)
	{
		return { passed: false, final: false, avgFrameMs: 0, at: Date.now() };
	}

	try
	{
		const { avgFrameMs, worker } = await measureInWorker(settings.probeFrames, signal);
		const passed = avgFrameMs <= settings.probeThresholdMs;

		// a machine that failed will not run the effect, so its warm engine is only memory:
		// tens of megabytes pinned for a pipeline that is never going to start
		if (passed && warmWorkerSink)
		{
			warmWorkerSink(worker);
		}
		else
		{
			worker.terminate();
		}

		return { passed, final: true, avgFrameMs, at: Date.now() };
	}
	catch (error)
	{
		// Nothing was decided and nothing is counted, exactly as for a tab that was already
		// hidden when the probe was asked for: the dialog was closed or the tab went away
		// mid-measurement, and the next open measures again on a machine that was never
		// actually asked.
		if (error instanceof Error && error.name === ProbeInterrupted)
		{
			return { passed: false, final: false, avgFrameMs: 0, at: Date.now() };
		}

		console.error('BackgroundBlur: probe failed', error);

		// Not the same "nothing was decided" as a hidden tab: this one could not run at all -
		// the worker, the wasm behind it or the model would not load. The gate counts these,
		// because a machine that cannot run the measurement cannot run the effect either.
		return { passed: false, final: false, avgFrameMs: 0, at: Date.now(), error: true };
	}
};

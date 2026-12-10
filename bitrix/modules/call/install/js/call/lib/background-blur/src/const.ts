export const BlurMode = Object.freeze({
	Off: 'off',
	Soft: 'soft',
	Hard: 'hard',
	Image: 'image',
});

// The web dialog follows the window it is opened in and scrolls inside itself, so only a window too
// narrow for the preview and a gallery item keeps it out.
export const MinDialogViewportWidth = 360;

export const StorageKey = 'bx-call-settings-background-blur-mode';
export const StorageKeyImageUrl = 'bx-call-settings-background-blur-image-url';
export const StorageKeyImageId = 'bx-call-settings-background-blur-image-id';
export const StorageKeyImageIsVideo = 'bx-call-settings-background-blur-is-video';
export const StorageKeyProbeVerdict = 'bx-call-settings-background-blur-probe-verdict';

export const AssetsBasePath = '/bitrix/js/call/lib/background-blur/assets';

// The gzipped wasm binary, served under a name no part of which reads as wasm or gzip: a server
// that recognised either would decode or re-encode the bytes the worker inflates itself.
export const PackedWasmFileName = 'vision_wasm_internal-gzip.bin';

// bump to invalidate cached model/wasm assets
export const MODEL_VERSION = '1';

// The worker bundle carries the same cache buster as the assets: it is the half of the pair that
// knows how to load them, and a stale one paired with re-vendored assets fails the effect.
export const WorkerPath = `/bitrix/js/call/lib/background-blur/src/worker/dist/pipeline-worker.bundle.js?v=${MODEL_VERSION}`;

// Bump when the probe changes WHAT it measures. It is part of the verdict cache key, so a
// stored pass or fail describing an older measurement is discarded instead of being trusted.
// Kept apart from MODEL_VERSION on purpose: that one also versions the asset urls, and the
// assets are served immutable, so bumping it would cost everyone a 3.4 MB re-download of the
// packed binary - and the whole 11.8 MB wherever the fallback path is the one that runs.
export const PROBE_VERSION = '2';
// Measurements that could not run at all before the effect is refused for good. One may be a
// hiccup - an asset that did not arrive, a worker that lost a race with a reload. Two in a row
// is the machine answering, and it has to be answered back: a stored effect waiting for a
// measurement that never comes leaves the camera off with no way to switch the effect off.
export const MaxProbeFailures = 2;

export const BackgroundDialogEvent = Object.freeze({
	requestClose: 'CallBackgroundDialog::requestClose',
	// the dialog brings a preview of its own. Whoever is showing the same camera outside a
	// call - the lobby - steps aside while it is open: two captures of one device mean two
	// ISP pipelines side by side, and on a device that allows only one, the dialog gets none.
	opened: 'CallBackgroundDialog::opened',
	closed: 'CallBackgroundDialog::closed',
});

// Raised once a measurement has decided whether this machine can run the effect. The answer of
// the gate changes with it, and it changes in the middle of a call - the first open of the
// gallery is what measures an unmeasured machine. Everything already offering the feature has
// no other way of learning that it is gone.
export const AvailabilityEvent = Object.freeze({
	onVerdict: 'CallBackgroundBlur::onAvailabilityVerdict',
});

export const BackgroundErrorType = Object.freeze({
	// the worker never brought its compositor and the segmentation model up
	Model: 'model',
	// the chosen background image could not be decoded
	Image: 'image',
	// a running pipeline failed on the frames it was already composing
	Processing: 'processing',
	// the pipeline composes, but slower than the camera delivers
	Performance: 'performance',
	// the machine was measured and cannot run the effect, and a stored one had to be dropped
	Unavailable: 'unavailable',
});

export const WorkerCommand = Object.freeze({
	// measures this machine on a synthetic scene; the worker keeps the engine it warmed up
	probe: 'probe',
	init: 'init',
	setMode: 'setMode',
	setBackground: 'setBackground',
	stop: 'stop',
	recycle: 'recycle',
});

export const WorkerEvent = Object.freeze({
	ready: 'ready',
	// the probe engine is loaded and warm; from here on the probe only measures frames
	probeReady: 'probeReady',
	probeResult: 'probeResult',
	error: 'error',
	stats: 'stats',
	modeReverted: 'modeReverted',
	// the effect is composing, but not fast enough to keep up with the camera
	slowdown: 'slowdown',
});

export const StatsIntervalMs = 1000;
export const WatchdogIntervalMs = 1000;
// how long a recycled worker keeps its loaded engine waiting for the next pipeline
export const WarmWorkerTtlMs = 3 * 60 * 1000;
// How long the picture of a stored Image mode is given to arrive. The capture waits for this
// load before the pipeline is even built, and neither a fetch nor a video element brings a
// deadline of its own: without one, a request that never settles holds a camera that is already
// captured and publishes nothing. What runs out here falls back to blur, which is what a picture
// that cannot be fetched does anyway - and it happens well inside the budget of the capture.
export const BackgroundLoadTimeoutMs = 10000;
// The longest side a background picture may keep. WebGL2 guarantees no more than 2048 px per
// texture side, and the catalogue carries intranet themes, which are allowed up to 5000: on a
// GPU at the guaranteed minimum the upload of such a picture fails with a GL error and no
// exception, so the effect goes on reporting it as applied while the participants see black.
// The bound sits below the guarantee and still far above the frame the picture is composed
// behind, so nothing visible is lost by scaling down to it.
export const MaxBackgroundTextureSize = 1920;
// segmentation time the pipeline tolerates per frame before it starts segmenting sparsely;
// above it every frame still gets composed, but with the stored mask of the last segmented one
export const SegmentationBudgetMs = 10;
// even when segmentation stays slow the mask is refreshed at least every N-th frame
export const SegmentationMaxInterval = 5;
// composed frames allowed in flight towards the track: the sink lives in the main realm, so a
// window of one would cap the pipeline at one frame per message round trip
export const MaxPendingWrites = 3;

// consecutive compositing failures tolerated before the effect is switched off for real: while
// they are being counted no frame leaves the pipeline, so the hidden background stays hidden
export const MaxCompositeFailures = 5;

// The gate measures a synthetic scene at one size before the call. What the pipeline then gets
// is the camera, at whatever size the call negotiates and next to whatever else the machine is
// doing - which no measurement taken beforehand can stand in for. These bound the other half of
// the check, the one made where the truth is: a pipeline that keeps losing the frames the camera
// delivers tells the user so, once, and goes on composing - dropping the effect would trade a
// stuttering picture for the room it was chosen to hide, which is their call and not this code's.
// A source that delivers almost nothing is judged by nothing - the starvation is not ours, and
// neither are frames the writer would not take (see #isSinkBound).
export const KeepUpRatio = 0.6;
export const KeepUpWindows = 5;
export const KeepUpMinInputFps = 10;

export const GateReason = Object.freeze({
	Flag: 'flag',
	Desktop: 'desktop',
	Browser: 'browser',
	Renderer: 'renderer',
	Cores: 'cores',
	Memory: 'memory',
	Webgl2: 'webgl2',
	// the window realm cannot hand frames to a worker: no insertable streams, no wasm
	Pipeline: 'pipeline',
});

// used until the server sends its own `webBackground` block
export const WebBackgroundDefaults = Object.freeze({
	enabled: false,
	minCores: 4,
	minMemoryGb: 4,
	rendererDenylist: ['swiftshader', 'llvmpipe', 'basic render'],
	probeFrames: 25,
	probeThresholdMs: 40,
});

// a machine may be busy at the moment of the measurement, so a negative verdict expires
export const NegativeVerdictTtlMs = 7 * 24 * 60 * 60 * 1000;

// The size the probe composes at. It is not the size the call runs at, and it is not meant to be:
// the number the probe produces is an index of this machine, read against probeThresholdMs, and the
// two were calibrated together at this size. Measured on a development machine where the effect runs
// without complaint, the same probe returns ~7 ms at 640x480 and 50-95 ms at 1280x720 - the synthetic
// scene has to be drawn and uploaded per frame, and that cost grows far faster than the pixel count.
// Raising the size without re-deriving the threshold would therefore reject machines the effect works
// on perfectly well. What the call actually negotiates is checked where it can be checked honestly -
// on the running pipeline, see KeepUpRatio.
export const ProbeFrameWidth = 640;
export const ProbeFrameHeight = 480;
// loading the engine and measuring frames are budgeted apart: warm-up depends on the network and
// on a cold cache, and on the fallback path also on how the server serves the wasm (no
// application/wasm means no streaming compile), while the measurement itself must be quick. One
// shared budget made a slow download look like a slow machine and switched the feature off on a
// perfectly capable one
export const ProbeWarmupTimeoutMs = 90000;
export const ProbeMeasureTimeoutMs = 10000;
// the first frame carries model and shader warm-up cost and is not measured
export const ProbeWarmupFrames = 1;
// frames are measured at video rate rather than back to back: the burst used to compete with
// decoding and drawing the call the user is looking at while the gallery opens
export const ProbeFrameIntervalMs = 33;

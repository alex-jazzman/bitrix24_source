import { BackgroundErrorType, BlurMode, GateReason } from './const';

export type BlurModeValue = typeof BlurMode[keyof typeof BlurMode];

// a background request that lost to a newer one is not a failed load: the caller must not treat
// being overtaken as "this picture is unavailable" and change the mode because of it
export type BackgroundLoadResult = 'loaded' | 'failed' | 'superseded';

export type BackgroundErrorTypeValue = typeof BackgroundErrorType[keyof typeof BackgroundErrorType];

export type BackgroundErrorEvent = {
	type: BackgroundErrorTypeValue,
	message: string,
	fatal: boolean,
};

export type GateReasonValue = typeof GateReason[keyof typeof GateReason];

export type ImageBackground = {
	url: string,
	id: string,
	isVideo: boolean,
};

export type SegmentationMask = {
	texture: WebGLTexture,
	width: number,
	height: number,
	close: () => void,
};

export type PipelineOptions = {
	track: MediaStreamTrack,
	mode: BlurModeValue,
	background: ImageBitmap | null,
	onError: (error: Error, fatal: boolean) => void,
	onStats?: (stats: PipelineStats) => void,
	onModeReverted?: () => void,
	onSlowdown?: (fps: number, inputFps: number) => void,
	// a recycled worker with a loaded engine; a fresh one is spawned when absent
	worker?: Worker | null,
};

export type PipelineStats = {
	// rate the output track accepted frames at - what the other side actually sees. A frame
	// counts once the sink took it, so a rejected or still pending write is not a frame out
	fps: number,
	// rate the source delivers frames at; below fps target with a fast render it points upstream
	inputFps: number,
	// frames of this interval the effect put out, and frames it could not compose
	processedFrames: number,
	droppedFrames: number,
	// average of the segmentation runs of the interval, not of all frames: the adaptive interval
	// means most frames reuse the stored mask and never run the model
	segmentationMs: number,
	segmentationRuns: number,
	// frames of this interval dropped unrendered because the sink had a full window in flight
	skippedFrames: number,
	// worst gap between frames arriving at the transform, ms
	frameGapMaxMs: number,
	// GL rendering time (segmentation included): average and worst per interval, ms
	renderMs: number,
	renderMaxMs: number,
	// canvas-to-VideoFrame conversion time: an implicit GPU sync shows up here, ms
	convertMs: number,
	convertMaxMs: number,
	// worst wait for the source to hand over the next frame, ms
	readWaitMaxMs: number,
	// wait for the sink to accept a frame: back-pressure from encoder and local video, ms
	writeWaitMs: number,
	writeWaitMaxMs: number,
	// writes the sink refused: a track torn down under the running pipeline shows up here
	rejectedWrites: number,
};

export type WorkerInitPayload = {
	readable: ReadableStream,
	writable: WritableStream,
	assetsBasePath: string,
	modelVersion: string,
	mode: BlurModeValue,
	width: number,
	height: number,
};

export type ModeChangeEvent = {
	mode: BlurModeValue,
	backgroundImageId: string,
	// the pipeline failed and the effect was switched off without the user asking for it
	automatic: boolean,
};

export type WebBackgroundSettings = {
	enabled: boolean,
	minCores: number,
	minMemoryGb: number,
	rendererDenylist: string[],
	probeFrames: number,
	probeThresholdMs: number,
};

export type GateEnvironment = {
	isDesktop: boolean,
	isChromium: boolean,
	rendererString: string,
	cores: number,
	// null when navigator.deviceMemory is not exposed by the browser
	memoryGb: number | null,
	hasWebgl2: boolean,
	// MediaStreamTrackProcessor / Generator and WebAssembly, all in the window realm: the
	// probe runs in a worker and never touches them, so it cannot answer for them
	hasFramePipeline: boolean,
};

export type StaticCheckDetails = {
	rendererString: string,
	cores: number,
	memory: number | null,
};

export type StaticCheckResult = {
	passed: boolean,
	reason: GateReasonValue | null,
	details: StaticCheckDetails,
};

// `final: false` means the measurement was interrupted and has to be repeated
export type ProbeVerdict = {
	passed: boolean,
	final: boolean,
	avgFrameMs: number,
	at: number,
	// the measurement did not fail to finish, it failed to run - see runProbe
	error?: boolean,
};

export type ProbeRunPayload = {
	assetsBasePath: string,
	modelVersion: string,
	frames: number,
	width: number,
	height: number,
};

/* eslint-disable */
type BlurModeValue = typeof BX.Call.Lib.BlurMode[keyof typeof BX.Call.Lib.BlurMode];

type ImageBackground = {
	url: string;
	id: string;
	isVideo: boolean;
};

type ProcessOptions = {
	readyTimeoutMs?: number;
	signal?: AbortSignal;
};

type StaticCheckResult = {
	passed: boolean;
	reason: GateReasonValue | null;
	details: StaticCheckDetails;
};

type GateReasonValue = typeof BX.Call.Lib.GateReason[keyof typeof BX.Call.Lib.GateReason];

type StaticCheckDetails = {
	rendererString: string;
	cores: number;
	memory: number | null;
};

type ProbeVerdict = {
	passed: boolean;
	final: boolean;
	avgFrameMs: number;
	at: number;
	error?: boolean;
};

type ModeChangeEvent = {
	mode: BlurModeValue;
	backgroundImageId: string;
	automatic: boolean;
};

type PipelineStats = {
	fps: number;
	inputFps: number;
	processedFrames: number;
	droppedFrames: number;
	segmentationMs: number;
	segmentationRuns: number;
	skippedFrames: number;
	frameGapMaxMs: number;
	renderMs: number;
	renderMaxMs: number;
	convertMs: number;
	convertMaxMs: number;
	readWaitMaxMs: number;
	writeWaitMs: number;
	writeWaitMaxMs: number;
	rejectedWrites: number;
};

type BackgroundErrorEvent = {
	type: BackgroundErrorTypeValue;
	message: string;
	fatal: boolean;
};

type BackgroundErrorTypeValue = typeof BX.Call.Lib.BackgroundErrorType[keyof typeof BX.Call.Lib.BackgroundErrorType];

declare namespace BX.Call.Lib {
	const backgroundBlurService: BackgroundBlurService;

	class BackgroundBlurService {
		constructor();
		get mode(): BlurModeValue;
		get isEnabled(): boolean;
		/**
		 * A measurement is still owed and the effect still wanted. The service reads as disabled in
		 * both cases - a probe holds the mode off for its own duration, and an interrupted one parks
		 * it - so the capture layer has nothing else to tell those apart from an effect switched off.
		 *
		 * A probe under way counts: a second capture starting in that window - a camera switched
		 * mid-measurement - would otherwise read the dropped mode as "no effect wanted" and publish
		 * the room raw behind a stored mode that is still waiting for its verdict.
		 */
		get hasPendingProbedMode(): boolean;
		get backgroundImageId(): string;
		/**
		 * The picture being composed right now, or null when the effect is not an image. Callers that
		 * have to put it back - the dialog's Cancel - cannot rely on finding it in the gallery: the
		 * catalogue request can fail, and an item can leave the catalogue entirely.
		 */
		get backgroundImage(): ImageBackground | null;
		get hasActivePipelines(): boolean;
		setMode(mode: BlurModeValue): void;
		/**
		 * A mode the code picked on the user's behalf: a probe that came back negative, an effect that
		 * had to be dropped. Marked automatic so the funnel does not read it as a choice somebody made.
		 */
		setModeAutomatically(mode: BlurModeValue): void;
		/**
		 * Says that this machine cannot run the effect, for the paths that find that out without
		 * measuring: a browser missing what the pipeline needs, a renderer on the denylist, a bar
		 * raised by an administrator. The stored choice is dropped by the caller and the camera
		 * publishes the room - the same outcome a failed probe has, and the same thing to say.
		 */
		reportUnavailable(reason: string): void;
		/**
		 * Resolves to whether the picture is the one being composed now. A caller that shows it as
		 * chosen needs that answer: the selection has to follow the service, not the click.
		 */
		setImageBackground(imageBackground: ImageBackground): Promise<boolean>;
		/**
		 * Measures the machine when a stored mode asks for the effect but nothing has been measured
		 * here yet. Resolves to whether a verdict was reached - not to what it said. The capture
		 * waits for this before it publishes anything, and it has to tell a machine that was
		 * measured and refused, where raw video is honest, from one where nothing was decided at
		 * all, where publishing raw would quietly break the promise the stored mode carries.
		 *
		 * A machine the probe rejects has its mode switched off for real.
		 */
		ensureProbedMode(): Promise<boolean>;
		isSupported(): boolean;
		processStream(stream: MediaStream, options?: ProcessOptions): Promise<MediaStream>;
		processTrack(track: MediaStreamTrack, options?: ProcessOptions): Promise<MediaStreamTrack>;
		isProcessedTrack(track: MediaStreamTrack | null | void): boolean;
		/**
		 * The camera a processed track is composed from, or null for anything else. A composed track is
		 * a MediaStreamTrackGenerator, and a generator answers getSettings() with a device id and
		 * nothing else - no width, no height, whatever is flowing through it. Callers that need the
		 * frame size of what they are publishing have to ask the capture, and this is the way to it.
		 *
		 * A copy handed over through adoptTrackClone() answers the same way as the track it was made
		 * from: what the publication holds is usually a clone, not the pipeline's own output.
		 */
		getSourceTrack(track: MediaStreamTrack | null | void): MediaStreamTrack | null;
		/**
		 * Carries what is known about a processed track over to a copy of it.
		 *
		 * clone() answers with a new track object of its own, and the pipeline knows only the one it
		 * writes into - so a cloned composed track looks to getSourceTrack() like any foreign track,
		 * and the size behind the effect becomes unreachable exactly where it is needed: the call
		 * layer clones the capture before publishing it. Whoever makes such a copy says so here.
		 *
		 * Anything that is not a composed track is ignored, so this is safe to call on every clone.
		 */
		adoptTrackClone(original: MediaStreamTrack | null | void, clone: MediaStreamTrack | null | void): void;
		/**
		 * The frame size of a track, looking behind the effect when there is one.
		 *
		 * Published on a composed track's own settings the camera looked like a sub-480p source, which
		 * buys a single 120 kbps simulcast layer where the same camera unprocessed gets three and a
		 * megabit - and sends the server layer sizes computed from an undefined width.
		 *
		 * A size that cannot be established is left undefined for the caller to default, the same way
		 * getSettings() leaves it.
		 */
		getTrackFrameSize(track: MediaStreamTrack | null | void): {
			width?: number;
			height?: number;
		};
		stopByOutputTrack(track: MediaStreamTrack): boolean;
		stopAll(): void;
		/**
		 * Drops the worker held for the next pipeline. Called when whoever might have started one is
		 * gone - the dialog closed without a choice - so an idle engine does not pin tens of megabytes
		 * for the rest of its time to live. A running effect keeps its own worker and is untouched.
		 */
		releaseWarmWorker(): void;
	}

	const BlurMode: Readonly<{
		Off: "off";
		Soft: "soft";
		Hard: "hard";
		Image: "image";
	}>;

	const BackgroundBlurEvent: Readonly<{
		onModeChange: "CallBackgroundBlur::onModeChange";
		onError: "CallBackgroundBlur::onError";
		onStats: "CallBackgroundBlur::onStats";
	}>;

	/**
	 * Whether a picture may be composed at all. Gallery backgrounds are portal assets, so anything
	 * cross-origin in the storage is a planted value - and a picture the loader could not fetch under
	 * that rule has no business being offered either, which is why the gallery screens its catalogue
	 * with this very predicate rather than one of its own.
	 */
	const isAllowedBackgroundUrl: (url: string) => boolean;

	class AvailabilityGate {
		static checkStatic(): StaticCheckResult;
		/**
		 * Whether the item belongs in the menu. A machine nobody measured yet counts as available:
		 * the probe runs when the dialog is opened, and hiding the feature until then would hide it
		 * from everyone on their first call.
		 *
		 * The window check lives here rather than at the call sites: every entry point that offers the
		 * item - camera menu, dialog, onboarding - has to apply it, and one that forgets leaves a
		 * reachable popup over a track nothing processes.
		 */
		static isAvailableForMenu(): boolean;
		/**
		 * Whether this machine can run the effect at all: the static screening passed and no
		 * measurement rejected it. The window size is deliberately not part of it - capture and the
		 * re-publication that follows a mode change must keep working on a narrowed window, or an
		 * effect switched off there would leave the published track in the pipeline forever.
		 */
		static isUsable(): boolean;
		/**
		 * Whether a measurement on this very machine backs the effect. Stricter than the menu check
		 * on purpose: starting the pipeline off a stored preference alone would put the full load on
		 * a device that was never measured - after a model bump, a hardware change or a cleared key.
		 */
		static isProven(): boolean;
		/**
		 * Whether the page can hold the dialog. Only the width counts: the dialog scrolls inside itself,
		 * and a page cut short by docked developer tools or a high zoom is still an ordinary window. A
		 * phone browser has no room for it at any size. Not part of isProven() on purpose - an effect
		 * already running must survive the window being narrowed, it is only the dialog that cannot.
		 */
		static fitsViewport(): boolean;
		static getCachedVerdict(): ProbeVerdict | null;
		/**
		 * A measurement is shared by everyone who asks for it while it runs. A caller that can walk
		 * away - the dialog, which the user closes - passes a signal; when the last such caller is
		 * gone and nobody is holding the run unconditionally, the worker is stopped instead of
		 * spending another minute on wasm and a warm engine for an answer nobody will read.
		 */
		static ensureProbe(options?: {
			signal?: AbortSignal;
		}): Promise<ProbeVerdict>;
	}

	const GateReason: Readonly<{
		Flag: "flag";
		Desktop: "desktop";
		Browser: "browser";
		Renderer: "renderer";
		Cores: "cores";
		Memory: "memory";
		Webgl2: "webgl2";
		Pipeline: "pipeline";
	}>;

	const AvailabilityEvent: Readonly<{
		onVerdict: "CallBackgroundBlur::onAvailabilityVerdict";
	}>;

	const BackgroundDialogEvent: Readonly<{
		requestClose: "CallBackgroundDialog::requestClose";
		opened: "CallBackgroundDialog::opened";
		closed: "CallBackgroundDialog::closed";
	}>;

	const BackgroundErrorType: Readonly<{
		Model: "model";
		Image: "image";
		Processing: "processing";
		Performance: "performance";
		Unavailable: "unavailable";
	}>;
}

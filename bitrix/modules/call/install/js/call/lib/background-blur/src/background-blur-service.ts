import { Event, Loc } from 'main.core';
import { AvailabilityGate } from './availability-gate';
import { EventEmitter } from 'main.core.events';

import {
	BackgroundDialogEvent,
	BackgroundErrorType,
	BackgroundLoadTimeoutMs,
	BlurMode,
	MaxBackgroundTextureSize,
	StorageKey,
	StorageKeyImageId,
	StorageKeyImageIsVideo,
	StorageKeyImageUrl,
	WarmWorkerTtlMs,
	WatchdogIntervalMs,
} from './const';
import { WorkerPipeline } from './pipeline/worker-pipeline';
import { setWarmWorkerSink } from './probe';
import type {
	BackgroundErrorTypeValue,
	BackgroundLoadResult,
	BlurModeValue,
	ImageBackground,
} from './types';

export const BackgroundBlurEvent = Object.freeze({
	onModeChange: 'CallBackgroundBlur::onModeChange',
	onError: 'CallBackgroundBlur::onError',
	onStats: 'CallBackgroundBlur::onStats',
});

/**
 * How a picture has to be decoded to stay within what a texture can be, or null when it fits as
 * it is. Only one side is asked for: the decoder keeps the aspect ratio of the other.
 */
const textureBoundOptions = (width: number, height: number): ImageBitmapOptions | null => {
	if (Math.max(width, height) <= MaxBackgroundTextureSize)
	{
		return null;
	}

	return width >= height
		? { resizeWidth: MaxBackgroundTextureSize, resizeQuality: 'high' }
		: { resizeHeight: MaxBackgroundTextureSize, resizeQuality: 'high' };
};

// Name of the error a caller that waits for the pipeline gets when it never became ready.
export const InitFailedErrorName = 'BackgroundBlurInitFailed';

export type ProcessOptions = {
	// wait that long for the worker and the model before giving the effect up, in ms
	readyTimeoutMs?: number,
	// the caller no longer wants what it asked for: nothing is waited on any more and whatever
	// this call has already started is taken down. The camera it composes from is the caller's
	// to release - it is handed back the track it gave
	signal?: AbortSignal,
};

// the chosen picture is personal, and the intranet gallery can hold custom images, so an
// origin-wide key would hand the next account on a shared browser profile the background of
// the previous one - and publish it to their call
export const scopedStorageKey = (key: string): string => {
	return `${key}:${Number(Loc.getMessage('USER_ID')) || 0}`;
};

// incognito and blocked third-party storage throw on access, the session then
// keeps its settings in memory only
const readStorage = (key: string): string | null => {
	try
	{
		return window.localStorage.getItem(scopedStorageKey(key));
	}
	catch
	{
		return null;
	}
};

const writeStorage = (key: string, value: string): void => {
	try
	{
		window.localStorage.setItem(scopedStorageKey(key), value);
	}
	catch
	{
		// storage is unavailable, the value lives in memory for this session
	}
};

/**
 * Whether a picture may be composed at all. Gallery backgrounds are portal assets, so anything
 * cross-origin in the storage is a planted value - and a picture the loader could not fetch under
 * that rule has no business being offered either, which is why the gallery screens its catalogue
 * with this very predicate rather than one of its own.
 */
export const isAllowedBackgroundUrl = (url: string): boolean => {
	try
	{
		return new URL(url, window.location.origin).origin === window.location.origin;
	}
	catch
	{
		return false;
	}
};

export class BackgroundBlurService
{
	#mode: BlurModeValue;
	#pipelines: Set<WorkerPipeline> = new Set();

	// copies of composed tracks, mapped to the capture behind the effect - see adoptTrackClone.
	// Weak because the entry is worth exactly as long as the copy someone still holds
	#sourceByClone: WeakMap<MediaStreamTrack, MediaStreamTrack> = new WeakMap();
	#watchdogTimerId: number = 0;
	#background: ImageBitmap | null = null;
	// Which picture #background is. Not the same thing as the recorded url: the record follows a
	// selection only once its copies are delivered, so between the install and the delivery it
	// still names the picture before this one.
	#backgroundUrl: string = '';
	// whether the gallery is open; the picture is not let go of while it is - see
	// #releaseUnusedBackground
	#dialogOpen: boolean = false;
	#backgroundImageId: string = '';
	#backgroundPromise: Promise<BackgroundLoadResult> | null = null;
	// every background request gets a number: a slower earlier load must not overwrite the
	// picture chosen after it
	#backgroundRequestId: number = 0;
	// Who decided what the background state is: the request whose bitmap is installed as
	// #background, or the mode switch that moved away from pictures. Only that one may record a
	// selection. A newer request that took a ticket and then failed to load decided nothing -
	// the older picture is still the one composing, and the record has to point at it.
	#backgroundOwner: number = 0;
	#probeInFlight: Promise<boolean> | null = null;
	// what an interrupted probe put on hold: the mode is off while nothing composes, but the
	// measurement is still owed and the choice must not be lost with it
	#pendingProbedMode: BlurModeValue | null = null;
	#storedBackgroundUrl: string = '';
	#storedBackgroundIsVideo: boolean = false;
	#supported: boolean | null = null;
	// whether the stored settings of this user have been loaded; see #restoreSettings
	#restored: boolean = false;
	// Counts the decisions about the mode that were meant to last. A probe drops the mode for its
	// own duration and puts back what it started with - but only if nothing was decided while it
	// ran: a choice made in that window is newer than the one it is holding.
	#modeDecisions: number = 0;
	// What the picture now installed replaced, kept until it has actually reached the compositors.
	// A delivery that fails puts it back: without that the service would be left alone holding a
	// picture the pipelines, the id and the storage all know nothing about - and the next capture
	// would compose it against a selection that says something else.
	#replacedBackground: { bitmap: ImageBitmap | null, owner: number, url: string } | null = null;
	// Pictures overtaken while they were still provisional. They are nobody's fallback - no
	// pipeline, id or storage ever saw them - and they are closed when the transaction around
	// them ends rather than at once: a push that has not yet noticed it lost may still be
	// cloning one of them.
	#discardedBackgrounds: Array<ImageBitmap> = [];
	#warmWorker: Worker | null = null;
	#warmWorkerTimerId: number = 0;

	constructor()
	{
		// the probe runs in a pipeline worker and leaves it loaded; this is where it lands
		setWarmWorkerSink((worker: Worker) => this.#storeWarmWorker(worker));
		this.#mode = BlurMode.Off;

		// The gallery is where a mode is chosen, and while it is open the choice is in motion:
		// every click applies. Its closing is the moment the choice is made, and the moment a
		// picture nothing composes any more can be let go of.
		EventEmitter.subscribe(BackgroundDialogEvent.opened, () => {
			this.#dialogOpen = true;
		});
		EventEmitter.subscribe(BackgroundDialogEvent.closed, () => {
			this.#dialogOpen = false;
			this.#releaseUnusedBackground();
		});
	}

	/**
	 * Lets go of the picture once nothing composes it.
	 *
	 * A decoded picture is the most expensive thing this service owns - the bitmap here, a copy
	 * in every pipeline worker and the texture behind each of them - and a mode that is not
	 * Image uses none of it. Held to the end of the call, it is megabytes of RAM and VRAM for a
	 * picture nobody sees. Nothing is lost by dropping it: what the user chose lives in storage
	 * as a URL, and choosing a picture again loads it back.
	 *
	 * Not while the gallery is open, though. There the mode changes with every click, and
	 * someone comparing blur against their own picture would pay a decode for every glance
	 * back - so the release waits for the gallery to close, and for a switch made outside it
	 * happens at once.
	 *
	 * An install still waiting for its copies is left alone: the revert it may yet need is
	 * holding the picture it would go back to.
	 */
	#releaseUnusedBackground(): void
	{
		if (this.#dialogOpen || this.#mode === BlurMode.Image || !this.#background || this.#replacedBackground)
		{
			return;
		}

		this.#pipelines.forEach((pipeline) => pipeline.setBackground(null));
		this.#background.close();
		this.#background = null;
		this.#backgroundUrl = '';
	}

	/**
	 * Loads the settings of this user, once, on the first thing that needs them.
	 *
	 * Not in the constructor, because the constructor runs when the extension is imported and
	 * the settings are stored per user: a guest of a public conference is registered after
	 * that, and until they are, the id is zero. Reading then would scope the keys to a user
	 * that does not exist, while every later write lands under the real one - and the choice
	 * would be written where it is never read again.
	 */
	#restoreSettings(): void
	{
		if (this.#restored)
		{
			return;
		}

		this.#restored = true;

		const storedMode = readStorage(StorageKey);
		this.#mode = BackgroundBlurService.#isValidMode(storedMode) ? storedMode : BlurMode.Off;

		// the stored url is only remembered here: fetching it eagerly would fire a network
		// request on every page load for a value any same-origin script could have planted
		const storedUrl = readStorage(StorageKeyImageUrl);
		if (storedUrl && isAllowedBackgroundUrl(storedUrl))
		{
			this.#backgroundImageId = readStorage(StorageKeyImageId) ?? '';
			this.#storedBackgroundUrl = storedUrl;
			this.#storedBackgroundIsVideo = readStorage(StorageKeyImageIsVideo) === 'Y';
		}
		else if (this.#mode === BlurMode.Image)
		{
			this.#mode = BlurMode.Off;
		}
	}

	#ensureBackgroundLoaded(): Promise<BackgroundLoadResult> | null
	{
		if (!this.#backgroundPromise && this.#storedBackgroundUrl && !this.#background)
		{
			this.#backgroundPromise = this.#loadBackground(this.#storedBackgroundUrl, this.#storedBackgroundIsVideo);
		}

		return this.#backgroundPromise;
	}

	static #isValidMode(mode: string | null): mode is BlurModeValue
	{
		return Object.values(BlurMode).includes(mode as BlurModeValue);
	}

	get mode(): BlurModeValue
	{
		this.#restoreSettings();

		return this.#mode;
	}

	get isEnabled(): boolean
	{
		this.#restoreSettings();

		return this.#mode !== BlurMode.Off;
	}

	/**
	 * A measurement is still owed and the effect still wanted. The service reads as disabled in
	 * both cases - a probe holds the mode off for its own duration, and an interrupted one parks
	 * it - so the capture layer has nothing else to tell those apart from an effect switched off.
	 *
	 * A probe under way counts: a second capture starting in that window - a camera switched
	 * mid-measurement - would otherwise read the dropped mode as "no effect wanted" and publish
	 * the room raw behind a stored mode that is still waiting for its verdict.
	 */
	get hasPendingProbedMode(): boolean
	{
		return this.#pendingProbedMode !== null || this.#probeInFlight !== null;
	}

	get backgroundImageId(): string
	{
		this.#restoreSettings();

		return this.#mode === BlurMode.Image ? this.#backgroundImageId : '';
	}

	/**
	 * The picture being composed right now, or null when the effect is not an image. Callers that
	 * have to put it back - the dialog's Cancel - cannot rely on finding it in the gallery: the
	 * catalogue request can fail, and an item can leave the catalogue entirely.
	 */
	get backgroundImage(): ImageBackground | null
	{
		this.#restoreSettings();

		if (this.#mode !== BlurMode.Image || !this.#storedBackgroundUrl)
		{
			return null;
		}

		return {
			url: this.#storedBackgroundUrl,
			id: this.#backgroundImageId,
			isVideo: this.#storedBackgroundIsVideo,
		};
	}

	get hasActivePipelines(): boolean
	{
		return this.#pipelines.size > 0;
	}

	setMode(mode: BlurModeValue): void
	{
		this.#applyMode(mode, false, true);
	}

	/**
	 * A mode the code picked on the user's behalf: a probe that came back negative, an effect that
	 * had to be dropped. Marked automatic so the funnel does not read it as a choice somebody made.
	 */
	setModeAutomatically(mode: BlurModeValue): void
	{
		this.#applyMode(mode, true, true);
	}

	/**
	 * A request for the mode that is already showing. Nothing changes for the pipelines and there
	 * is no change to announce - but the request can still be a decision, and a decision has to
	 * settle what a changing one would.
	 *
	 * A probe holds the effect off while it runs and parks the mode it is measuring for; choosing
	 * "no background" in exactly that moment is a choice to keep it off, and without this the
	 * parked mode came back on the next capture and undid it. A picture still on its way is the
	 * same story: it took its ticket while the mode was already off, so nothing else invalidates
	 * it, and its late arrival would switch the mode to Image behind the decision just made.
	 */
	#settleUnchangedMode(mode: BlurModeValue, persist: boolean): void
	{
		// a detour, not a decision: the mode dropped for the duration of a probe settles nothing
		if (!persist)
		{
			return;
		}

		this.#modeDecisions++;
		this.#pendingProbedMode = null;
		writeStorage(StorageKey, mode);

		if (mode !== BlurMode.Image)
		{
			this.#revertBackground(this.#backgroundOwner);
			this.#backgroundRequestId++;
			this.#backgroundOwner = this.#backgroundRequestId;
			this.#backgroundPromise = null;
			this.#releaseUnusedBackground();
		}
	}

	// persist is what separates a decision from a detour: the mode dropped for the duration of a
	// probe must leave the stored preference alone, or a page closed mid-probe loses it for good
	#applyMode(mode: BlurModeValue, automatic: boolean, persist: boolean): void
	{
		// a decision is made against the settings of this user, not against the empty state the
		// constructor starts from - and it is written back under the same key they were read by
		this.#restoreSettings();

		if (!BackgroundBlurService.#isValidMode(mode))
		{
			return;
		}

		if (mode === this.#mode)
		{
			this.#settleUnchangedMode(mode, persist);

			return;
		}

		if (mode === BlurMode.Image)
		{
			const loading = this.#ensureBackgroundLoaded();
			if (!this.#background && !loading)
			{
				return;
			}

			if (!this.#background && loading)
			{
				void loading.then(() => {
					if (this.#background && this.#mode === BlurMode.Image)
					{
						void this.#pushBackground();
					}
				});
			}
		}

		this.#mode = mode;
		// a picture still loading belongs to a choice that has just been replaced: invalidating the
		// request here is what stops its late completion from switching the mode back to Image
		if (mode !== BlurMode.Image)
		{
			this.#backgroundRequestId++;
			// An install nobody has delivered yet goes back before this switch takes the background
			// state over. Afterwards it could not: the request that made it finds the state in other
			// hands and leaves it alone, and its picture would stay installed while the id, the
			// storage and the compositors are all still on the one before it.
			this.#revertBackground(this.#backgroundOwner);
			// and the switch owns the background state from here: a picture whose copies are already
			// on their way must not record itself over a mode chosen after it was asked for
			this.#backgroundOwner = this.#backgroundRequestId;
			this.#backgroundPromise = null;
		}

		if (persist)
		{
			// a decision, not a detour: whatever an interrupted probe was holding is void now
			this.#modeDecisions++;
			this.#pendingProbedMode = null;
			writeStorage(StorageKey, mode);
		}

		this.#pipelines.forEach((pipeline) => pipeline.setMode(mode));
		this.#releaseUnusedBackground();
		this.#emitModeChange(automatic);
	}

	/**
	 * Says that this machine cannot run the effect, for the paths that find that out without
	 * measuring: a browser missing what the pipeline needs, a renderer on the denylist, a bar
	 * raised by an administrator. The stored choice is dropped by the caller and the camera
	 * publishes the room - the same outcome a failed probe has, and the same thing to say.
	 */
	reportUnavailable(reason: string): void
	{
		this.#emitError(
			BackgroundErrorType.Unavailable,
			new Error(`the machine cannot run the effect: ${reason}`),
			false,
		);
	}

	/**
	 * Resolves to whether the picture is the one being composed now. A caller that shows it as
	 * chosen needs that answer: the selection has to follow the service, not the click.
	 */
	async setImageBackground(imageBackground: ImageBackground): Promise<boolean>
	{
		this.#restoreSettings();

		const { url, id, isVideo } = imageBackground;
		if (!url || !isAllowedBackgroundUrl(url))
		{
			return false;
		}

		// The whole selection is one transaction, and the ticket is taken before its first branch
		// rather than inside the load. A revert to a picture still held skipped the load entirely
		// and so invalidated nothing: A -> slow B -> Cancel restoring A let B arrive afterwards and
		// undo the undo. The ticket also outlives the awaits below, so a choice made while this one
		// is pushing bitmaps to the pipelines is not overwritten by its continuation.
		const requestId = ++this.#backgroundRequestId;

		// the bitmap of this very url is still held - a revert to the previous picture is the usual
		// way here - and going back to the network for it would make an undo fail on a hiccup.
		// Which picture is held is asked of the pictures themselves: matching the recorded url
		// instead sent the wrong one under the right identifier, because the record still names
		// the previous picture while the copies of a newer one are on their way. A -> B -> Cancel
		// went out as B under the id of A, and the dialog closed saying A.
		let result: BackgroundLoadResult = 'loaded';
		const held = this.#heldBackgroundFor(url);
		if (held && held === this.#background)
		{
			// nothing was loaded, but the picture already held is this request's own
			this.#backgroundOwner = requestId;
		}
		else
		{
			const adopted = held ? await this.#adoptHeldBackground(held, url, requestId) : null;
			if (adopted)
			{
				result = adopted;
			}
			else
			{
				this.#backgroundPromise = this.#loadBackground(url, isVideo, requestId);
				result = await this.#backgroundPromise;
			}
		}

		// a broken URL used to leave the previous bitmap on screen while the id, the storage and
		// the UI already pointed at the picture that never arrived. Being overtaken by a newer
		// choice ends here too - what gets recorded is the picture that is installed, and a
		// newer request that took the ticket and then failed to load never installed one
		if (result !== 'loaded' || requestId !== this.#backgroundOwner)
		{
			return false;
		}

		// The bitmaps reach the compositors first, and only a picture they actually hold is worth
		// recording. A clone that fails - memory pressure, a lost context - used to be swallowed
		// into a null background: the mode, the storage and the gallery went on pointing at the
		// picture while the shader fell back to blur, and nothing was reported anywhere.
		// A choice made while the copies were being taken is caught in there too: the push
		// delivers nothing once the picture it copied is no longer the installed one, so the
		// record below is out of reach for a request whose picture is not the one composing.
		if (!await this.#pushBackground())
		{
			// the compositors kept the picture they had, and so did the id and the storage: the
			// service goes back to it too, instead of being the only one that moved on
			this.#revertBackground(requestId);

			return false;
		}

		this.#settleBackground();

		this.#backgroundImageId = id;
		this.#storedBackgroundUrl = url;
		this.#storedBackgroundIsVideo = isVideo;

		writeStorage(StorageKeyImageUrl, url);
		writeStorage(StorageKeyImageId, id);
		writeStorage(StorageKeyImageIsVideo, isVideo ? 'Y' : 'N');
		writeStorage(StorageKey, BlurMode.Image);
		this.#mode = BlurMode.Image;

		this.#pipelines.forEach((pipeline) => pipeline.setMode(BlurMode.Image));
		this.#emitModeChange();

		return true;
	}

	/**
	 * Measures the machine when a stored mode asks for the effect but nothing has been measured
	 * here yet. Resolves to whether a verdict was reached - not to what it said. The capture
	 * waits for this before it publishes anything, and it has to tell a machine that was
	 * measured and refused, where raw video is honest, from one where nothing was decided at
	 * all, where publishing raw would quietly break the promise the stored mode carries.
	 *
	 * A machine the probe rejects has its mode switched off for real.
	 */
	ensureProbedMode(): Promise<boolean>
	{
		// a second capture must wait for the measurement the first one started, instead of being
		// told there is nothing to wait for and publishing its camera raw behind it
		if (!this.#probeInFlight)
		{
			this.#probeInFlight = this.#runProbedMode().finally(() => {
				this.#probeInFlight = null;
			});
		}

		return this.#probeInFlight;
	}

	async #runProbedMode(): Promise<boolean>
	{
		// The capture that asked for this holds the camera back until it answers, so nothing goes out
		// untouched while it runs - but the mode is still dropped for the duration: nothing composes
		// yet, and a stored mode left showing would promise an effect to the one person who cannot see
		// their own outgoing video. It is restored only if the machine passes, and the stored
		// preference is never touched: a page closed mid-probe keeps the choice for the next one.
		const desired = this.#pendingProbedMode ?? (this.isEnabled ? this.#mode : null);
		if (!desired)
		{
			// nothing asks for the effect any more: there is nothing to measure and nothing to wait for
			return true;
		}

		this.#pendingProbedMode = null;
		// what has been decided by the time this started; a decision made while it runs outranks the
		// mode this probe is holding for restoration
		const decisions = this.#modeDecisions;
		try
		{
			this.#applyMode(BlurMode.Off, true, false);

			const verdict = await AvailabilityGate.ensureProbe();
			if (!verdict.final)
			{
				// nothing was decided - a hidden tab, a dialog closed mid-measurement. The mode stays
				// off because that is the honest one while nothing composes, and the interrupted choice
				// is parked so the next capture picks the measurement up instead of quietly dropping
				// the effect until the page is reloaded
				this.#pendingProbedMode = desired;

				return false;
			}

			if (!verdict.passed)
			{
				// a machine that failed keeps the effect off for the next call too
				writeStorage(StorageKey, BlurMode.Off);
				// And it is said out loud. The choice being dropped here was made to keep this room out
				// of the call, and the camera is about to publish it: somebody who never opened the
				// gallery would otherwise learn that from the faces of the other participants. The
				// funnel hears it too - a machine refused after measuring is the outcome this feature
				// is judged by, and it used to be counted only when the dialog happened to be open.
				this.#emitError(
					BackgroundErrorType.Unavailable,
					new Error(`the machine cannot run the effect: ${verdict.avgFrameMs.toFixed(1)} ms per frame`),
					false,
				);

				return true;
			}

			// A mode chosen while the probe was running belongs to the user and outranks the restore.
			// Choosing the mode the probe had already dropped to counts too: it leaves nothing to see
			// in the mode itself, which is why the decision is counted rather than compared.
			if (this.#mode === BlurMode.Off && decisions === this.#modeDecisions)
			{
				this.#applyMode(desired, true, false);
			}

			return true;
		}
		catch (error)
		{
			console.error('BackgroundBlur: availability probe failed', error);
			this.#pendingProbedMode = desired;

			return false;
		}
	}

	isSupported(): boolean
	{
		if (this.#supported === null)
		{
			this.#supported = BackgroundBlurService.#detectSupport();
		}

		return this.#supported;
	}

	static #detectSupport(): boolean
	{
		if (!BackgroundBlurService.#isChromium() || !WorkerPipeline.isSupported() || typeof WebAssembly !== 'object')
		{
			return false;
		}

		try
		{
			return new OffscreenCanvas(1, 1).getContext('webgl2') !== null;
		}
		catch
		{
			return false;
		}
	}

	static #isChromium(): boolean
	{
		const brands = (navigator as any).userAgentData?.brands;
		if (Array.isArray(brands))
		{
			return brands.some((brand) => brand.brand === 'Chromium');
		}

		return /Chrome|Chromium|Edg/.test(navigator.userAgent) && !/OPR|Firefox/.test(navigator.userAgent);
	}

	async processStream(stream: MediaStream, options: ProcessOptions = {}): Promise<MediaStream>
	{
		const videoTrack = stream.getVideoTracks()[0];
		if (!videoTrack)
		{
			return stream;
		}

		const processedTrack = await this.processTrack(videoTrack, options);
		if (processedTrack === videoTrack)
		{
			return stream;
		}

		return new MediaStream([...stream.getAudioTracks(), processedTrack]);
	}

	/**
	 * Waits for the picture a capture in image mode needs before it builds anything. A blur mode
	 * has nothing to wait for and must not pay for a network fetch of an image it never draws.
	 *
	 * Answers whether the capture may go on: it may not when it was given up on while waiting.
	 */
	async #awaitBackgroundForCapture(signal?: AbortSignal): Promise<boolean>
	{
		if (this.#mode !== BlurMode.Image)
		{
			return true;
		}

		const result = await BackgroundBlurService.#untilAborted(this.#ensureBackgroundLoaded(), signal);
		if (result === 'aborted')
		{
			return false;
		}

		// the stored picture is gone - deleted, renamed, or behind a portal that no longer
		// answers. The compositor falls back to blurring either way, so the mode is brought in
		// line with what the participants actually see instead of promising a picture nobody gets.
		// A request the user overtook with another picture is not that case and changes nothing.
		// Neither is one they overtook by switching the effect off: the mode is read again
		// after the wait, so a failure that arrives late cannot turn the blur back on.
		if (result === 'failed' && this.#mode === BlurMode.Image)
		{
			this.#applyMode(BlurMode.Hard, true, true);
		}

		return true;
	}

	/**
	 * A pipeline started in image mode without a picture - the copy for it could not be made -
	 * and its compositor falls back to blurring. If the retry cannot make one either, the mode,
	 * the storage and the gallery are all promising a picture nobody composes, so the mode is
	 * brought in line with what goes out - exactly as it is when a stored picture fails to load.
	 */
	#retryUndeliveredBackground(): void
	{
		const owner = this.#backgroundOwner;
		void this.#pushBackground().then((delivered: boolean) => {
			// a picture chosen since brings its own delivery and its own verdict; this one has
			// nothing left to say about the mode
			if (delivered || owner !== this.#backgroundOwner || this.#mode !== BlurMode.Image)
			{
				return;
			}

			this.#applyMode(BlurMode.Hard, true, true);
		});
	}

	/**
	 * Builds the pipeline of one capture, with everything it reports back wired up. Nothing is
	 * started here and nothing is registered: a pipeline that fails to start must leave no trace
	 * behind, and that is the caller's to arrange - see processTrack.
	 */
	#createPipeline(track: MediaStreamTrack, mode: BlurModeValue, background: ImageBitmap | null): WorkerPipeline
	{
		const pipeline = new WorkerPipeline({
			track,
			mode,
			background,
			worker: this.#takeWarmWorker(),
			onError: (error: Error, fatal: boolean) => {
				// a consumer stopping the output track breaks the worker streams before the watchdog
				// notices; that is a routine teardown, not an effect failure to report
				const trackEnded = pipeline.outputTrack?.readyState === 'ended'
					|| pipeline.inputTrack.readyState === 'ended';
				if (trackEnded)
				{
					this.#stopPipeline(pipeline);

					return;
				}

				console.error('BackgroundBlur: pipeline error', error);
				this.#emitError(
					pipeline.isReady ? BackgroundErrorType.Processing : BackgroundErrorType.Model,
					error,
					fatal,
				);
				if (fatal)
				{
					this.#stopPipeline(pipeline);
					// the effect died with the pipeline. Leaving the mode on would show an effect
					// nobody composes any more and leave the call behind a stopped output track;
					// dropping it is what lets the consumer publish the raw camera again
					this.#applyMode(BlurMode.Off, true, true);
				}
			},
			onModeReverted: () => this.#handleModeReverted(),
			// composing, but behind the camera. Not an effect failure and not a reason to drop it:
			// the frames that go out are still composed, and what to do about a stuttering picture
			// is for the person who chose the effect to decide, knowing what dropping it uncovers.
			onSlowdown: (fps: number, inputFps: number) => this.#emitError(
				BackgroundErrorType.Performance,
				new Error(`the effect cannot keep up with the camera: ${fps} fps out of ${inputFps}`),
				false,
			),
			// per-second pipeline health, consumed by the call log: a frame-starved or slow
			// pipeline is diagnosed from these numbers alone
			onStats: (stats) => EventEmitter.emit(BackgroundBlurEvent.onStats, stats),
		});

		return pipeline;
	}

	async processTrack(track: MediaStreamTrack, options: ProcessOptions = {}): Promise<MediaStreamTrack>
	{
		this.#restoreSettings();

		if (!this.isSupported())
		{
			return track;
		}

		if (!await this.#awaitBackgroundForCapture(options.signal))
		{
			return track;
		}

		// Cloning the bitmap is a decode, and the mode can change across it. Both are read
		// afterwards on purpose: this pipeline joins #pipelines only below, so a switch during
		// the await reaches every pipeline except this one - which would then go on composing
		// the picture while the interface and the stored preference already say blur.
		const cloning = this.#cloneBackground();
		const cloned = await BackgroundBlurService.#untilAborted(cloning, options.signal);
		if (cloned === 'aborted')
		{
			// the decode goes on regardless - the copy still lands, and it is closed on arrival
			// rather than left to the collector. What must not go on is holding the camera for it
			void cloning.then((bitmap) => bitmap?.close()).catch(() => null);

			return track;
		}

		let background = cloned;
		const mode = this.#mode;
		if (mode !== BlurMode.Image && background)
		{
			background.close();
			background = null;
		}

		// given up on while the copy was settling: nothing has been started yet, and there is
		// nothing left to start it for
		if (options.signal?.aborted)
		{
			background?.close();

			return track;
		}

		const pipeline = this.#createPipeline(track, mode, background);

		let outputTrack: MediaStreamTrack;
		try
		{
			outputTrack = pipeline.start();
		}
		catch (error)
		{
			console.error('BackgroundBlur: pipeline start failed', error);
			// nothing was ever added to the set, but the pipeline may already hold a worker and the
			// reader of the source track
			this.#stopPipeline(pipeline);
			this.#emitError(BackgroundErrorType.Model, error, true);

			// a caller that set a ready deadline wants the effect or nothing: handing it the source
			// track publishes the unprocessed camera behind an interface showing the effect as on.
			// A synchronous throw here - a Worker blocked by CSP, a missing TrackProcessor - has to
			// reach the same fail-closed path as a pipeline that never becomes ready.
			if (options.readyTimeoutMs)
			{
				const initError = new Error(error instanceof Error ? error.message : String(error));
				initError.name = InitFailedErrorName;

				throw initError;
			}

			// A caller without a deadline gets its source track back and would go on showing the
			// effect as chosen over untouched video - and ask for the same pipeline again on the
			// next call. What fails here fails synchronously and for good: a Worker the policy
			// refuses, a missing TrackProcessor. So the mode follows the pipeline that will never
			// run, exactly as it does when one dies later.
			this.#applyMode(BlurMode.Off, true, true);

			return track;
		}

		this.#pipelines.add(pipeline);
		track.addEventListener('ended', () => this.#stopPipeline(pipeline));
		this.#startWatchdog();

		// nothing above can drift any more - the reads and the add are one synchronous run -
		// but the pipeline is asserted against the current state anyway, so that an await
		// appearing in between later cannot quietly bring the old race back
		if (mode !== this.#mode)
		{
			pipeline.setMode(this.#mode);
		}

		if (this.#mode === BlurMode.Image && !background)
		{
			this.#retryUndeliveredBackground();
		}

		if (options.readyTimeoutMs)
		{
			const ready = await this.#awaitReady(pipeline, options.readyTimeoutMs, options.signal);
			if (!ready)
			{
				// given up on while the model was still loading: the pipeline is down and the camera
				// it captured with it, and the caller gets back the track it handed in
				return track;
			}
		}

		return outputTrack;
	}

	/**
	 * A pipeline that never becomes ready publishes nothing, so it is taken down along with the source
	 * track it holds: what to do without the effect is the caller's decision.
	 *
	 * Answers whether it became ready. False is not a failure - it is the caller having given the
	 * capture up meanwhile, and the pipeline is already down by then.
	 */
	async #awaitReady(pipeline: WorkerPipeline, timeoutMs: number, signal?: AbortSignal): Promise<boolean>
	{
		let timerId = 0;
		const expiration = new Promise((resolve, reject) => {
			timerId = window.setTimeout(() => reject(new Error('Background blur pipeline init timed out')), timeoutMs);
		});

		try
		{
			const outcome = await BackgroundBlurService.#untilAborted(
				Promise.race([pipeline.whenReady(), expiration]),
				signal,
			);

			if (outcome === 'aborted')
			{
				// the worker, the model it is loading and the camera behind them all go now, instead
				// of at the end of a wait nobody is waiting out any more
				this.#stopPipeline(pipeline);

				return false;
			}

			return true;
		}
		catch (error)
		{
			this.#stopPipeline(pipeline);

			const initError = new Error(error instanceof Error ? error.message : String(error));
			initError.name = InitFailedErrorName;

			throw initError;
		}
		finally
		{
			window.clearTimeout(timerId);
		}
	}

	/**
	 * What is being waited on, or 'aborted' as soon as the caller gives the capture up - whichever
	 * comes first. The work itself runs on: a picture already fetching and a model already loading
	 * are worth finishing for the next capture, and what holds a camera nobody wants any more is
	 * the waiting, not the work.
	 */
	static #untilAborted<T>(awaited: T | Promise<T>, signal?: AbortSignal): Promise<T | 'aborted'>
	{
		if (!signal)
		{
			return Promise.resolve(awaited);
		}

		if (signal.aborted)
		{
			return Promise.resolve('aborted');
		}

		// nothing unbinds this one: the signal is aborted once and goes away with the capture
		const aborted = new Promise<'aborted'>((resolve) => {
			Event.bind(signal, 'abort', () => resolve('aborted'));
		});

		return Promise.race([Promise.resolve(awaited), aborted]);
	}

	isProcessedTrack(track: MediaStreamTrack | null | void): boolean
	{
		if (!track)
		{
			return false;
		}

		return [...this.#pipelines].some((pipeline) => pipeline.outputTrack === track);
	}

	/**
	 * The camera a processed track is composed from, or null for anything else. A composed track is
	 * a MediaStreamTrackGenerator, and a generator answers getSettings() with a device id and
	 * nothing else - no width, no height, whatever is flowing through it. Callers that need the
	 * frame size of what they are publishing have to ask the capture, and this is the way to it.
	 *
	 * A copy handed over through adoptTrackClone() answers the same way as the track it was made
	 * from: what the publication holds is usually a clone, not the pipeline's own output.
	 */
	getSourceTrack(track: MediaStreamTrack | null | void): MediaStreamTrack | null
	{
		if (!track)
		{
			return null;
		}

		const adopted = this.#sourceByClone.get(track);
		if (adopted)
		{
			return adopted.readyState === 'live' ? adopted : null;
		}

		const pipeline = [...this.#pipelines].find((activePipeline) => activePipeline.outputTrack === track);

		return pipeline?.inputTrack ?? null;
	}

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
	adoptTrackClone(original: MediaStreamTrack | null | void, clone: MediaStreamTrack | null | void): void
	{
		if (!original || !clone)
		{
			return;
		}

		const source = this.getSourceTrack(original);
		if (source)
		{
			this.#sourceByClone.set(clone, source);
		}
	}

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
	getTrackFrameSize(track: MediaStreamTrack | null | void): { width?: number, height?: number }
	{
		const settings = track?.getSettings() ?? {};
		if (settings.width)
		{
			return { width: settings.width, height: settings.height };
		}

		const sourceSettings = this.getSourceTrack(track)?.getSettings();

		return { width: sourceSettings?.width, height: sourceSettings?.height };
	}

	// stops the pipeline that produced the given track (and its source camera track)
	stopByOutputTrack(track: MediaStreamTrack): boolean
	{
		const pipeline = [...this.#pipelines].find((activePipeline) => activePipeline.outputTrack === track);
		if (!pipeline)
		{
			return false;
		}

		this.#stopPipeline(pipeline);

		return true;
	}

	stopAll(): void
	{
		[...this.#pipelines].forEach((pipeline) => this.#stopPipeline(pipeline));
	}

	#stopPipeline(pipeline: WorkerPipeline): void
	{
		const worker = pipeline.stop({ recycle: this.#warmWorker === null });
		if (worker)
		{
			this.#storeWarmWorker(worker);
		}

		this.#pipelines.delete(pipeline);
		if (this.#pipelines.size === 0)
		{
			window.clearInterval(this.#watchdogTimerId);
			this.#watchdogTimerId = 0;
		}
	}

	// One warm worker is kept around after a pipeline ends: its loaded engine spares the next
	// pipeline the wasm, model and GPU-delegate warm-up (the cost behind "the effect hangs the
	// video for seconds when toggled"). Held for a limited time - an idle engine pins tens of
	// megabytes, so a worker nobody claimed is let go.
	#storeWarmWorker(worker: Worker): void
	{
		// exactly one is held: a second warm engine would double the pinned memory for a
		// second pipeline that, in a call with one camera, never starts
		if (this.#warmWorker)
		{
			worker.terminate();

			return;
		}

		this.#warmWorker = worker;
		worker.addEventListener('error', this.#handleWarmWorkerError);
		this.#warmWorkerTimerId = window.setTimeout(() => {
			this.#warmWorkerTimerId = 0;
			const idleWorker = this.#takeWarmWorker();
			idleWorker?.terminate();
		}, WarmWorkerTtlMs);
	}

	/**
	 * Drops the worker held for the next pipeline. Called when whoever might have started one is
	 * gone - the dialog closed without a choice - so an idle engine does not pin tens of megabytes
	 * for the rest of its time to live. A running effect keeps its own worker and is untouched.
	 */
	releaseWarmWorker(): void
	{
		if (this.#pipelines.size > 0)
		{
			return;
		}

		this.#takeWarmWorker()?.terminate();
	}

	#takeWarmWorker(): Worker | null
	{
		const worker = this.#warmWorker;
		if (!worker)
		{
			return null;
		}

		this.#warmWorker = null;
		worker.removeEventListener('error', this.#handleWarmWorkerError);
		if (this.#warmWorkerTimerId)
		{
			window.clearTimeout(this.#warmWorkerTimerId);
			this.#warmWorkerTimerId = 0;
		}

		return worker;
	}

	// a worker that died while idling must not be handed to the next pipeline
	#handleWarmWorkerError = (): void => {
		this.#takeWarmWorker()?.terminate();
	};

	// consumers stop the processed track via track.stop() which fires no event;
	// poll readyState to release the source camera track when that happens - a capture superseded by a
	// newer camera selection is discarded exactly that way, and its pipeline must not outlive it
	#startWatchdog(): void
	{
		if (this.#watchdogTimerId)
		{
			return;
		}

		this.#watchdogTimerId = window.setInterval(() => {
			[...this.#pipelines]
				.filter((pipeline) => {
					return pipeline.outputTrack?.readyState === 'ended' || pipeline.inputTrack.readyState === 'ended';
				})
				.forEach((pipeline) => this.#stopPipeline(pipeline));
		}, WatchdogIntervalMs);
	}

	// a live pipeline failed to bring the segmentation engine up and fell back to passthrough:
	// the stored mode must follow, otherwise the UI would show an effect that is not applied
	#handleModeReverted(): void
	{
		if (this.#mode === BlurMode.Off)
		{
			return;
		}

		this.#applyMode(BlurMode.Off, true, true);
	}

	#emitError(type: BackgroundErrorTypeValue, error: unknown, fatal: boolean): void
	{
		EventEmitter.emit(BackgroundBlurEvent.onError, {
			type,
			message: error instanceof Error ? error.message : String(error),
			fatal,
		});
	}

	/**
	 * `automatic` marks a mode change the user did not ask for - the pipeline failing and the
	 * effect being switched off for them. Consumers that count deliberate choices must skip it,
	 * otherwise a failure is reported both as an error and as a decision to turn the effect off.
	 */
	#emitModeChange(automatic: boolean = false): void
	{
		EventEmitter.emit(BackgroundBlurEvent.onModeChange, {
			mode: this.#mode,
			backgroundImageId: this.backgroundImageId,
			automatic,
		});
	}

	/**
	 * Decodes the picture and installs it as the current background. Returns whether this very
	 * request ended up owning the background: a load that failed, or one that a newer request
	 * overtook while it was decoding, leaves the previous picture in place and reports false, so
	 * the caller never records a background the compositor is not actually using.
	 */
	// requestId is passed in by a caller that already owns a ticket for the whole selection; a load
	// started on its own - restoring the stored picture - takes one here
	async #loadBackground(url: string, isVideo: boolean, requestId?: number): Promise<BackgroundLoadResult>
	{
		const ticket = requestId ?? ++this.#backgroundRequestId;
		let bitmap: ImageBitmap | null = null;

		try
		{
			bitmap = await BackgroundBlurService.#withLoadBudget((signal) => (isVideo
				? BackgroundBlurService.#grabVideoFrame(url, signal)
				: BackgroundBlurService.#loadImageBitmap(url, signal)));
		}
		catch (error)
		{
			// A request the user has already overtaken decides nothing by failing. The check below
			// catches that for a load that succeeds; a failure reached the caller without it, and
			// "the picture is gone" is what makes the caller switch the mode to blur - over a
			// choice made after this load was even asked for.
			if (ticket !== this.#backgroundRequestId)
			{
				return 'superseded';
			}

			console.error('BackgroundBlur: background load failed', error);
			this.#emitError(BackgroundErrorType.Image, error, false);

			return 'failed';
		}

		if (ticket !== this.#backgroundRequestId)
		{
			bitmap?.close();

			return 'superseded';
		}

		if (!bitmap)
		{
			return 'failed';
		}

		this.#installBackground(bitmap, ticket, url);

		// a load nobody wraps a transaction around - the stored picture being restored - has
		// nothing further to wait for: there is no delivery whose failure would put anything back
		if (requestId === undefined)
		{
			this.#settleBackground();
		}

		return 'loaded';
	}

	/**
	 * Bounds a load that the capture is waiting on. A fetch waits as long as the network makes
	 * it wait, and a video element that never fires loadeddata waits forever; either one holds
	 * a camera that has already been captured and is publishing nothing. The deadline both
	 * rejects the load and aborts the work behind it, so nothing is left downloading for a
	 * picture nobody is going to compose.
	 */
	static #withLoadBudget(load: (signal: AbortSignal) => Promise<ImageBitmap>): Promise<ImageBitmap>
	{
		const abort = new AbortController();
		let timerId = 0;
		let expired = false;
		const expiration = new Promise<ImageBitmap>((resolve, reject) => {
			timerId = window.setTimeout(() => {
				expired = true;
				abort.abort();
				reject(new Error('Background load timed out'));
			}, BackgroundLoadTimeoutMs);
		});

		// a decode is not interrupted by the abort and can still land: with the race already
		// lost there is nobody to hand the picture to, and an image buffer nobody closes is
		// exactly the kind of leak the pipelines are careful about
		const attempt = load(abort.signal).then((bitmap) => {
			if (expired)
			{
				bitmap?.close();
			}

			return bitmap;
		});

		return Promise.race([attempt, expiration])
			.finally(() => window.clearTimeout(timerId));
	}

	static async #loadImageBitmap(url: string, signal: AbortSignal): Promise<ImageBitmap>
	{
		const response = await fetch(url, { credentials: 'same-origin', signal });
		const blob = await response.blob();
		const bitmap = await createImageBitmap(blob);
		const options = textureBoundOptions(bitmap.width, bitmap.height);

		// Almost every picture fits and is decoded once. The one that does not pays a second
		// decode - its size is only known after the first - and the oversized bitmap is closed
		// rather than left to the collector, as every other one here is.
		if (!options)
		{
			return bitmap;
		}

		bitmap.close();

		return createImageBitmap(blob, options);
	}

	// animated backgrounds are not supported by the worker pipeline,
	// the first decoded frame is used as a still image
	static #grabVideoFrame(url: string, signal: AbortSignal): Promise<ImageBitmap>
	{
		return new Promise((resolve, reject) => {
			const video = document.createElement('video');
			video.muted = true;
			video.playsInline = true;
			video.crossOrigin = 'anonymous';
			video.src = url;
			video.addEventListener('loadeddata', () => {
				// the frame is bounded like a still picture is, and here the size is known before the
				// decode, so an oversized one costs nothing extra
				const options = textureBoundOptions(video.videoWidth, video.videoHeight);

				createImageBitmap(video, options ?? {}).then(resolve, reject).finally(() => {
					video.src = '';
				});
			});
			video.addEventListener('error', () => reject(new Error('Background video load failed')));
			// the budget ran out: the element is told to stop pulling the file it was still
			// loading, and the rejection of the race is what the caller sees. Nothing unbinds it -
			// the signal is aborted once and goes away with this load.
			Event.bind(signal, 'abort', () => {
				video.src = '';
			});
		});
	}

	/**
	 * The picture of this url still in memory, if any. Two of them can be held at once: the one
	 * installed, and the one an install whose copies are still on their way replaced. A Cancel
	 * in exactly that window asks for the second.
	 */
	#heldBackgroundFor(url: string): ImageBitmap | null
	{
		if (this.#background && url === this.#backgroundUrl)
		{
			return this.#background;
		}

		if (this.#replacedBackground?.bitmap && url === this.#replacedBackground.url)
		{
			return this.#replacedBackground.bitmap;
		}

		return null;
	}

	/**
	 * Makes a picture held by an unfinished transaction the one this request installs, as a copy
	 * of it. Not the bitmap itself: the transaction holding it is the one that decides its fate,
	 * and installing it directly would leave two owners of one image - a revert closing what the
	 * service is composing.
	 *
	 * Answers null when no copy could be made; the network is still there.
	 */
	async #adoptHeldBackground(
		held: ImageBitmap,
		url: string,
		requestId: number,
	): Promise<BackgroundLoadResult | null>
	{
		const copy = await createImageBitmap(held).catch(() => null);

		// a choice made while the copy was being taken is the newer one, exactly as it is for a load
		if (requestId !== this.#backgroundRequestId)
		{
			copy?.close();

			return 'superseded';
		}

		if (!copy)
		{
			return null;
		}

		this.#installBackground(copy, requestId, url);

		return 'loaded';
	}

	/**
	 * Installs a picture as the one the service composes, keeping what it replaced within reach.
	 * The install is provisional until the copies are delivered - see #settleBackground and
	 * #revertBackground.
	 */
	#installBackground(bitmap: ImageBitmap, owner: number, url: string): void
	{
		if (this.#replacedBackground === null)
		{
			// the picture the pipelines, the id and the storage are all still on - the state this
			// install has to leave behind if its own delivery does not go through
			this.#replacedBackground = {
				bitmap: this.#background,
				owner: this.#backgroundOwner,
				url: this.#backgroundUrl,
			};
		}
		else if (this.#background)
		{
			// An install this one overtakes was never confirmed anywhere. Making it the fallback
			// would be worse than having none: a failed delivery here would leave the service
			// composing a picture nobody else ever saw, under the id and the storage of the one
			// still showing. The confirmed picture stays the fallback and this one is dropped.
			this.#discardedBackgrounds.push(this.#background);
		}

		this.#background = bitmap;
		this.#backgroundOwner = owner;
		this.#backgroundUrl = url;
	}

	// the new picture is where it belongs; the one it replaced is nobody's now
	#settleBackground(): void
	{
		this.#replacedBackground?.bitmap?.close();
		this.#replacedBackground = null;
		this.#closeDiscardedBackgrounds();
	}

	/**
	 * Puts back the picture the install replaced. The compositors, the id and the storage never
	 * left it, so this is what brings the service back in line with them - and only the request
	 * that made the install may do it: a newer picture installed since is the current one, and
	 * its own delivery decides its fate.
	 */
	#revertBackground(owner: number): void
	{
		if (!this.#replacedBackground || this.#backgroundOwner !== owner)
		{
			return;
		}

		this.#background?.close();
		this.#background = this.#replacedBackground.bitmap;
		this.#backgroundOwner = this.#replacedBackground.owner;
		this.#backgroundUrl = this.#replacedBackground.url;
		this.#replacedBackground = null;
		this.#closeDiscardedBackgrounds();
	}

	// the transaction is over: nothing is cloning these any more - see #installBackground
	#closeDiscardedBackgrounds(): void
	{
		this.#discardedBackgrounds.forEach((bitmap) => bitmap.close());
		this.#discardedBackgrounds = [];
	}

	/**
	 * Hands every running pipeline its own copy of the picture, or none of them anything.
	 * Resolves to whether the picture was delivered: a caller about to record this background
	 * as chosen must not do so when the compositor is going to fall back to blur behind that
	 * record - nor when the service has already replaced the picture it copied.
	 */
	async #pushBackground(): Promise<boolean>
	{
		// with nothing to send, null is the message: it clears whatever the pipeline held
		const hasPicture = this.#background !== null;
		// the picture these copies are taken from. Cloning is asynchronous, and a choice made
		// while it runs installs its own: handing these over afterwards would leave the
		// compositors on a picture the service has already replaced, and that newer choice
		// pushes copies of its own anyway
		const owner = this.#backgroundOwner;
		const pipelines = [...this.#pipelines];
		const bitmaps = await Promise.all(pipelines.map(() => this.#cloneBackground()));

		// A pipeline whose stop() has already run is gone, not left without a picture. Anything
		// else that failed to copy - memory pressure, a lost context - takes the whole batch
		// down with it: a picture delivered to some compositors and not others is two different
		// backgrounds behind one selection.
		const failed = hasPicture && pipelines.some(
			(pipeline, index) => this.#pipelines.has(pipeline) && !bitmaps[index],
		);

		// Overtaken, and that is checked before the copies are judged: the picture these were
		// taken from is dropped once it loses, so a clone coming back empty here is what losing
		// looks like, not a machine out of memory. The choice that won pushes copies of its own.
		if (owner !== this.#backgroundOwner)
		{
			bitmaps.forEach((bitmap) => bitmap?.close());

			return false;
		}

		if (failed)
		{
			bitmaps.forEach((bitmap) => bitmap?.close());
			this.#emitError(
				BackgroundErrorType.Image,
				new Error('The background could not be copied for the pipeline'),
				false,
			);

			return false;
		}

		pipelines.forEach((pipeline, index) => {
			const bitmap = bitmaps[index];

			// the pipeline was stopped while its bitmap was being cloned: handing the clone over
			// now would park it in a pipeline whose stop() has already run, and the image buffer
			// would sit in memory until the garbage collector got to it
			if (!this.#pipelines.has(pipeline))
			{
				bitmap?.close();

				return;
			}

			pipeline.setBackground(bitmap);
		});

		return true;
	}

	// every pipeline transfers its own copy, the service keeps the original
	#cloneBackground(): Promise<ImageBitmap | null>
	{
		if (!this.#background)
		{
			return Promise.resolve(null);
		}

		return createImageBitmap(this.#background).catch(() => null);
	}
}

export const backgroundBlurService = new BackgroundBlurService();

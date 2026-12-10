/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
(function (exports, main_core, main_core_events) {
	'use strict';

	const BlurMode = Object.freeze({
		Off: 'off',
		Soft: 'soft',
		Hard: 'hard',
		Image: 'image'
	});
	const MinDialogViewportWidth = 360;
	const StorageKey = 'bx-call-settings-background-blur-mode';
	const StorageKeyImageUrl = 'bx-call-settings-background-blur-image-url';
	const StorageKeyImageId = 'bx-call-settings-background-blur-image-id';
	const StorageKeyImageIsVideo = 'bx-call-settings-background-blur-is-video';
	const StorageKeyProbeVerdict = 'bx-call-settings-background-blur-probe-verdict';
	const AssetsBasePath = '/bitrix/js/call/lib/background-blur/assets';
	const MODEL_VERSION = '1';
	const WorkerPath = `/bitrix/js/call/lib/background-blur/src/worker/dist/pipeline-worker.bundle.js?v=${MODEL_VERSION}`;
	const PROBE_VERSION = '2';
	const MaxProbeFailures = 2;
	const BackgroundDialogEvent = Object.freeze({
		requestClose: 'CallBackgroundDialog::requestClose',
		opened: 'CallBackgroundDialog::opened',
		closed: 'CallBackgroundDialog::closed'
	});
	const AvailabilityEvent = Object.freeze({
		onVerdict: 'CallBackgroundBlur::onAvailabilityVerdict'
	});
	const BackgroundErrorType = Object.freeze({
		Model: 'model',
		Image: 'image',
		Processing: 'processing',
		Performance: 'performance',
		Unavailable: 'unavailable'
	});
	const WorkerCommand = Object.freeze({
		probe: 'probe',
		init: 'init',
		setMode: 'setMode',
		setBackground: 'setBackground',
		stop: 'stop',
		recycle: 'recycle'
	});
	const WorkerEvent = Object.freeze({
		ready: 'ready',
		probeReady: 'probeReady',
		probeResult: 'probeResult',
		error: 'error',
		stats: 'stats',
		modeReverted: 'modeReverted',
		slowdown: 'slowdown'
	});
	const WatchdogIntervalMs = 1000;
	const WarmWorkerTtlMs = 3 * 60 * 1000;
	const BackgroundLoadTimeoutMs = 10000;
	const MaxBackgroundTextureSize = 1920;
	const GateReason = Object.freeze({
		Flag: 'flag',
		Desktop: 'desktop',
		Browser: 'browser',
		Renderer: 'renderer',
		Cores: 'cores',
		Memory: 'memory',
		Webgl2: 'webgl2',
		Pipeline: 'pipeline'
	});
	const WebBackgroundDefaults = Object.freeze({
		enabled: false,
		minCores: 4,
		minMemoryGb: 4,
		rendererDenylist: ['swiftshader', 'llvmpipe', 'basic render'],
		probeFrames: 25,
		probeThresholdMs: 40
	});
	const NegativeVerdictTtlMs = 7 * 24 * 60 * 60 * 1000;
	const ProbeFrameWidth = 640;
	const ProbeFrameHeight = 480;
	const ProbeWarmupTimeoutMs = 90000;
	const ProbeMeasureTimeoutMs = 10000;

	const globalScope = globalThis;
	class WorkerPipeline {
		#inputTrack;
		#outputTrack = null;
		#worker = null;
		#warmWorker = null;
		#mode;
		#background;
		#onError;
		#onStats;
		#onModeReverted;
		#onSlowdown;
		#stopped = false;
		#ownsInput = false;
		#isReady = false;
		#fatal = false;
		#ready;
		#resolveReady = () => {};
		#rejectReady = () => {};
		#messageListener = event => this.#handleWorkerMessage(event.data);
		#errorListener = () => {
			const error = new Error('Background blur worker failed');
			this.#fatal = true;
			this.#rejectReady(error);
			this.#onError(error, true);
		};
		static isSupported() {
			return typeof globalScope.MediaStreamTrackProcessor !== 'undefined' && typeof globalScope.MediaStreamTrackGenerator !== 'undefined' && typeof globalScope.OffscreenCanvas !== 'undefined' && typeof globalScope.VideoFrame !== 'undefined' && typeof globalScope.Worker !== 'undefined';
		}
		constructor(options) {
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
			this.#ready.catch(() => {});
		}
		get inputTrack() {
			return this.#inputTrack;
		}
		whenReady() {
			return this.#ready;
		}
		get outputTrack() {
			return this.#outputTrack;
		}
		get isReady() {
			return this.#isReady;
		}
		start() {
			this.#worker = this.#warmWorker ?? new Worker(WorkerPath);
			this.#warmWorker = null;
			this.#worker.addEventListener('message', this.#messageListener);
			this.#worker.addEventListener('error', this.#errorListener);
			let processor = null;
			let generator = null;
			try {
				processor = new globalScope.MediaStreamTrackProcessor({
					track: this.#inputTrack
				});
				generator = new globalScope.MediaStreamTrackGenerator({
					kind: 'video'
				});
				this.#transfer(processor, generator);
			} catch (error) {
				WorkerPipeline.#discard(processor, generator);
				throw error;
			}
			if (this.#background) {
				this.setBackground(this.#background);
				this.#background = null;
			}
			this.#outputTrack = generator;
			this.#ownsInput = true;
			return generator;
		}
		static #discard(processor, generator) {
			try {
				generator?.stop();
			} catch {
			}
			try {
				void processor?.readable?.cancel();
			} catch {
			}
		}
		#transfer(processor, generator) {
			const settings = this.#inputTrack.getSettings();
			this.#worker?.postMessage({
				type: WorkerCommand.init,
				payload: {
					readable: processor.readable,
					writable: generator.writable,
					assetsBasePath: WorkerPipeline.#getAssetsBasePath(),
					modelVersion: MODEL_VERSION,
					mode: this.#mode,
					width: settings.width ?? 640,
					height: settings.height ?? 480
				}
			}, [processor.readable, generator.writable]);
		}
		setMode(mode) {
			this.#mode = mode;
			this.#worker?.postMessage({
				type: WorkerCommand.setMode,
				payload: {
					mode
				}
			});
		}
		setBackground(background) {
			if (!this.#worker) {
				this.#background = background;
				return;
			}
			this.#worker.postMessage({
				type: WorkerCommand.setBackground,
				payload: {
					background
				}
			}, background ? [background] : []);
		}
		stop(options = {}) {
			if (this.#stopped) {
				return null;
			}
			this.#stopped = true;
			this.#rejectReady(new Error('Background blur pipeline stopped'));
			const worker = this.#worker;
			this.#worker = null;
			this.#background?.close();
			this.#background = null;
			this.#outputTrack?.stop();
			if (this.#ownsInput) {
				this.#inputTrack.stop();
			}
			if (!worker) {
				return null;
			}
			worker.removeEventListener('message', this.#messageListener);
			worker.removeEventListener('error', this.#errorListener);
			if (options.recycle === true && !this.#fatal) {
				worker.postMessage({
					type: WorkerCommand.recycle
				});
				return worker;
			}
			worker.postMessage({
				type: WorkerCommand.stop
			});
			worker.terminate();
			return null;
		}
		#handleWorkerMessage(data) {
			if (this.#stopped) {
				return;
			}
			if (data?.type === WorkerEvent.ready) {
				this.#isReady = true;
				this.#resolveReady();
				return;
			}
			if (data?.type === WorkerEvent.error) {
				const error = new Error(data.payload.message);
				if (data.payload.fatal === true) {
					this.#fatal = true;
					this.#rejectReady(error);
				}
				this.#onError(error, data.payload.fatal === true);
				return;
			}
			if (data?.type === WorkerEvent.stats) {
				this.#onStats?.(data.payload);
				return;
			}
			if (data?.type === WorkerEvent.slowdown) {
				this.#onSlowdown?.(data.payload?.fps, data.payload?.inputFps);
				return;
			}
			if (data?.type === WorkerEvent.modeReverted) {
				this.#mode = BlurMode.Off;
				this.#onModeReverted?.();
			}
		}
		static #getAssetsBasePath() {
			return `${globalScope.location.origin}${AssetsBasePath}`;
		}
	}

	const ProbeInterrupted = 'BackgroundProbeInterrupted';
	const fnv1a = value => {
		let hash = 2166136261;
		for (let index = 0; index < value.length; index++) {
			hash ^= value.charCodeAt(index);
			hash = Math.imul(hash, 16777619);
		}
		return (hash >>> 0).toString(36);
	};
	const buildProbeCacheKey = (rendererString, cores, modelVersion = MODEL_VERSION, probeFrames = WebBackgroundDefaults.probeFrames, probeThresholdMs = WebBackgroundDefaults.probeThresholdMs, probeVersion = PROBE_VERSION) => {
		return fnv1a(`${rendererString}|${cores}|${modelVersion}|${probeFrames}|${probeThresholdMs}|${probeVersion}`);
	};
	const isVerdictExpired = (verdict, now = Date.now()) => {
		return verdict.final && !verdict.passed && now - verdict.at > NegativeVerdictTtlMs;
	};
	const readVerdict = cacheKey => {
		let stored = null;
		try {
			stored = JSON.parse(window.localStorage.getItem(StorageKeyProbeVerdict) ?? 'null');
		} catch {
			return null;
		}
		if (!stored || stored.key !== cacheKey || typeof stored.at !== 'number') {
			return null;
		}
		const verdict = {
			passed: stored.passed === true,
			final: stored.final === true,
			avgFrameMs: Number.isFinite(stored.avgFrameMs) ? Number(stored.avgFrameMs) : 0,
			at: stored.at
		};
		return isVerdictExpired(verdict) ? null : verdict;
	};
	const storeVerdict = (cacheKey, verdict) => {
		try {
			window.localStorage.setItem(StorageKeyProbeVerdict, JSON.stringify({
				key: cacheKey,
				...verdict
			}));
		} catch {
		}
	};
	let warmWorkerSink = null;
	const setWarmWorkerSink = sink => {
		warmWorkerSink = sink;
	};
	const measureInWorker = (frames, signal) => {
		return new Promise((resolve, reject) => {
			if (signal?.aborted === true) {
				reject(new Error('Background blur probe was abandoned'));
				return;
			}
			const worker = new Worker(WorkerPath);
			let timerId = 0;
			const detach = () => {
				window.clearTimeout(timerId);
				document.removeEventListener('visibilitychange', handleVisibilityChange);
				signal?.removeEventListener('abort', handleAbort);
				worker.removeEventListener('message', handleMessage);
				worker.removeEventListener('error', handleError);
			};
			const armTimer = (timeoutMs, message) => {
				window.clearTimeout(timerId);
				timerId = window.setTimeout(() => fail(message), timeoutMs);
			};
			const interrupt = message => {
				const reason = new Error(message);
				reason.name = ProbeInterrupted;
				detach();
				worker.terminate();
				reject(reason);
			};
			const fail = message => {
				detach();
				worker.terminate();
				reject(new Error(message));
			};
			const handleMessage = event => {
				const {
					type,
					payload
				} = event.data ?? {};
				if (type === WorkerEvent.probeReady) {
					armTimer(ProbeMeasureTimeoutMs, 'Background blur probe timed out');
					return;
				}
				if (type === WorkerEvent.probeResult) {
					detach();
					resolve({
						avgFrameMs: payload.avgFrameMs,
						worker
					});
					return;
				}
				if (type === WorkerEvent.error) {
					fail(payload?.message ?? 'Background blur probe failed');
				}
			};
			const handleError = () => fail('Background blur probe worker failed');
			const handleVisibilityChange = () => {
				if (document.hidden) {
					interrupt('Background blur probe was interrupted');
				}
			};
			const handleAbort = () => interrupt('Background blur probe was abandoned');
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
					height: ProbeFrameHeight
				}
			});
		});
	};
	const runProbe = async (settings, signal) => {
		if (document.hidden) {
			return {
				passed: false,
				final: false,
				avgFrameMs: 0,
				at: Date.now()
			};
		}
		try {
			const {
				avgFrameMs,
				worker
			} = await measureInWorker(settings.probeFrames, signal);
			const passed = avgFrameMs <= settings.probeThresholdMs;
			if (passed && warmWorkerSink) {
				warmWorkerSink(worker);
			} else {
				worker.terminate();
			}
			return {
				passed,
				final: true,
				avgFrameMs,
				at: Date.now()
			};
		} catch (error) {
			if (error instanceof Error && error.name === ProbeInterrupted) {
				return {
					passed: false,
					final: false,
					avgFrameMs: 0,
					at: Date.now()
				};
			}
			console.error('BackgroundBlur: probe failed', error);
			return {
				passed: false,
				final: false,
				avgFrameMs: 0,
				at: Date.now(),
				error: true
			};
		}
	};

	const readNumber = (value, fallback) => {
		const parsed = Number(value);
		return Number.isFinite(parsed) ? parsed : fallback;
	};
	const readSettings = () => {
		const raw = main_core.Extension.getSettings('call.core').get('webBackground') ?? {};
		return {
			enabled: raw.enabled === true,
			minCores: readNumber(raw.minCores, WebBackgroundDefaults.minCores),
			minMemoryGb: readNumber(raw.minMemoryGb, WebBackgroundDefaults.minMemoryGb),
			rendererDenylist: Array.isArray(raw.rendererDenylist) ? raw.rendererDenylist : [...WebBackgroundDefaults.rendererDenylist],
			probeFrames: Math.max(1, readNumber(raw.probeFrames, WebBackgroundDefaults.probeFrames)),
			probeThresholdMs: Math.max(1, readNumber(raw.probeThresholdMs, WebBackgroundDefaults.probeThresholdMs))
		};
	};
	const isChromium = () => {
		const brands = navigator.userAgentData?.brands;
		if (Array.isArray(brands)) {
			return brands.some(brand => brand.brand === 'Chromium');
		}
		return /Chrome|Chromium|Edg/.test(navigator.userAgent) && !/OPR|Firefox/.test(navigator.userAgent);
	};
	const readWebglInfo = () => {
		try {
			const canvas = document.createElement('canvas');
			canvas.width = 1;
			canvas.height = 1;
			const gl2 = canvas.getContext('webgl2');
			const gl = gl2 ?? canvas.getContext('webgl');
			if (!gl) {
				return {
					rendererString: '',
					hasWebgl2: false
				};
			}
			const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
			const renderer = debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
			gl.getExtension('WEBGL_lose_context')?.loseContext();
			return {
				rendererString: String(renderer ?? ''),
				hasWebgl2: gl2 !== null
			};
		} catch {
			return {
				rendererString: '',
				hasWebgl2: false
			};
		}
	};
	const readEnvironment = () => {
		const {
			rendererString,
			hasWebgl2
		} = readWebglInfo();
		const deviceMemory = navigator.deviceMemory;
		return {
			isDesktop: Boolean(window.BXDesktopSystem),
			isChromium: isChromium(),
			rendererString,
			cores: navigator.hardwareConcurrency ?? 0,
			memoryGb: typeof deviceMemory === 'number' ? deviceMemory : null,
			hasWebgl2,
			hasFramePipeline: WorkerPipeline.isSupported() && typeof WebAssembly === 'object'
		};
	};
	const matchesDenylist = (rendererString, denylist) => {
		const renderer = rendererString.toLowerCase();
		return denylist.some(marker => marker !== '' && renderer.includes(String(marker).toLowerCase()));
	};
	const evaluateStatic = (settings, environment) => {
		const details = {
			rendererString: environment.rendererString,
			cores: environment.cores,
			memory: environment.memoryGb
		};
		const reject = reason => ({
			passed: false,
			reason,
			details
		});
		if (!settings.enabled) {
			return reject(GateReason.Flag);
		}
		if (environment.isDesktop) {
			return reject(GateReason.Desktop);
		}
		if (!environment.isChromium) {
			return reject(GateReason.Browser);
		}
		if (matchesDenylist(environment.rendererString, settings.rendererDenylist)) {
			return reject(GateReason.Renderer);
		}
		if (environment.cores < settings.minCores) {
			return reject(GateReason.Cores);
		}
		if (environment.memoryGb !== null && environment.memoryGb < settings.minMemoryGb) {
			return reject(GateReason.Memory);
		}
		if (!environment.hasWebgl2) {
			return reject(GateReason.Webgl2);
		}
		if (!environment.hasFramePipeline) {
			return reject(GateReason.Pipeline);
		}
		return {
			passed: true,
			reason: null,
			details
		};
	};
	const isBlockingVerdict = verdict => {
		return verdict !== null && verdict.final && !verdict.passed;
	};
	const isProvenVerdict = verdict => {
		return verdict !== null && verdict.final && verdict.passed;
	};
	class AvailabilityGate {
		static #environment = null;
		static #staticResult = null;
		static #verdict = null;
		static #verdictRestored = false;
		static #probePromise = null;
		static #probeAbort = null;
		static #probeHolders = 0;
		static #probeSignals = new Set();
		static #probeFailures = 0;
		static checkStatic() {
			if (AvailabilityGate.#staticResult) {
				return AvailabilityGate.#staticResult;
			}
			const settings = readSettings();
			if (!settings.enabled || Boolean(window.BXDesktopSystem)) {
				AvailabilityGate.#staticResult = {
					passed: false,
					reason: settings.enabled ? GateReason.Desktop : GateReason.Flag,
					details: {
						rendererString: '',
						cores: navigator.hardwareConcurrency ?? 0,
						memory: null
					}
				};
				return AvailabilityGate.#staticResult;
			}
			AvailabilityGate.#staticResult = evaluateStatic(settings, AvailabilityGate.#getEnvironment());
			return AvailabilityGate.#staticResult;
		}
		static isAvailableForMenu() {
			return AvailabilityGate.isUsable() && AvailabilityGate.fitsViewport();
		}
		static isUsable() {
			return AvailabilityGate.checkStatic().passed && !isBlockingVerdict(AvailabilityGate.getCachedVerdict());
		}
		static isProven() {
			return AvailabilityGate.checkStatic().passed && isProvenVerdict(AvailabilityGate.getCachedVerdict());
		}
		static fitsViewport() {
			if (navigator.userAgentData?.mobile === true) {
				return false;
			}
			return window.innerWidth >= MinDialogViewportWidth;
		}
		static getCachedVerdict() {
			if (!AvailabilityGate.#verdictRestored) {
				AvailabilityGate.#verdictRestored = true;
				AvailabilityGate.#verdict = readVerdict(AvailabilityGate.#getCacheKey());
			}
			if (AvailabilityGate.#verdict !== null && isVerdictExpired(AvailabilityGate.#verdict)) {
				AvailabilityGate.#verdict = null;
			}
			return AvailabilityGate.#verdict;
		}
		static ensureProbe(options = {}) {
			const cached = AvailabilityGate.getCachedVerdict();
			if (cached?.final) {
				return Promise.resolve(cached);
			}
			const staticResult = AvailabilityGate.checkStatic();
			if (!staticResult.passed) {
				return Promise.resolve({
					passed: false,
					final: true,
					avgFrameMs: 0,
					at: Date.now()
				});
			}
			if (!AvailabilityGate.#probePromise) {
				AvailabilityGate.#probeAbort = new AbortController();
				AvailabilityGate.#probePromise = AvailabilityGate.#probe();
			}
			AvailabilityGate.#trackConsumer(options.signal);
			return AvailabilityGate.#probePromise;
		}
		static #trackConsumer(signal) {
			if (!signal) {
				AvailabilityGate.#probeHolders++;
				return;
			}
			if (signal.aborted) {
				AvailabilityGate.#cancelIfAbandoned();
				return;
			}
			AvailabilityGate.#probeSignals.add(signal);
			signal.addEventListener('abort', () => {
				AvailabilityGate.#probeSignals.delete(signal);
				AvailabilityGate.#cancelIfAbandoned();
			}, {
				once: true
			});
		}
		static #cancelIfAbandoned() {
			if (AvailabilityGate.#probeHolders === 0 && AvailabilityGate.#probeSignals.size === 0) {
				AvailabilityGate.#probeAbort?.abort();
			}
		}
		static #settleVerdict(verdict) {
			if (verdict.final) {
				AvailabilityGate.#probeFailures = 0;
				return verdict;
			}
			if (!verdict.error) {
				return verdict;
			}
			AvailabilityGate.#probeFailures++;
			if (AvailabilityGate.#probeFailures < MaxProbeFailures) {
				return verdict;
			}
			return {
				passed: false,
				final: true,
				avgFrameMs: 0,
				at: Date.now()
			};
		}
		static async #probe() {
			try {
				const measured = await runProbe(readSettings(), AvailabilityGate.#probeAbort?.signal);
				const verdict = AvailabilityGate.#settleVerdict(measured);
				AvailabilityGate.#verdict = verdict;
				AvailabilityGate.#verdictRestored = true;
				if (verdict.final) {
					storeVerdict(AvailabilityGate.#getCacheKey(), verdict);
					main_core_events.EventEmitter.emit(AvailabilityEvent.onVerdict, {
						passed: verdict.passed
					});
				}
				return verdict;
			} finally {
				AvailabilityGate.#probePromise = null;
				AvailabilityGate.#probeAbort = null;
				AvailabilityGate.#probeHolders = 0;
				AvailabilityGate.#probeSignals.clear();
			}
		}
		static #getEnvironment() {
			AvailabilityGate.#environment ??= readEnvironment();
			return AvailabilityGate.#environment;
		}
		static #getCacheKey() {
			const environment = AvailabilityGate.#getEnvironment();
			const settings = readSettings();
			return buildProbeCacheKey(environment.rendererString, environment.cores, MODEL_VERSION, settings.probeFrames, settings.probeThresholdMs);
		}
	}

	const BackgroundBlurEvent = Object.freeze({
		onModeChange: 'CallBackgroundBlur::onModeChange',
		onError: 'CallBackgroundBlur::onError',
		onStats: 'CallBackgroundBlur::onStats'
	});
	const textureBoundOptions = (width, height) => {
		if (Math.max(width, height) <= MaxBackgroundTextureSize) {
			return null;
		}
		return width >= height ? {
			resizeWidth: MaxBackgroundTextureSize,
			resizeQuality: 'high'
		} : {
			resizeHeight: MaxBackgroundTextureSize,
			resizeQuality: 'high'
		};
	};
	const InitFailedErrorName = 'BackgroundBlurInitFailed';
	const scopedStorageKey = key => {
		return `${key}:${Number(main_core.Loc.getMessage('USER_ID')) || 0}`;
	};
	const readStorage = key => {
		try {
			return window.localStorage.getItem(scopedStorageKey(key));
		} catch {
			return null;
		}
	};
	const writeStorage = (key, value) => {
		try {
			window.localStorage.setItem(scopedStorageKey(key), value);
		} catch {
		}
	};
	const isAllowedBackgroundUrl = url => {
		try {
			return new URL(url, window.location.origin).origin === window.location.origin;
		} catch {
			return false;
		}
	};
	class BackgroundBlurService {
		#mode;
		#pipelines = new Set();
		#sourceByClone = new WeakMap();
		#watchdogTimerId = 0;
		#background = null;
		#backgroundUrl = '';
		#dialogOpen = false;
		#backgroundImageId = '';
		#backgroundPromise = null;
		#backgroundRequestId = 0;
		#backgroundOwner = 0;
		#probeInFlight = null;
		#pendingProbedMode = null;
		#storedBackgroundUrl = '';
		#storedBackgroundIsVideo = false;
		#supported = null;
		#restored = false;
		#modeDecisions = 0;
		#replacedBackground = null;
		#discardedBackgrounds = [];
		#warmWorker = null;
		#warmWorkerTimerId = 0;
		constructor() {
			setWarmWorkerSink(worker => this.#storeWarmWorker(worker));
			this.#mode = BlurMode.Off;
			main_core_events.EventEmitter.subscribe(BackgroundDialogEvent.opened, () => {
				this.#dialogOpen = true;
			});
			main_core_events.EventEmitter.subscribe(BackgroundDialogEvent.closed, () => {
				this.#dialogOpen = false;
				this.#releaseUnusedBackground();
			});
		}
		#releaseUnusedBackground() {
			if (this.#dialogOpen || this.#mode === BlurMode.Image || !this.#background || this.#replacedBackground) {
				return;
			}
			this.#pipelines.forEach(pipeline => pipeline.setBackground(null));
			this.#background.close();
			this.#background = null;
			this.#backgroundUrl = '';
		}
		#restoreSettings() {
			if (this.#restored) {
				return;
			}
			this.#restored = true;
			const storedMode = readStorage(StorageKey);
			this.#mode = BackgroundBlurService.#isValidMode(storedMode) ? storedMode : BlurMode.Off;
			const storedUrl = readStorage(StorageKeyImageUrl);
			if (storedUrl && isAllowedBackgroundUrl(storedUrl)) {
				this.#backgroundImageId = readStorage(StorageKeyImageId) ?? '';
				this.#storedBackgroundUrl = storedUrl;
				this.#storedBackgroundIsVideo = readStorage(StorageKeyImageIsVideo) === 'Y';
			} else if (this.#mode === BlurMode.Image) {
				this.#mode = BlurMode.Off;
			}
		}
		#ensureBackgroundLoaded() {
			if (!this.#backgroundPromise && this.#storedBackgroundUrl && !this.#background) {
				this.#backgroundPromise = this.#loadBackground(this.#storedBackgroundUrl, this.#storedBackgroundIsVideo);
			}
			return this.#backgroundPromise;
		}
		static #isValidMode(mode) {
			return Object.values(BlurMode).includes(mode);
		}
		get mode() {
			this.#restoreSettings();
			return this.#mode;
		}
		get isEnabled() {
			this.#restoreSettings();
			return this.#mode !== BlurMode.Off;
		}
		get hasPendingProbedMode() {
			return this.#pendingProbedMode !== null || this.#probeInFlight !== null;
		}
		get backgroundImageId() {
			this.#restoreSettings();
			return this.#mode === BlurMode.Image ? this.#backgroundImageId : '';
		}
		get backgroundImage() {
			this.#restoreSettings();
			if (this.#mode !== BlurMode.Image || !this.#storedBackgroundUrl) {
				return null;
			}
			return {
				url: this.#storedBackgroundUrl,
				id: this.#backgroundImageId,
				isVideo: this.#storedBackgroundIsVideo
			};
		}
		get hasActivePipelines() {
			return this.#pipelines.size > 0;
		}
		setMode(mode) {
			this.#applyMode(mode, false, true);
		}
		setModeAutomatically(mode) {
			this.#applyMode(mode, true, true);
		}
		#settleUnchangedMode(mode, persist) {
			if (!persist) {
				return;
			}
			this.#modeDecisions++;
			this.#pendingProbedMode = null;
			writeStorage(StorageKey, mode);
			if (mode !== BlurMode.Image) {
				this.#revertBackground(this.#backgroundOwner);
				this.#backgroundRequestId++;
				this.#backgroundOwner = this.#backgroundRequestId;
				this.#backgroundPromise = null;
				this.#releaseUnusedBackground();
			}
		}
		#applyMode(mode, automatic, persist) {
			this.#restoreSettings();
			if (!BackgroundBlurService.#isValidMode(mode)) {
				return;
			}
			if (mode === this.#mode) {
				this.#settleUnchangedMode(mode, persist);
				return;
			}
			if (mode === BlurMode.Image) {
				const loading = this.#ensureBackgroundLoaded();
				if (!this.#background && !loading) {
					return;
				}
				if (!this.#background && loading) {
					void loading.then(() => {
						if (this.#background && this.#mode === BlurMode.Image) {
							void this.#pushBackground();
						}
					});
				}
			}
			this.#mode = mode;
			if (mode !== BlurMode.Image) {
				this.#backgroundRequestId++;
				this.#revertBackground(this.#backgroundOwner);
				this.#backgroundOwner = this.#backgroundRequestId;
				this.#backgroundPromise = null;
			}
			if (persist) {
				this.#modeDecisions++;
				this.#pendingProbedMode = null;
				writeStorage(StorageKey, mode);
			}
			this.#pipelines.forEach(pipeline => pipeline.setMode(mode));
			this.#releaseUnusedBackground();
			this.#emitModeChange(automatic);
		}
		reportUnavailable(reason) {
			this.#emitError(BackgroundErrorType.Unavailable, new Error(`the machine cannot run the effect: ${reason}`), false);
		}
		async setImageBackground(imageBackground) {
			this.#restoreSettings();
			const {
				url,
				id,
				isVideo
			} = imageBackground;
			if (!url || !isAllowedBackgroundUrl(url)) {
				return false;
			}
			const requestId = ++this.#backgroundRequestId;
			let result = 'loaded';
			const held = this.#heldBackgroundFor(url);
			if (held && held === this.#background) {
				this.#backgroundOwner = requestId;
			} else {
				const adopted = held ? await this.#adoptHeldBackground(held, url, requestId) : null;
				if (adopted) {
					result = adopted;
				} else {
					this.#backgroundPromise = this.#loadBackground(url, isVideo, requestId);
					result = await this.#backgroundPromise;
				}
			}
			if (result !== 'loaded' || requestId !== this.#backgroundOwner) {
				return false;
			}
			if (!(await this.#pushBackground())) {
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
			this.#pipelines.forEach(pipeline => pipeline.setMode(BlurMode.Image));
			this.#emitModeChange();
			return true;
		}
		ensureProbedMode() {
			if (!this.#probeInFlight) {
				this.#probeInFlight = this.#runProbedMode().finally(() => {
					this.#probeInFlight = null;
				});
			}
			return this.#probeInFlight;
		}
		async #runProbedMode() {
			const desired = this.#pendingProbedMode ?? (this.isEnabled ? this.#mode : null);
			if (!desired) {
				return true;
			}
			this.#pendingProbedMode = null;
			const decisions = this.#modeDecisions;
			try {
				this.#applyMode(BlurMode.Off, true, false);
				const verdict = await AvailabilityGate.ensureProbe();
				if (!verdict.final) {
					this.#pendingProbedMode = desired;
					return false;
				}
				if (!verdict.passed) {
					writeStorage(StorageKey, BlurMode.Off);
					this.#emitError(BackgroundErrorType.Unavailable, new Error(`the machine cannot run the effect: ${verdict.avgFrameMs.toFixed(1)} ms per frame`), false);
					return true;
				}
				if (this.#mode === BlurMode.Off && decisions === this.#modeDecisions) {
					this.#applyMode(desired, true, false);
				}
				return true;
			} catch (error) {
				console.error('BackgroundBlur: availability probe failed', error);
				this.#pendingProbedMode = desired;
				return false;
			}
		}
		isSupported() {
			if (this.#supported === null) {
				this.#supported = BackgroundBlurService.#detectSupport();
			}
			return this.#supported;
		}
		static #detectSupport() {
			if (!BackgroundBlurService.#isChromium() || !WorkerPipeline.isSupported() || typeof WebAssembly !== 'object') {
				return false;
			}
			try {
				return new OffscreenCanvas(1, 1).getContext('webgl2') !== null;
			} catch {
				return false;
			}
		}
		static #isChromium() {
			const brands = navigator.userAgentData?.brands;
			if (Array.isArray(brands)) {
				return brands.some(brand => brand.brand === 'Chromium');
			}
			return /Chrome|Chromium|Edg/.test(navigator.userAgent) && !/OPR|Firefox/.test(navigator.userAgent);
		}
		async processStream(stream, options = {}) {
			const videoTrack = stream.getVideoTracks()[0];
			if (!videoTrack) {
				return stream;
			}
			const processedTrack = await this.processTrack(videoTrack, options);
			if (processedTrack === videoTrack) {
				return stream;
			}
			return new MediaStream([...stream.getAudioTracks(), processedTrack]);
		}
		async #awaitBackgroundForCapture(signal) {
			if (this.#mode !== BlurMode.Image) {
				return true;
			}
			const result = await BackgroundBlurService.#untilAborted(this.#ensureBackgroundLoaded(), signal);
			if (result === 'aborted') {
				return false;
			}
			if (result === 'failed' && this.#mode === BlurMode.Image) {
				this.#applyMode(BlurMode.Hard, true, true);
			}
			return true;
		}
		#retryUndeliveredBackground() {
			const owner = this.#backgroundOwner;
			void this.#pushBackground().then(delivered => {
				if (delivered || owner !== this.#backgroundOwner || this.#mode !== BlurMode.Image) {
					return;
				}
				this.#applyMode(BlurMode.Hard, true, true);
			});
		}
		#createPipeline(track, mode, background) {
			const pipeline = new WorkerPipeline({
				track,
				mode,
				background,
				worker: this.#takeWarmWorker(),
				onError: (error, fatal) => {
					const trackEnded = pipeline.outputTrack?.readyState === 'ended' || pipeline.inputTrack.readyState === 'ended';
					if (trackEnded) {
						this.#stopPipeline(pipeline);
						return;
					}
					console.error('BackgroundBlur: pipeline error', error);
					this.#emitError(pipeline.isReady ? BackgroundErrorType.Processing : BackgroundErrorType.Model, error, fatal);
					if (fatal) {
						this.#stopPipeline(pipeline);
						this.#applyMode(BlurMode.Off, true, true);
					}
				},
				onModeReverted: () => this.#handleModeReverted(),
				onSlowdown: (fps, inputFps) => this.#emitError(BackgroundErrorType.Performance, new Error(`the effect cannot keep up with the camera: ${fps} fps out of ${inputFps}`), false),
				onStats: stats => main_core_events.EventEmitter.emit(BackgroundBlurEvent.onStats, stats)
			});
			return pipeline;
		}
		async processTrack(track, options = {}) {
			this.#restoreSettings();
			if (!this.isSupported()) {
				return track;
			}
			if (!(await this.#awaitBackgroundForCapture(options.signal))) {
				return track;
			}
			const cloning = this.#cloneBackground();
			const cloned = await BackgroundBlurService.#untilAborted(cloning, options.signal);
			if (cloned === 'aborted') {
				void cloning.then(bitmap => bitmap?.close()).catch(() => null);
				return track;
			}
			let background = cloned;
			const mode = this.#mode;
			if (mode !== BlurMode.Image && background) {
				background.close();
				background = null;
			}
			if (options.signal?.aborted) {
				background?.close();
				return track;
			}
			const pipeline = this.#createPipeline(track, mode, background);
			let outputTrack;
			try {
				outputTrack = pipeline.start();
			} catch (error) {
				console.error('BackgroundBlur: pipeline start failed', error);
				this.#stopPipeline(pipeline);
				this.#emitError(BackgroundErrorType.Model, error, true);
				if (options.readyTimeoutMs) {
					const initError = new Error(error instanceof Error ? error.message : String(error));
					initError.name = InitFailedErrorName;
					throw initError;
				}
				this.#applyMode(BlurMode.Off, true, true);
				return track;
			}
			this.#pipelines.add(pipeline);
			track.addEventListener('ended', () => this.#stopPipeline(pipeline));
			this.#startWatchdog();
			if (mode !== this.#mode) {
				pipeline.setMode(this.#mode);
			}
			if (this.#mode === BlurMode.Image && !background) {
				this.#retryUndeliveredBackground();
			}
			if (options.readyTimeoutMs) {
				const ready = await this.#awaitReady(pipeline, options.readyTimeoutMs, options.signal);
				if (!ready) {
					return track;
				}
			}
			return outputTrack;
		}
		async #awaitReady(pipeline, timeoutMs, signal) {
			let timerId = 0;
			const expiration = new Promise((resolve, reject) => {
				timerId = window.setTimeout(() => reject(new Error('Background blur pipeline init timed out')), timeoutMs);
			});
			try {
				const outcome = await BackgroundBlurService.#untilAborted(Promise.race([pipeline.whenReady(), expiration]), signal);
				if (outcome === 'aborted') {
					this.#stopPipeline(pipeline);
					return false;
				}
				return true;
			} catch (error) {
				this.#stopPipeline(pipeline);
				const initError = new Error(error instanceof Error ? error.message : String(error));
				initError.name = InitFailedErrorName;
				throw initError;
			} finally {
				window.clearTimeout(timerId);
			}
		}
		static #untilAborted(awaited, signal) {
			if (!signal) {
				return Promise.resolve(awaited);
			}
			if (signal.aborted) {
				return Promise.resolve('aborted');
			}
			const aborted = new Promise(resolve => {
				main_core.Event.bind(signal, 'abort', () => resolve('aborted'));
			});
			return Promise.race([Promise.resolve(awaited), aborted]);
		}
		isProcessedTrack(track) {
			if (!track) {
				return false;
			}
			return [...this.#pipelines].some(pipeline => pipeline.outputTrack === track);
		}
		getSourceTrack(track) {
			if (!track) {
				return null;
			}
			const adopted = this.#sourceByClone.get(track);
			if (adopted) {
				return adopted.readyState === 'live' ? adopted : null;
			}
			const pipeline = [...this.#pipelines].find(activePipeline => activePipeline.outputTrack === track);
			return pipeline?.inputTrack ?? null;
		}
		adoptTrackClone(original, clone) {
			if (!original || !clone) {
				return;
			}
			const source = this.getSourceTrack(original);
			if (source) {
				this.#sourceByClone.set(clone, source);
			}
		}
		getTrackFrameSize(track) {
			const settings = track?.getSettings() ?? {};
			if (settings.width) {
				return {
					width: settings.width,
					height: settings.height
				};
			}
			const sourceSettings = this.getSourceTrack(track)?.getSettings();
			return {
				width: sourceSettings?.width,
				height: sourceSettings?.height
			};
		}
		stopByOutputTrack(track) {
			const pipeline = [...this.#pipelines].find(activePipeline => activePipeline.outputTrack === track);
			if (!pipeline) {
				return false;
			}
			this.#stopPipeline(pipeline);
			return true;
		}
		stopAll() {
			[...this.#pipelines].forEach(pipeline => this.#stopPipeline(pipeline));
		}
		#stopPipeline(pipeline) {
			const worker = pipeline.stop({
				recycle: this.#warmWorker === null
			});
			if (worker) {
				this.#storeWarmWorker(worker);
			}
			this.#pipelines.delete(pipeline);
			if (this.#pipelines.size === 0) {
				window.clearInterval(this.#watchdogTimerId);
				this.#watchdogTimerId = 0;
			}
		}
		#storeWarmWorker(worker) {
			if (this.#warmWorker) {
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
		releaseWarmWorker() {
			if (this.#pipelines.size > 0) {
				return;
			}
			this.#takeWarmWorker()?.terminate();
		}
		#takeWarmWorker() {
			const worker = this.#warmWorker;
			if (!worker) {
				return null;
			}
			this.#warmWorker = null;
			worker.removeEventListener('error', this.#handleWarmWorkerError);
			if (this.#warmWorkerTimerId) {
				window.clearTimeout(this.#warmWorkerTimerId);
				this.#warmWorkerTimerId = 0;
			}
			return worker;
		}
		#handleWarmWorkerError = () => {
			this.#takeWarmWorker()?.terminate();
		};
		#startWatchdog() {
			if (this.#watchdogTimerId) {
				return;
			}
			this.#watchdogTimerId = window.setInterval(() => {
				[...this.#pipelines].filter(pipeline => {
					return pipeline.outputTrack?.readyState === 'ended' || pipeline.inputTrack.readyState === 'ended';
				}).forEach(pipeline => this.#stopPipeline(pipeline));
			}, WatchdogIntervalMs);
		}
		#handleModeReverted() {
			if (this.#mode === BlurMode.Off) {
				return;
			}
			this.#applyMode(BlurMode.Off, true, true);
		}
		#emitError(type, error, fatal) {
			main_core_events.EventEmitter.emit(BackgroundBlurEvent.onError, {
				type,
				message: error instanceof Error ? error.message : String(error),
				fatal
			});
		}
		#emitModeChange(automatic = false) {
			main_core_events.EventEmitter.emit(BackgroundBlurEvent.onModeChange, {
				mode: this.#mode,
				backgroundImageId: this.backgroundImageId,
				automatic
			});
		}
		async #loadBackground(url, isVideo, requestId) {
			const ticket = requestId ?? ++this.#backgroundRequestId;
			let bitmap = null;
			try {
				bitmap = await BackgroundBlurService.#withLoadBudget(signal => isVideo ? BackgroundBlurService.#grabVideoFrame(url, signal) : BackgroundBlurService.#loadImageBitmap(url, signal));
			} catch (error) {
				if (ticket !== this.#backgroundRequestId) {
					return 'superseded';
				}
				console.error('BackgroundBlur: background load failed', error);
				this.#emitError(BackgroundErrorType.Image, error, false);
				return 'failed';
			}
			if (ticket !== this.#backgroundRequestId) {
				bitmap?.close();
				return 'superseded';
			}
			if (!bitmap) {
				return 'failed';
			}
			this.#installBackground(bitmap, ticket, url);
			if (requestId === undefined) {
				this.#settleBackground();
			}
			return 'loaded';
		}
		static #withLoadBudget(load) {
			const abort = new AbortController();
			let timerId = 0;
			let expired = false;
			const expiration = new Promise((resolve, reject) => {
				timerId = window.setTimeout(() => {
					expired = true;
					abort.abort();
					reject(new Error('Background load timed out'));
				}, BackgroundLoadTimeoutMs);
			});
			const attempt = load(abort.signal).then(bitmap => {
				if (expired) {
					bitmap?.close();
				}
				return bitmap;
			});
			return Promise.race([attempt, expiration]).finally(() => window.clearTimeout(timerId));
		}
		static async #loadImageBitmap(url, signal) {
			const response = await fetch(url, {
				credentials: 'same-origin',
				signal
			});
			const blob = await response.blob();
			const bitmap = await createImageBitmap(blob);
			const options = textureBoundOptions(bitmap.width, bitmap.height);
			if (!options) {
				return bitmap;
			}
			bitmap.close();
			return createImageBitmap(blob, options);
		}
		static #grabVideoFrame(url, signal) {
			return new Promise((resolve, reject) => {
				const video = document.createElement('video');
				video.muted = true;
				video.playsInline = true;
				video.crossOrigin = 'anonymous';
				video.src = url;
				video.addEventListener('loadeddata', () => {
					const options = textureBoundOptions(video.videoWidth, video.videoHeight);
					createImageBitmap(video, options ?? {}).then(resolve, reject).finally(() => {
						video.src = '';
					});
				});
				video.addEventListener('error', () => reject(new Error('Background video load failed')));
				main_core.Event.bind(signal, 'abort', () => {
					video.src = '';
				});
			});
		}
		#heldBackgroundFor(url) {
			if (this.#background && url === this.#backgroundUrl) {
				return this.#background;
			}
			if (this.#replacedBackground?.bitmap && url === this.#replacedBackground.url) {
				return this.#replacedBackground.bitmap;
			}
			return null;
		}
		async #adoptHeldBackground(held, url, requestId) {
			const copy = await createImageBitmap(held).catch(() => null);
			if (requestId !== this.#backgroundRequestId) {
				copy?.close();
				return 'superseded';
			}
			if (!copy) {
				return null;
			}
			this.#installBackground(copy, requestId, url);
			return 'loaded';
		}
		#installBackground(bitmap, owner, url) {
			if (this.#replacedBackground === null) {
				this.#replacedBackground = {
					bitmap: this.#background,
					owner: this.#backgroundOwner,
					url: this.#backgroundUrl
				};
			} else if (this.#background) {
				this.#discardedBackgrounds.push(this.#background);
			}
			this.#background = bitmap;
			this.#backgroundOwner = owner;
			this.#backgroundUrl = url;
		}
		#settleBackground() {
			this.#replacedBackground?.bitmap?.close();
			this.#replacedBackground = null;
			this.#closeDiscardedBackgrounds();
		}
		#revertBackground(owner) {
			if (!this.#replacedBackground || this.#backgroundOwner !== owner) {
				return;
			}
			this.#background?.close();
			this.#background = this.#replacedBackground.bitmap;
			this.#backgroundOwner = this.#replacedBackground.owner;
			this.#backgroundUrl = this.#replacedBackground.url;
			this.#replacedBackground = null;
			this.#closeDiscardedBackgrounds();
		}
		#closeDiscardedBackgrounds() {
			this.#discardedBackgrounds.forEach(bitmap => bitmap.close());
			this.#discardedBackgrounds = [];
		}
		async #pushBackground() {
			const hasPicture = this.#background !== null;
			const owner = this.#backgroundOwner;
			const pipelines = [...this.#pipelines];
			const bitmaps = await Promise.all(pipelines.map(() => this.#cloneBackground()));
			const failed = hasPicture && pipelines.some((pipeline, index) => this.#pipelines.has(pipeline) && !bitmaps[index]);
			if (owner !== this.#backgroundOwner) {
				bitmaps.forEach(bitmap => bitmap?.close());
				return false;
			}
			if (failed) {
				bitmaps.forEach(bitmap => bitmap?.close());
				this.#emitError(BackgroundErrorType.Image, new Error('The background could not be copied for the pipeline'), false);
				return false;
			}
			pipelines.forEach((pipeline, index) => {
				const bitmap = bitmaps[index];
				if (!this.#pipelines.has(pipeline)) {
					bitmap?.close();
					return;
				}
				pipeline.setBackground(bitmap);
			});
			return true;
		}
		#cloneBackground() {
			if (!this.#background) {
				return Promise.resolve(null);
			}
			return createImageBitmap(this.#background).catch(() => null);
		}
	}
	const backgroundBlurService = new BackgroundBlurService();

	exports.AvailabilityEvent = AvailabilityEvent;
	exports.AvailabilityGate = AvailabilityGate;
	exports.BackgroundBlurEvent = BackgroundBlurEvent;
	exports.BackgroundDialogEvent = BackgroundDialogEvent;
	exports.BackgroundErrorType = BackgroundErrorType;
	exports.BlurMode = BlurMode;
	exports.GateReason = GateReason;
	exports.backgroundBlurService = backgroundBlurService;
	exports.isAllowedBackgroundUrl = isAllowedBackgroundUrl;

})(this.BX.Call.Lib = this.BX.Call.Lib || {}, BX, BX.Event);
//# sourceMappingURL=background-blur.bundle.js.map

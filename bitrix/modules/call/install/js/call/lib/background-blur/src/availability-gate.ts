import { Extension } from 'main.core';
import { EventEmitter } from 'main.core.events';

import {
	AvailabilityEvent,
	GateReason,
	MaxProbeFailures,
	MinDialogViewportWidth,
	MODEL_VERSION,
	WebBackgroundDefaults,
} from './const';
import { WorkerPipeline } from './pipeline/worker-pipeline';
import { buildProbeCacheKey, isVerdictExpired, readVerdict, runProbe, storeVerdict } from './probe';
import type {
	GateEnvironment,
	GateReasonValue,
	ProbeVerdict,
	StaticCheckResult,
	WebBackgroundSettings,
} from './types';

// `Number(value) || fallback` swallows an explicit 0, which is exactly how an administrator turns
// a threshold off: the published configuration has to survive the read
const readNumber = (value: any, fallback: number): number => {
	const parsed = Number(value);

	return Number.isFinite(parsed) ? parsed : fallback;
};

const readSettings = (): WebBackgroundSettings => {
	const raw: Record<string, any> = Extension.getSettings('call.core').get('webBackground') ?? {};

	return {
		enabled: raw.enabled === true,
		minCores: readNumber(raw.minCores, WebBackgroundDefaults.minCores),
		minMemoryGb: readNumber(raw.minMemoryGb, WebBackgroundDefaults.minMemoryGb),
		rendererDenylist: Array.isArray(raw.rendererDenylist)
			? raw.rendererDenylist
			: [...WebBackgroundDefaults.rendererDenylist],
		// a zero here would measure nothing and pass everything, so these two keep a positive floor
		probeFrames: Math.max(1, readNumber(raw.probeFrames, WebBackgroundDefaults.probeFrames)),
		probeThresholdMs: Math.max(
			1,
			readNumber(raw.probeThresholdMs, WebBackgroundDefaults.probeThresholdMs),
		),
	};
};

const isChromium = (): boolean => {
	const brands = (navigator as any).userAgentData?.brands;
	if (Array.isArray(brands))
	{
		return brands.some((brand) => brand.brand === 'Chromium');
	}

	return /Chrome|Chromium|Edg/.test(navigator.userAgent) && !/OPR|Firefox/.test(navigator.userAgent);
};

// a throwaway 1x1 canvas, the working contexts must not be touched by the gate
const readWebglInfo = (): { rendererString: string, hasWebgl2: boolean } => {
	try
	{
		const canvas = document.createElement('canvas');
		canvas.width = 1;
		canvas.height = 1;

		const gl2 = canvas.getContext('webgl2');
		const gl = gl2 ?? canvas.getContext('webgl');
		if (!gl)
		{
			return { rendererString: '', hasWebgl2: false };
		}

		const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
		const renderer = debugInfo
			? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)
			: gl.getParameter(gl.RENDERER);

		gl.getExtension('WEBGL_lose_context')?.loseContext();

		return { rendererString: String(renderer ?? ''), hasWebgl2: gl2 !== null };
	}
	catch
	{
		return { rendererString: '', hasWebgl2: false };
	}
};

const readEnvironment = (): GateEnvironment => {
	const { rendererString, hasWebgl2 } = readWebglInfo();
	const deviceMemory = (navigator as any).deviceMemory;

	return {
		isDesktop: Boolean((window as any).BXDesktopSystem),
		isChromium: isChromium(),
		rendererString,
		cores: navigator.hardwareConcurrency ?? 0,
		memoryGb: typeof deviceMemory === 'number' ? deviceMemory : null,
		hasWebgl2,
		hasFramePipeline: WorkerPipeline.isSupported() && typeof WebAssembly === 'object',
	};
};

const matchesDenylist = (rendererString: string, denylist: string[]): boolean => {
	const renderer = rendererString.toLowerCase();

	return denylist.some((marker) => marker !== '' && renderer.includes(String(marker).toLowerCase()));
};

export const evaluateStatic = (settings: WebBackgroundSettings, environment: GateEnvironment): StaticCheckResult => {
	const details = {
		rendererString: environment.rendererString,
		cores: environment.cores,
		memory: environment.memoryGb,
	};
	const reject = (reason: GateReasonValue): StaticCheckResult => ({ passed: false, reason, details });

	if (!settings.enabled)
	{
		return reject(GateReason.Flag);
	}

	if (environment.isDesktop)
	{
		return reject(GateReason.Desktop);
	}

	if (!environment.isChromium)
	{
		return reject(GateReason.Browser);
	}

	if (matchesDenylist(environment.rendererString, settings.rendererDenylist))
	{
		return reject(GateReason.Renderer);
	}

	if (environment.cores < settings.minCores)
	{
		return reject(GateReason.Cores);
	}

	if (environment.memoryGb !== null && environment.memoryGb < settings.minMemoryGb)
	{
		return reject(GateReason.Memory);
	}

	if (!environment.hasWebgl2)
	{
		return reject(GateReason.Webgl2);
	}

	// Checked here rather than only in the service: the probe runs in a worker, where these
	// constructors are not needed and their absence goes unnoticed. A machine could pass the
	// measurement, get the gallery, store a mode - and then be refused the re-publication,
	// leaving the participants on untouched video with the interface showing an effect.
	if (!environment.hasFramePipeline)
	{
		return reject(GateReason.Pipeline);
	}

	return { passed: true, reason: null, details };
};

export const isBlockingVerdict = (verdict: ProbeVerdict | null): boolean => {
	return verdict !== null && verdict.final && !verdict.passed;
};

// a measurement that finished and passed; an interrupted one proves nothing, and a missing one
// means this machine has never been measured for this configuration
export const isProvenVerdict = (verdict: ProbeVerdict | null): boolean => {
	return verdict !== null && verdict.final && verdict.passed;
};

export class AvailabilityGate
{
	static #environment: GateEnvironment | null = null;
	static #staticResult: StaticCheckResult | null = null;
	static #verdict: ProbeVerdict | null = null;
	static #verdictRestored: boolean = false;
	static #probePromise: Promise<ProbeVerdict> | null = null;
	static #probeAbort: AbortController | null = null;
	// consumers that cannot walk away from the running measurement, and the signals of those that can
	static #probeHolders: number = 0;
	static #probeSignals: Set<AbortSignal> = new Set();
	// measurements in a row that could not run at all; see MaxProbeFailures
	static #probeFailures: number = 0;

	static checkStatic(): StaticCheckResult
	{
		if (AvailabilityGate.#staticResult)
		{
			return AvailabilityGate.#staticResult;
		}

		const settings = readSettings();

		// the flag and the desktop marker are decided before the environment snapshot:
		// reading it creates a WebGL context, a price a disabled feature must not charge
		if (!settings.enabled || Boolean((window as any).BXDesktopSystem))
		{
			AvailabilityGate.#staticResult = {
				passed: false,
				reason: settings.enabled ? GateReason.Desktop : GateReason.Flag,
				details: {
					rendererString: '',
					cores: navigator.hardwareConcurrency ?? 0,
					memory: null,
				},
			};

			return AvailabilityGate.#staticResult;
		}

		AvailabilityGate.#staticResult = evaluateStatic(settings, AvailabilityGate.#getEnvironment());

		return AvailabilityGate.#staticResult;
	}

	/**
	 * Whether the item belongs in the menu. A machine nobody measured yet counts as available:
	 * the probe runs when the dialog is opened, and hiding the feature until then would hide it
	 * from everyone on their first call.
	 *
	 * The window check lives here rather than at the call sites: every entry point that offers the
	 * item - camera menu, dialog, onboarding - has to apply it, and one that forgets leaves a
	 * reachable popup over a track nothing processes.
	 */
	static isAvailableForMenu(): boolean
	{
		return AvailabilityGate.isUsable() && AvailabilityGate.fitsViewport();
	}

	/**
	 * Whether this machine can run the effect at all: the static screening passed and no
	 * measurement rejected it. The window size is deliberately not part of it - capture and the
	 * re-publication that follows a mode change must keep working on a narrowed window, or an
	 * effect switched off there would leave the published track in the pipeline forever.
	 */
	static isUsable(): boolean
	{
		return AvailabilityGate.checkStatic().passed
			&& !isBlockingVerdict(AvailabilityGate.getCachedVerdict());
	}

	/**
	 * Whether a measurement on this very machine backs the effect. Stricter than the menu check
	 * on purpose: starting the pipeline off a stored preference alone would put the full load on
	 * a device that was never measured - after a model bump, a hardware change or a cleared key.
	 */
	static isProven(): boolean
	{
		return AvailabilityGate.checkStatic().passed && isProvenVerdict(AvailabilityGate.getCachedVerdict());
	}

	/**
	 * Whether the page can hold the dialog. Only the width counts: the dialog scrolls inside itself,
	 * and a page cut short by docked developer tools or a high zoom is still an ordinary window. A
	 * phone browser has no room for it at any size. Not part of isProven() on purpose - an effect
	 * already running must survive the window being narrowed, it is only the dialog that cannot.
	 */
	static fitsViewport(): boolean
	{
		if ((navigator as any).userAgentData?.mobile === true)
		{
			return false;
		}

		return window.innerWidth >= MinDialogViewportWidth;
	}

	static getCachedVerdict(): ProbeVerdict | null
	{
		if (!AvailabilityGate.#verdictRestored)
		{
			AvailabilityGate.#verdictRestored = true;
			AvailabilityGate.#verdict = readVerdict(AvailabilityGate.#getCacheKey());
		}

		// the ttl used to be checked only on the read from localStorage, so a tab left open longer
		// than a week kept a rejection forever: the promised re-measurement never came and the item
		// stayed hidden until a reload
		if (AvailabilityGate.#verdict !== null && isVerdictExpired(AvailabilityGate.#verdict))
		{
			AvailabilityGate.#verdict = null;
		}

		return AvailabilityGate.#verdict;
	}

	/**
	 * A measurement is shared by everyone who asks for it while it runs. A caller that can walk
	 * away - the dialog, which the user closes - passes a signal; when the last such caller is
	 * gone and nobody is holding the run unconditionally, the worker is stopped instead of
	 * spending another minute on wasm and a warm engine for an answer nobody will read.
	 */
	static ensureProbe(options: { signal?: AbortSignal } = {}): Promise<ProbeVerdict>
	{
		const cached = AvailabilityGate.getCachedVerdict();
		if (cached?.final)
		{
			return Promise.resolve(cached);
		}

		const staticResult = AvailabilityGate.checkStatic();
		if (!staticResult.passed)
		{
			return Promise.resolve({ passed: false, final: true, avgFrameMs: 0, at: Date.now() });
		}

		if (!AvailabilityGate.#probePromise)
		{
			AvailabilityGate.#probeAbort = new AbortController();
			AvailabilityGate.#probePromise = AvailabilityGate.#probe();
		}

		AvailabilityGate.#trackConsumer(options.signal);

		return AvailabilityGate.#probePromise;
	}

	// a caller without a signal - the capture layer, which needs the answer to publish at all -
	// holds the run to the end; one with a signal only holds it while it is still interested
	static #trackConsumer(signal?: AbortSignal): void
	{
		if (!signal)
		{
			AvailabilityGate.#probeHolders++;

			return;
		}

		if (signal.aborted)
		{
			AvailabilityGate.#cancelIfAbandoned();

			return;
		}

		AvailabilityGate.#probeSignals.add(signal);
		signal.addEventListener('abort', () => {
			AvailabilityGate.#probeSignals.delete(signal);
			AvailabilityGate.#cancelIfAbandoned();
		}, { once: true });
	}

	static #cancelIfAbandoned(): void
	{
		if (AvailabilityGate.#probeHolders === 0 && AvailabilityGate.#probeSignals.size === 0)
		{
			AvailabilityGate.#probeAbort?.abort();
		}
	}

	/**
	 * What the gate makes of a measurement that came back.
	 *
	 * A measurement that could not run is not the same as one that was interrupted, and the
	 * difference matters more than it looks. An interrupted one leaves nothing decided on
	 * purpose: the tab was hidden, the dialog was closed, and the next open measures again.
	 * One that could not run - no worker, no wasm, a policy that forbids them - would give that
	 * same answer forever, and a stored effect waiting for it leaves the camera off on every
	 * capture, with the gallery that would let the user switch the effect off hidden behind the
	 * very same failure. So the second one in a row is taken as the answer: the effect needs
	 * exactly what the measurement could not get.
	 */
	static #settleVerdict(verdict: ProbeVerdict): ProbeVerdict
	{
		if (verdict.final)
		{
			AvailabilityGate.#probeFailures = 0;

			return verdict;
		}

		// interrupted, not failed: nothing is decided and nothing is counted
		if (!verdict.error)
		{
			return verdict;
		}

		AvailabilityGate.#probeFailures++;
		if (AvailabilityGate.#probeFailures < MaxProbeFailures)
		{
			return verdict;
		}

		return { passed: false, final: true, avgFrameMs: 0, at: Date.now() };
	}

	static async #probe(): Promise<ProbeVerdict>
	{
		try
		{
			const measured = await runProbe(readSettings(), AvailabilityGate.#probeAbort?.signal);
			const verdict = AvailabilityGate.#settleVerdict(measured);
			AvailabilityGate.#verdict = verdict;
			AvailabilityGate.#verdictRestored = true;

			// an interrupted measurement is no verdict: persisting it would overwrite a stored
			// final one and force a re-measure on every following open
			if (verdict.final)
			{
				storeVerdict(AvailabilityGate.#getCacheKey(), verdict);
				// and only a final one changes the answer this gate gives, so only it is announced
				EventEmitter.emit(AvailabilityEvent.onVerdict, { passed: verdict.passed });
			}

			return verdict;
		}
		finally
		{
			AvailabilityGate.#probePromise = null;
			AvailabilityGate.#probeAbort = null;
			AvailabilityGate.#probeHolders = 0;
			AvailabilityGate.#probeSignals.clear();
		}
	}

	static #getEnvironment(): GateEnvironment
	{
		AvailabilityGate.#environment ??= readEnvironment();

		return AvailabilityGate.#environment;
	}

	static #getCacheKey(): string
	{
		const environment = AvailabilityGate.#getEnvironment();
		const settings = readSettings();

		return buildProbeCacheKey(
			environment.rendererString,
			environment.cores,
			MODEL_VERSION,
			settings.probeFrames,
			settings.probeThresholdMs,
		);
	}
}

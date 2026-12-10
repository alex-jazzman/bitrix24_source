import { Dom, Event, Type } from 'main.core';

import { type LoadEvent, type LoadGraphClientConfig, type LoadSource } from '../types';
import { LoadSeriesModel, type ApplyResult, type SeriesView } from '../model/series-model';
import { DEFAULT_BAND_WINDOW } from '../model/stats';
import { DemoLoadSource } from '../source/demo-load-source';
import { computeGeometry, type Geometry } from '../render/geometry';
import { paintFrame, type PainterLabels } from '../render/painter';
import { readPalette, DEFAULT_PALETTE, type Palette } from '../render/palette';
import { VisibilityGate, type VisibilityGateEnvironment } from './visibility-gate';
import { describeForScreenReader, painterLabels } from './labels';

export const LIVE_CLASS = '--load-graph-live';

const SCENE_SELECTOR = '[data-testid="bizproc-ai-agents-load-graph"]';
const TEXT_SELECTOR = '.ai-agents-header-container';
const CANVAS_CLASS = 'bizproc-ai-agents-load-graph__canvas';
const DESCRIPTION_CLASS = 'bizproc-ai-agents-load-graph__description';

const SHIFT_DURATION_MS = 400;
const MAX_FRAME_STEP_S = 0.05;
const SPRING_STIFFNESS = 70;
const SPRING_DAMPING = 16;
const SETTLE_EPSILON = 0.01;

export type LoadSourceFactory = (config: LoadGraphClientConfig) => LoadSource;

export type ControllerEnvironment = VisibilityGateEnvironment & {
	window: EventTarget & Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame' | 'devicePixelRatio'>;
	now(): number;
	ResizeObserver: typeof ResizeObserver | undefined;
};

type ControllerParams = {
	wrapper: HTMLElement;
	scene: HTMLElement;
	source: LoadSource;
	config: LoadGraphClientConfig;
	environment: ControllerEnvironment;
};

const sourceFactories: Map<string, LoadSourceFactory> = new Map();
const instances: WeakMap<HTMLElement, LoadGraphController> = new WeakMap();

/**
 * Registers a data source for config.source. Internal to the extension: it is not exported
 * to the BX namespace, so the set of sources does not depend on the script loading order.
 */
export function registerLoadSource(name: string, factory: LoadSourceFactory): void
{
	sourceFactories.set(name, factory);
}

registerLoadSource('demo', (config) => new DemoLoadSource({ intervalMs: config.intervalMs }));

function defaultEnvironment(): ControllerEnvironment
{
	return {
		window,
		document,
		now: (): number => performance.now(),
		ResizeObserver: window.ResizeObserver,
		IntersectionObserver: window.IntersectionObserver,
		matchMedia: window.matchMedia ? (query: string): MediaQueryList => window.matchMedia(query) : undefined,
	};
}

/**
 * Runs the graph: source events go to the model, the model is painted on canvas.
 * Animation frames run only while the visibility gate is active and something moves.
 */
export class LoadGraphController
{
	readonly #wrapper: HTMLElement;
	readonly #scene: HTMLElement;
	readonly #source: LoadSource;
	readonly #config: LoadGraphClientConfig;
	readonly #environment: ControllerEnvironment;
	readonly #model: LoadSeriesModel = new LoadSeriesModel({ capacity: 0 });

	readonly #canvas: HTMLCanvasElement;
	readonly #ctx: CanvasRenderingContext2D;
	readonly #description: HTMLElement;
	#gate: VisibilityGate | null = null;
	#resizeObserver: ResizeObserver | null = null;
	#unsubscribe: (() => void) | null = null;

	#geometry: Geometry | null = null;
	#palette: Palette = { ...DEFAULT_PALETTE };
	#labels: PainterLabels | null = null;
	#requestedWindow: number = 0;
	#sourceRunning: boolean = true;

	#frameId: number | null = null;
	#frameCount: number = 0;
	#lastFrameAt: number | null = null;
	#shiftStartedAt: number | null = null;
	#openValue: number | null = null;
	#openVelocity: number = 0;
	#isLive: boolean = false;
	#hasSnapshot: boolean = false;
	#started: boolean = false;
	#begun: boolean = false;
	#destroyed: boolean = false;

	constructor(params: ControllerParams)
	{
		this.#wrapper = params.wrapper;
		this.#scene = params.scene;
		this.#source = params.source;
		this.#config = params.config;
		this.#environment = params.environment;

		this.#canvas = Dom.create('canvas', {
			attrs: { 'aria-hidden': 'true' },
			props: { className: CANVAS_CLASS },
		}) as HTMLCanvasElement;
		const ctx = this.#canvas.getContext('2d');
		if (!ctx)
		{
			throw new Error('canvas 2D context is not available');
		}

		this.#ctx = ctx;
		this.#description = Dom.create('div', {
			attrs: { role: 'img' },
			props: { className: DESCRIPTION_CLASS },
		});
	}

	start(): void
	{
		if (this.#started || this.#destroyed)
		{
			return;
		}

		this.#started = true;
		this.#createNodes();

		if (this.#environment.document.readyState === 'complete')
		{
			this.#begin();
		}
		else
		{
			Event.bind(this.#environment.window, 'load', this.#handleLoad);
		}
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		Event.unbind(this.#environment.window, 'load', this.#handleLoad);
		this.#cancelFrame();
		this.#gate?.destroy();
		this.#resizeObserver?.disconnect();
		this.#unsubscribe?.();
		this.#source.destroy();

		Dom.remove(this.#canvas);
		Dom.remove(this.#description);
		Dom.removeClass(this.#wrapper, LIVE_CLASS);
		if (instances.get(this.#wrapper) === this)
		{
			instances.delete(this.#wrapper);
		}
	}

	getFrameCount(): number
	{
		return this.#frameCount;
	}

	getView(): SeriesView
	{
		return this.#model.getView();
	}

	#createNodes(): void
	{
		Dom.append(this.#canvas, this.#scene);
		Dom.append(this.#description, this.#scene);
		this.#updateDescription();
	}

	#handleLoad = (): void => {
		Event.unbind(this.#environment.window, 'load', this.#handleLoad);
		this.#begin();
	};

	#begin(): void
	{
		if (this.#begun || this.#destroyed)
		{
			return;
		}

		this.#begun = true;
		this.#gate = new VisibilityGate(this.#wrapper, this.#handleGateChange, this.#environment);
		this.#syncSource();
		this.#unsubscribe = this.#source.subscribe(this.#handleEvent);

		const { ResizeObserver: Observer } = this.#environment;
		if (Observer)
		{
			this.#resizeObserver = new Observer((entries) => {
				const rect = entries[entries.length - 1]?.contentRect;
				this.#resize(rect?.width ?? 0, rect?.height ?? 0);
			});
			this.#resizeObserver.observe(this.#wrapper);
		}
		else
		{
			this.#resize(this.#wrapper.clientWidth, this.#wrapper.clientHeight);
		}
	}

	#resize(width: number, height: number): void
	{
		if (this.#destroyed)
		{
			return;
		}

		// layout is read here, on resize, and never inside a frame
		const text = this.#wrapper.querySelector(TEXT_SELECTOR);
		const textRight = text
			? text.getBoundingClientRect().right - this.#wrapper.getBoundingClientRect().left
			: 0;

		const geometry = computeGeometry({
			width,
			height,
			devicePixelRatio: this.#environment.window.devicePixelRatio,
			textRight,
		});
		this.#geometry = geometry;
		this.#palette = readPalette(this.#scene);

		const canvasWidth = Math.round(geometry.width * geometry.dpr);
		const canvasHeight = Math.round(geometry.height * geometry.dpr);
		if (this.#canvas.width !== canvasWidth || this.#canvas.height !== canvasHeight)
		{
			this.#canvas.width = canvasWidth;
			this.#canvas.height = canvasHeight;
		}

		// the model keeps history for the widest window, so only a window wider than ever is requested
		this.#model.setCapacity(geometry.capacity);
		const windowSize = geometry.capacity > 0 ? geometry.capacity + DEFAULT_BAND_WINDOW : 0;
		if (windowSize > this.#requestedWindow)
		{
			this.#requestedWindow = windowSize;
			this.#source.requestWindow(windowSize);
		}

		this.#repaint();
	}

	#handleEvent = (event: LoadEvent): void => {
		if (this.#destroyed)
		{
			return;
		}

		const result = this.#model.apply(event);
		if (result === 'none')
		{
			return;
		}

		this.#updateOpenAnimation(result);
		if (result === 'progress')
		{
			this.#scheduleFrame();

			return;
		}

		this.#updateDescription();
		this.#repaint();
	};

	#updateOpenAnimation(result: ApplyResult): void
	{
		const view = this.#model.getView();
		if (result === 'reset')
		{
			this.#hasSnapshot = true;
			this.#shiftStartedAt = null;
			this.#openValue = view.open?.value ?? this.#lastClosedValue(view);
			this.#openVelocity = 0;
			this.#labels = painterLabels(view);
		}
		else if (result === 'shift')
		{
			this.#shiftStartedAt = view.skippedShifts > 0 ? null : this.#environment.now();
			this.#openValue = this.#lastClosedValue(view);
			this.#openVelocity = 0;
		}
		else if (this.#openValue === null)
		{
			this.#openValue = view.open?.value ?? null;
		}
	}

	#lastClosedValue(view: SeriesView): number | null
	{
		return view.closed.length > 0 ? view.closed[view.closed.length - 1].value : null;
	}

	#targetValue(): number | null
	{
		return this.#model.getView().open?.value ?? this.#openValue;
	}

	#handleGateChange = (): void => {
		if (this.#destroyed)
		{
			return;
		}

		this.#syncSource();
		if (this.#gate?.isActive())
		{
			this.#lastFrameAt = null;
			this.#scheduleFrame(true);
		}
		else
		{
			this.#cancelFrame();
			this.#repaint();
		}
	};

	#syncSource(): void
	{
		const gate = this.#gate;
		if (gate === null)
		{
			return;
		}

		const shouldRun = gate.isVisible() && !(gate.isReducedMotion() && this.#config.isDemo);
		if (shouldRun === this.#sourceRunning)
		{
			return;
		}

		this.#sourceRunning = shouldRun;
		if (shouldRun)
		{
			this.#source.resume();
		}
		else
		{
			this.#source.pause();
		}
	}

	// Paints right away when frames cannot run, otherwise lets the next frame paint.
	#repaint(): void
	{
		if (this.#gate?.isActive())
		{
			this.#scheduleFrame(true);
		}
		else if (this.#gate?.isReducedMotion())
		{
			this.#paint({ shiftProgress: 1, openValue: this.#targetValue() });
		}
	}

	#scheduleFrame(force: boolean = false): void
	{
		if (this.#frameId !== null || this.#geometry === null || !this.#gate?.isActive())
		{
			return;
		}

		if (!force && !this.#isAnimating())
		{
			return;
		}

		this.#frameId = this.#environment.window.requestAnimationFrame(this.#handleFrame);
	}

	#cancelFrame(): void
	{
		if (this.#frameId !== null)
		{
			this.#environment.window.cancelAnimationFrame(this.#frameId);
			this.#frameId = null;
		}
	}

	#handleFrame = (): void => {
		this.#frameId = null;
		if (this.#destroyed)
		{
			return;
		}

		const now = this.#environment.now();
		const elapsed = this.#lastFrameAt === null ? 0 : (now - this.#lastFrameAt) / 1000;
		const step = Math.min(MAX_FRAME_STEP_S, Math.max(0, elapsed));
		this.#lastFrameAt = now;
		this.#stepSpring(step);

		const shiftProgress = this.#shiftStartedAt === null ? 1 : (now - this.#shiftStartedAt) / SHIFT_DURATION_MS;
		if (shiftProgress >= 1)
		{
			this.#shiftStartedAt = null;
		}

		if (this.#paint({ shiftProgress: Math.min(1, shiftProgress), openValue: this.#openValue }))
		{
			this.#frameCount++;
			this.#scheduleFrame();
		}
	};

	#stepSpring(step: number): void
	{
		const target = this.#targetValue();
		if (target === null || this.#openValue === null)
		{
			this.#openValue = target;
			this.#openVelocity = 0;

			return;
		}

		const acceleration = (target - this.#openValue) * SPRING_STIFFNESS - this.#openVelocity * SPRING_DAMPING;
		this.#openVelocity += acceleration * step;
		this.#openValue += this.#openVelocity * step;
		if (Math.abs(target - this.#openValue) < SETTLE_EPSILON && Math.abs(this.#openVelocity) < SETTLE_EPSILON)
		{
			this.#openValue = target;
			this.#openVelocity = 0;
		}
	}

	#isAnimating(): boolean
	{
		return this.#shiftStartedAt !== null || this.#openValue !== this.#targetValue() || this.#openVelocity !== 0;
	}

	#paint(frame: { shiftProgress: number; openValue: number | null }): boolean
	{
		// nothing is drawn before the first snapshot, so the static header stays until data arrives
		if (this.#geometry === null || !this.#hasSnapshot)
		{
			return false;
		}

		try
		{
			paintFrame(this.#ctx, this.#model.getView(), this.#geometry, frame, this.#palette, this.#labels);
		}
		catch (error)
		{
			// eslint-disable-next-line no-console
			console.warn('bizproc.ai-agents.load-graph: painting failed, static header is kept', error);
			this.destroy();

			return false;
		}

		if (!this.#isLive)
		{
			this.#isLive = true;
			Dom.addClass(this.#wrapper, LIVE_CLASS);
		}

		return true;
	}

	#updateDescription(): void
	{
		const text = describeForScreenReader(this.#model.getView());
		if (this.#description.getAttribute('aria-label') !== text)
		{
			this.#description.setAttribute('aria-label', text);
		}
	}
}

export function mountWithEnvironment(
	wrapper: HTMLElement | null,
	config: LoadGraphClientConfig,
	environment: ControllerEnvironment,
): LoadGraphController | null
{
	let controller: LoadGraphController | null = null;
	try
	{
		if (!Type.isDomNode(wrapper))
		{
			throw new Error('wrapper is not an element');
		}

		const scene = wrapper.querySelector(SCENE_SELECTOR);
		if (!Type.isDomNode(scene))
		{
			throw new Error('mount point is not found');
		}

		const factory = sourceFactories.get(config?.source);
		if (!factory)
		{
			throw new Error(`unknown source "${String(config?.source)}"`);
		}

		instances.get(wrapper)?.destroy();
		controller = new LoadGraphController({
			wrapper,
			scene: scene as HTMLElement,
			source: factory(config),
			config,
			environment,
		});
		controller.start();
		instances.set(wrapper, controller);

		return controller;
	}
	catch (error)
	{
		// eslint-disable-next-line no-console
		console.warn('bizproc.ai-agents.load-graph: graph is not mounted, static header is kept', error);
		controller?.destroy();

		return null;
	}
}

export function mount(wrapper: HTMLElement | null, config: LoadGraphClientConfig): LoadGraphController | null
{
	return mountWithEnvironment(wrapper, config, defaultEnvironment());
}

export function getInstance(wrapper: HTMLElement | null): LoadGraphController | null
{
	return wrapper ? instances.get(wrapper) ?? null : null;
}

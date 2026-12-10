/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizproc = this.BX.Bizproc || {};
this.BX.Bizproc.Ai = this.BX.Bizproc.Ai || {};
this.BX.Bizproc.Ai.Agents = this.BX.Bizproc.Ai.Agents || {};
(function (exports, main_core) {
	'use strict';

	const MIN_VALUE = 0;
	const MAX_VALUE = 100;
	function isFiniteNumber(raw) {
		return main_core.Type.isNumber(raw) && Number.isFinite(raw);
	}
	function normalizeValue(raw) {
		if (!isFiniteNumber(raw)) {
			return null;
		}
		return Math.min(MAX_VALUE, Math.max(MIN_VALUE, raw));
	}
	function normalizePoint(raw) {
		if (!main_core.Type.isObjectLike(raw)) {
			return null;
		}
		const {
			start,
			value,
			absolute
		} = raw;
		if (!isFiniteNumber(start)) {
			return null;
		}
		const point = {
			start,
			value: normalizeValue(value)
		};
		if (isFiniteNumber(absolute)) {
			point.absolute = absolute;
		}
		return point;
	}

	const DEFAULT_SMA_WINDOW = 8;
	const DEFAULT_BAND_WINDOW = 40;
	const DEFAULT_BAND_K = 1.28;
	const MIN_VARIANCE = 1;
	function sumWindow(values, end, size) {
		const result = {
			sum: 0,
			squares: 0,
			count: 0
		};
		for (let index = Math.max(0, end - size + 1); index <= end; index++) {
			const value = values[index];
			if (value !== null) {
				result.sum += value;
				result.squares += value * value;
				result.count++;
			}
		}
		return result;
	}
	function computeStats(values, options = {}) {
		const smaWindow = options.smaWindow ?? DEFAULT_SMA_WINDOW;
		const bandWindow = options.bandWindow ?? DEFAULT_BAND_WINDOW;
		const bandK = options.bandK ?? DEFAULT_BAND_K;
		const stats = {
			sma: [],
			low: [],
			high: []
		};
		for (let index = 0; index < values.length; index++) {
			const smaSums = sumWindow(values, index, smaWindow);
			stats.sma.push(smaSums.count > 0 ? smaSums.sum / smaSums.count : null);
			const bandSums = sumWindow(values, index, bandWindow);
			if (bandSums.count === 0) {
				stats.low.push(null);
				stats.high.push(null);
				continue;
			}
			const mean = bandSums.sum / bandSums.count;
			const deviation = Math.sqrt(Math.max(MIN_VARIANCE, bandSums.squares / bandSums.count - mean * mean));
			stats.low.push(mean - bandK * deviation);
			stats.high.push(mean + bandK * deviation);
		}
		return stats;
	}
	function openSma(values, openValue, smaWindow = DEFAULT_SMA_WINDOW) {
		const lastSums = sumWindow(values, values.length - 1, smaWindow);
		const lastSma = lastSums.count > 0 ? lastSums.sum / lastSums.count : null;
		if (openValue === null || lastSma === null) {
			return openValue ?? lastSma;
		}
		const weight = Math.min(smaWindow - 1, lastSums.count);
		return (lastSma * weight + openValue) / (weight + 1);
	}

	const DEFAULT_REVISION_DEPTH = 3;
	const EMPTY_STATS = Object.freeze({
		sma: [],
		low: [],
		high: []
	});
	function normalizePoints(raw) {
		if (!main_core.Type.isArray(raw)) {
			return [];
		}
		return raw.map(item => normalizePoint(item)).filter(item => item !== null);
	}
	class LoadSeriesModel {
		#capacity = 0;
		#retainedCapacity = 0;
		#revisionDepth;
		#initialized = false;
		#intervalMs = 0;
		#isDemo = false;
		#closed = [];
		#open = null;
		#pendingRevisions = new Map();
		#stats = EMPTY_STATS;
		#historyStats = EMPTY_STATS;
		#skippedShifts = 0;
		#closedView = Object.freeze([]);
		#view = null;
		constructor(options) {
			this.setCapacity(options.capacity);
			this.#revisionDepth = Math.max(0, Math.floor(options.revisionDepth ?? DEFAULT_REVISION_DEPTH));
		}
		setCapacity(capacity) {
			const normalized = Number.isFinite(capacity) ? Math.max(0, Math.floor(capacity)) : 0;
			if (normalized === this.#capacity) {
				return;
			}
			this.#capacity = normalized;
			this.#retainedCapacity = Math.max(this.#retainedCapacity, normalized);
			this.#commitView();
		}
		apply(event) {
			if (!main_core.Type.isPlainObject(event)) {
				return 'none';
			}
			if (event.type === 'snapshot') {
				return this.#applySnapshot(event.snapshot);
			}
			if (!this.#initialized) {
				return 'none';
			}
			switch (event.type) {
				case 'progress':
					return this.#applyProgress(event.start, event.value);
				case 'close':
					return this.#applyClose(event.point, event.nextOpenStart);
				case 'revise':
					return this.#applyRevise(event.points);
				default:
					return 'none';
			}
		}
		getView() {
			if (this.#view === null) {
				const values = this.#closedView.map(item => item.value);
				const openValue = this.#open?.value ?? null;
				this.#view = Object.freeze({
					intervalMs: this.#intervalMs,
					isDemo: this.#isDemo,
					closed: this.#closedView,
					open: this.#open === null ? null : Object.freeze({
						...this.#open
					}),
					stats: this.#stats,
					openSma: openSma(values, openValue),
					isEmpty: openValue === null && values.every(value => value === null),
					skippedShifts: this.#skippedShifts
				});
			}
			return this.#view;
		}
		#applySnapshot(snapshot) {
			if (!main_core.Type.isPlainObject(snapshot) || !Number.isFinite(snapshot.intervalMs) || snapshot.intervalMs <= 0) {
				return 'none';
			}
			const byStart = new Map();
			normalizePoints(snapshot.closed).forEach(item => byStart.set(item.start, item));
			this.#initialized = true;
			this.#intervalMs = snapshot.intervalMs;
			this.#isDemo = snapshot.isDemo === true;
			this.#closed = [...byStart.values()].sort((a, b) => a.start - b.start);
			this.#pendingRevisions.clear();
			this.#skippedShifts = 0;
			const open = normalizePoint(snapshot.open);
			this.#open = open !== null && open.start > this.#lastClosedStart() ? open : null;
			this.#commitClosed();
			return 'reset';
		}
		#applyProgress(start, value) {
			if (this.#open === null || start !== this.#open.start) {
				return 'none';
			}
			this.#open = {
				...this.#open,
				value: normalizeValue(value)
			};
			this.#view = null;
			return 'progress';
		}
		#applyClose(rawPoint, nextOpenStart) {
			const point = normalizePoint(rawPoint);
			const lastClosedStart = this.#lastClosedStart();
			if (point === null || point.start <= lastClosedStart) {
				return 'none';
			}
			this.#skippedShifts = this.#insertGaps(point.start);
			this.#closed.push(point);
			this.#applyPendingRevisions();
			this.#open = Number.isFinite(nextOpenStart) && nextOpenStart > point.start ? {
				start: nextOpenStart,
				value: null
			} : null;
			this.#commitClosed();
			return 'shift';
		}
		#applyRevise(rawPoints) {
			const recent = this.#revisionDepth > 0 ? this.#closed.slice(-this.#revisionDepth) : [];
			const recentStarts = new Set(recent.map(item => item.start));
			normalizePoints(rawPoints).forEach(item => {
				if (recentStarts.has(item.start)) {
					this.#pendingRevisions.set(item.start, item);
				}
			});
			return 'none';
		}
		#insertGaps(closeStart) {
			const expectedStart = this.#open?.start ?? this.#lastClosedStart() + this.#intervalMs;
			if (!Number.isFinite(expectedStart) || closeStart <= expectedStart) {
				return 0;
			}
			const missing = Math.ceil((closeStart - expectedStart) / this.#intervalMs);
			const inserted = Math.min(missing, this.#retainedLength());
			const firstStart = expectedStart + (missing - inserted) * this.#intervalMs;
			for (let index = 0; index < inserted; index++) {
				this.#closed.push({
					start: firstStart + index * this.#intervalMs,
					value: null
				});
			}
			return missing;
		}
		#applyPendingRevisions() {
			if (this.#pendingRevisions.size === 0) {
				return;
			}
			this.#closed = this.#closed.map(item => this.#pendingRevisions.get(item.start) ?? item);
			this.#pendingRevisions.clear();
		}
		#commitClosed() {
			const overflow = this.#closed.length - this.#retainedLength();
			if (overflow > 0) {
				this.#closed = this.#closed.slice(overflow);
			}
			this.#historyStats = computeStats(this.#closed.map(item => item.value));
			this.#commitView();
		}
		#commitView() {
			const from = Math.max(0, this.#closed.length - this.#visibleLength());
			this.#stats = from === 0 ? this.#historyStats : {
				sma: this.#historyStats.sma.slice(from),
				low: this.#historyStats.low.slice(from),
				high: this.#historyStats.high.slice(from)
			};
			this.#closedView = Object.freeze(this.#closed.slice(from).map(item => Object.freeze({
				...item
			})));
			this.#view = null;
		}
		#lastClosedStart() {
			return this.#closed.length > 0 ? this.#closed[this.#closed.length - 1].start : -Infinity;
		}
		#visibleLength() {
			return this.#capacity + DEFAULT_BAND_WINDOW;
		}
		#retainedLength() {
			return this.#retainedCapacity + DEFAULT_BAND_WINDOW;
		}
	}

	function createRng(seed) {
		let state = seed >>> 0;
		return () => {
			state = state + 0x6D2B79F5 >>> 0;
			let t = state;
			t = Math.imul(t ^ t >>> 15, t | 1);
			t ^= t + Math.imul(t ^ t >>> 7, t | 61);
			return ((t ^ t >>> 14) >>> 0) / 4_294_967_296;
		};
	}
	function gauss(rng) {
		const u = 1 - rng();
		const v = rng();
		return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
	}

	const DEMO_LOAD_PROCESS_OPTIONS = Object.freeze({
		base: 55,
		amp: 14,
		phase: -0.3,
		bgap: 38,
		lo: 20,
		hi: 95
	});
	const REFLECTION = 0.3;
	class LoadProcess {
		#rng;
		#lo;
		#hi;
		#base;
		#amp;
		#period;
		#phase;
		#burstGap;
		#burstWidth;
		#burstAmplitude;
		#burstVariance;
		#theta;
		#sigma;
		#time = 0;
		#value;
		#bursts = [];
		#nextBurst;
		#burstCount = 0;
		constructor(seed, options = {}) {
			const settings = {
				...DEMO_LOAD_PROCESS_OPTIONS,
				...options
			};
			this.#rng = createRng(seed);
			this.#lo = settings.lo ?? 20;
			this.#hi = settings.hi ?? 95;
			this.#base = settings.base ?? 50;
			this.#amp = settings.amp ?? 13;
			this.#period = settings.period ?? 170;
			this.#phase = settings.phase ?? 0;
			this.#burstGap = settings.bgap ?? 45;
			this.#burstWidth = settings.bw ?? 3;
			this.#burstAmplitude = settings.ba ?? 16;
			this.#burstVariance = settings.bv ?? 14;
			this.#theta = settings.theta ?? 0.28;
			this.#sigma = settings.sigma ?? 4.2;
			this.#value = settings.start ?? this.#base;
			this.#nextBurst = settings.firstBurst ?? 25 + this.#rng() * 30;
		}
		step() {
			const nextTime = this.#time + 1;
			while (nextTime >= this.#nextBurst) {
				this.#bursts.push({
					center: this.#nextBurst + 3 + this.#rng() * 3,
					width: this.#burstWidth + this.#rng() * 3,
					amplitude: this.#burstAmplitude + this.#rng() * this.#burstVariance
				});
				this.#burstCount++;
				this.#nextBurst += this.#burstGap + this.#rng() * 35;
			}
			this.#bursts = this.#bursts.filter(burst => this.#time < burst.center + 4 * burst.width);
			const decay = Math.exp(-this.#theta);
			const mean = this.#mean(nextTime);
			const noise = this.#sigma * Math.sqrt((1 - decay * decay) / (2 * this.#theta)) * gauss(this.#rng);
			let value = mean + (this.#value - mean) * decay + noise;
			if (value > this.#hi) {
				value = this.#hi - (value - this.#hi) * REFLECTION;
			}
			if (value < this.#lo) {
				value = this.#lo + (this.#lo - value) * REFLECTION;
			}
			this.#time = nextTime;
			this.#value = value;
			return value;
		}
		getBurstCount() {
			return this.#burstCount;
		}
		#mean(time) {
			let mean = this.#base + this.#amp * Math.sin(2 * Math.PI * time / this.#period + this.#phase);
			for (const burst of this.#bursts) {
				const z = (time - burst.center) / burst.width;
				mean += burst.amplitude * Math.exp(-z * z);
			}
			return mean;
		}
	}

	const DEFAULT_INTERVAL_MS = 2500;
	const WARMUP_STEPS = 80;
	const FIRST_SAMPLE_DELAY_MS = 100;
	const SAMPLE_MIN_DELAY_MS = 350;
	const SAMPLE_DELAY_SPREAD_MS = 300;
	const SAMPLE_NOISE = 3.2;
	const SAMPLE_SEED_OFFSET = 9;
	const BACKFILL_SEED_SALT = 0x5BD1E995;
	const MAX_CATCH_UP_INTERVALS = 2;
	const systemClock = {
		now: () => Date.now(),
		setTimeout: (fn, ms) => window.setTimeout(fn, ms),
		clearTimeout: id => window.clearTimeout(id)
	};
	class DemoLoadSource {
		#intervalMs;
		#clock;
		#seed;
		#process;
		#sampleRng;
		#listeners = new Set();
		#history = [];
		#historyLimit = 0;
		#backfillRound = 0;
		#open = null;
		#nextSampleAt = 0;
		#virtualTime;
		#wallTime = 0;
		#timerId = null;
		#started = false;
		#paused = false;
		#destroyed = false;
		constructor(options = {}) {
			const intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS;
			this.#intervalMs = Number.isFinite(intervalMs) && intervalMs > 0 ? intervalMs : DEFAULT_INTERVAL_MS;
			this.#clock = options.clock ?? systemClock;
			this.#virtualTime = this.#clock.now();
			this.#seed = (options.seed ?? this.#virtualTime) >>> 0;
			this.#process = new LoadProcess(this.#seed);
			this.#sampleRng = createRng(this.#seed + SAMPLE_SEED_OFFSET >>> 0);
		}
		requestWindow(count) {
			if (this.#destroyed) {
				return;
			}
			const size = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
			let open = this.#open;
			if (open === null) {
				open = this.#initialize(size);
			} else if (size > this.#history.length) {
				this.#backfill(open, size - this.#history.length);
			}
			this.#historyLimit = Math.max(this.#historyLimit, size);
			this.#emit({
				type: 'snapshot',
				snapshot: {
					intervalMs: this.#intervalMs,
					closed: size > 0 ? this.#history.slice(-size).map(point => ({
						...point
					})) : [],
					open: {
						start: open.start,
						value: open.mean ?? open.target
					},
					isDemo: true
				}
			});
			if (!this.#started) {
				this.#started = true;
				this.#activate();
			}
		}
		subscribe(listener) {
			if (this.#destroyed) {
				return () => {};
			}
			this.#listeners.add(listener);
			return () => {
				this.#listeners.delete(listener);
			};
		}
		pause() {
			if (this.#destroyed || this.#paused) {
				return;
			}
			this.#syncTime();
			this.#paused = true;
			this.#clearTimer();
		}
		resume() {
			if (this.#destroyed || !this.#paused) {
				return;
			}
			this.#paused = false;
			this.#activate();
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			this.#clearTimer();
			this.#listeners.clear();
			this.#history = [];
			this.#open = null;
		}
		#initialize(size) {
			for (let i = 0; i < WARMUP_STEPS; i++) {
				this.#process.step();
			}
			const openStart = Math.floor(this.#virtualTime / this.#intervalMs) * this.#intervalMs;
			for (let i = 0; i < size; i++) {
				this.#history.push({
					start: openStart - (size - i) * this.#intervalMs,
					value: this.#process.step()
				});
			}
			this.#nextSampleAt = this.#virtualTime + FIRST_SAMPLE_DELAY_MS;
			return this.#openInterval(openStart);
		}
		#backfill(open, count) {
			const oldest = this.#history[0] ?? {
				start: open.start,
				value: open.target
			};
			this.#backfillRound++;
			const seed = (this.#seed ^ BACKFILL_SEED_SALT) + this.#backfillRound;
			const process = new LoadProcess(seed >>> 0, {
				start: oldest.value ?? undefined
			});
			const older = [];
			for (let i = 1; i <= count; i++) {
				older.push({
					start: oldest.start - i * this.#intervalMs,
					value: process.step()
				});
			}
			this.#history = [...older.reverse(), ...this.#history];
		}
		#openInterval(start) {
			this.#open = {
				start,
				target: this.#process.step(),
				sum: 0,
				count: 0,
				mean: null
			};
			return this.#open;
		}
		#isActive() {
			return this.#started && !this.#paused && !this.#destroyed;
		}
		#activate() {
			if (!this.#isActive()) {
				return;
			}
			this.#wallTime = this.#clock.now();
			this.#schedule();
		}
		#syncTime() {
			if (!this.#isActive()) {
				return;
			}
			const now = this.#clock.now();
			const elapsed = Math.max(0, now - this.#wallTime);
			this.#virtualTime += Math.min(elapsed, MAX_CATCH_UP_INTERVALS * this.#intervalMs);
			this.#wallTime = now;
		}
		#schedule() {
			this.#clearTimer();
			const open = this.#open;
			if (!this.#isActive() || open === null) {
				return;
			}
			const dueAt = Math.min(this.#nextSampleAt, this.#closeAt(open));
			this.#timerId = this.#clock.setTimeout(() => {
				this.#timerId = null;
				this.#tick();
			}, Math.max(0, Math.ceil(dueAt - this.#virtualTime)));
		}
		#tick() {
			this.#syncTime();
			let open = this.#open;
			while (this.#isActive() && open !== null) {
				const closeAt = this.#closeAt(open);
				if (Math.min(this.#nextSampleAt, closeAt) > this.#virtualTime) {
					break;
				}
				if (this.#nextSampleAt < closeAt) {
					this.#sample(this.#nextSampleAt);
				} else {
					this.#close(open, closeAt);
				}
				open = this.#open;
			}
			this.#schedule();
		}
		#closeAt(open) {
			return open.start + this.#intervalMs;
		}
		#sample(at) {
			const open = this.#open;
			if (open === null) {
				return;
			}
			open.sum += open.target + gauss(this.#sampleRng) * SAMPLE_NOISE;
			open.count++;
			open.mean = open.sum / open.count;
			this.#nextSampleAt = at + SAMPLE_MIN_DELAY_MS + this.#sampleRng() * SAMPLE_DELAY_SPREAD_MS;
			this.#emit({
				type: 'progress',
				start: open.start,
				value: open.mean
			});
		}
		#close(open, at) {
			const point = {
				start: open.start,
				value: open.mean ?? open.target
			};
			this.#history.push(point);
			if (this.#history.length > this.#historyLimit) {
				this.#history.splice(0, this.#history.length - this.#historyLimit);
			}
			this.#openInterval(at);
			this.#nextSampleAt = at + FIRST_SAMPLE_DELAY_MS;
			this.#emit({
				type: 'close',
				point: {
					...point
				},
				nextOpenStart: at
			});
		}
		#clearTimer() {
			if (this.#timerId !== null) {
				this.#clock.clearTimeout(this.#timerId);
				this.#timerId = null;
			}
		}
		#emit(event) {
			for (const listener of this.#listeners) {
				listener(event);
			}
		}
	}

	const BASE_UNITS = 150;
	const BAR_STEP = 6;
	const BAR_WIDTH = 4;
	const VALUE_SCALE = 1.2;
	const MAX_DPR = 2;
	const NEWEST_RIGHT_GAP = 10;
	const NEWEST_GRID_OFFSET = 2;
	const EXTRA_BARS = 4;
	function positiveOr(value, fallback) {
		return Number.isFinite(value) && value > 0 ? value : fallback;
	}
	function computeGeometry(input) {
		const width = positiveOr(input.width, 0);
		const height = positiveOr(input.height, 0);
		const dpr = Math.min(positiveOr(input.devicePixelRatio, 1), MAX_DPR);
		const textRight = positiveOr(input.textRight, 0);
		const s = height / BASE_UNITS;
		const widthUnits = s > 0 ? width / s : 0;
		const xNewest = Math.floor((widthUnits - NEWEST_RIGHT_GAP) / BAR_STEP) * BAR_STEP + NEWEST_GRID_OFFSET;
		const hasRoom = width > 0 && height > 0 && xNewest >= 0;
		return {
			width,
			height,
			dpr,
			s,
			k: s * dpr,
			widthUnits,
			xNewest: hasRoom ? xNewest : 0,
			capacity: hasRoom ? Math.ceil(xNewest / BAR_STEP) + EXTRA_BARS : 0,
			textRight
		};
	}
	function barUnits(geometry, indexFromNewest, shiftOffset) {
		return geometry.xNewest + shiftOffset - BAR_STEP * indexFromNewest;
	}
	function valueUnits(value) {
		return value * VALUE_SCALE;
	}
	function valueY(geometry, value) {
		return (BASE_UNITS - valueUnits(value)) * geometry.s;
	}

	const BAR_ALPHA = 0.8;
	const BAR_OUT_ALPHA = 1;
	const HIGHLIGHT_ALPHA = 0.35;
	const OPEN_OVERLAY = 'rgba(255,255,255,0.3)';
	const MIN_BAR_HEIGHT = 0.05;
	const BAR_RADIUS = 2;
	const HIDDEN_LEFT_UNITS = -2 * BAR_STEP;
	const BAND_EDGE_WIDTH = 1;
	const AVERAGE_WIDTH = 1.75;
	const DOT_OUTER_RADIUS = 4.5;
	const DOT_INNER_RADIUS = 3;
	const DOT_OUTER_COLOR = '#fff';
	const LEGEND_RIGHT_GAP = 10;
	const LEGEND_Y = 14;
	const LEGEND_TEXT_COLOR = '#6a7a83';
	const LEGEND_NORM_SWATCH = 'rgba(52,213,202,0.35)';
	const CAPTION_OFFSET_Y = 30;
	const CAPTION_TOP = 26;
	const CAPTION_BOTTOM_GAP = 24;
	const CAPTION_PADDING = 8;
	const CAPTION_HEIGHT = 20;
	const CAPTION_EDGE_GAP = 6;
	const CAPTION_BACKGROUND = 'rgba(255,255,255,0.94)';
	const CAPTION_BORDER = 'rgba(27,206,123,0.55)';
	const CAPTION_TEXT_COLOR = '#0f9f5e';
	const gradientCache = new WeakMap();
	function clamp(value, min, max) {
		return Math.min(max, Math.max(min, value));
	}
	function easeOutCubic(progress) {
		return 1 - (1 - clamp(progress, 0, 1)) ** 3;
	}
	function barGradient(ctx, palette) {
		const cached = gradientCache.get(ctx);
		if (cached && cached.from === palette.fillFrom && cached.to === palette.fillTo) {
			return cached.gradient;
		}
		const gradient = ctx.createLinearGradient(1, 0, 1 - 0.2045, 0.83);
		gradient.addColorStop(0, palette.fillFrom);
		gradient.addColorStop(1, palette.fillTo);
		gradientCache.set(ctx, {
			from: palette.fillFrom,
			to: palette.fillTo,
			gradient
		});
		return gradient;
	}
	function clear(ctx, geometry) {
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = 'source-over';
		ctx.clearRect(0, 0, Math.ceil(geometry.width * geometry.dpr), Math.ceil(geometry.height * geometry.dpr));
	}
	function collectPoints(view, geometry, shiftOffset, openValue) {
		const {
			closed,
			stats
		} = view;
		const points = [];
		for (let index = closed.length - 1; index >= 0; index--) {
			const xu = barUnits(geometry, closed.length - index, shiftOffset);
			if (xu < HIDDEN_LEFT_UNITS) {
				break;
			}
			points.push({
				xu,
				x: (xu + BAR_WIDTH / 2) * geometry.s,
				value: closed[index].value,
				sma: stats.sma[index] ?? null,
				low: stats.low[index] ?? null,
				high: stats.high[index] ?? null,
				isOpen: false
			});
		}
		points.reverse();
		if (view.open !== null) {
			const last = closed.length - 1;
			const recent = closed.slice(-DEFAULT_SMA_WINDOW).map(item => item.value);
			const xu = barUnits(geometry, 0, shiftOffset);
			points.push({
				xu,
				x: (xu + BAR_WIDTH / 2) * geometry.s,
				value: openValue,
				sma: openSma(recent, openValue),
				low: stats.low[last] ?? null,
				high: stats.high[last] ?? null,
				isOpen: true
			});
		}
		return points;
	}
	function splitRuns(points, keys) {
		const runs = [];
		let run = [];
		points.forEach(point => {
			if (keys.every(key => point[key] !== null)) {
				run.push(point);
			} else if (run.length > 0) {
				runs.push(run);
				run = [];
			}
		});
		if (run.length > 0) {
			runs.push(run);
		}
		return runs;
	}
	function runY(geometry, point, key) {
		return valueY(geometry, point[key]);
	}
	function useCssSpace(ctx, geometry) {
		ctx.setTransform(geometry.dpr, 0, 0, geometry.dpr, 0, 0);
		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = 'source-over';
	}
	function drawBand(ctx, geometry, points, palette) {
		ctx.beginPath();
		splitRuns(points, ['low', 'high']).forEach(run => {
			run.forEach((point, index) => {
				const y = runY(geometry, point, 'high');
				if (index === 0) {
					ctx.moveTo(point.x, y);
				} else {
					ctx.lineTo(point.x, y);
				}
			});
			for (let index = run.length - 1; index >= 0; index--) {
				ctx.lineTo(run[index].x, runY(geometry, run[index], 'low'));
			}
			ctx.closePath();
		});
		ctx.fillStyle = palette.band;
		ctx.fill();
	}
	function drawBar(ctx, geometry, xu, height, style, alpha) {
		const {
			k
		} = geometry;
		const top = BASE_UNITS - height;
		const radius = height < 2 * BAR_RADIUS ? height / 2 : BAR_RADIUS;
		ctx.setTransform(k, 0, 0, k, xu * k, 0);
		ctx.globalAlpha = alpha;
		ctx.fillStyle = style;
		ctx.beginPath();
		ctx.roundRect(0, top, BAR_WIDTH, height, [radius, radius, 0, 0]);
		if (!main_core.Type.isString(style)) {
			ctx.setTransform(BAR_WIDTH * k, 0, 0, height * k, xu * k, top * k);
		}
		ctx.fill();
	}
	function drawBars(ctx, geometry, points, palette) {
		const gradient = barGradient(ctx, palette);
		points.forEach(point => {
			if (point.value === null) {
				return;
			}
			const height = valueUnits(point.value);
			if (height <= MIN_BAR_HEIGHT) {
				return;
			}
			const isOut = point.low !== null && point.high !== null && (point.value > point.high || point.value < point.low);
			drawBar(ctx, geometry, point.xu, height, gradient, isOut ? BAR_OUT_ALPHA : BAR_ALPHA);
			if (isOut) {
				drawBar(ctx, geometry, point.xu, height, palette.fillHi, HIGHLIGHT_ALPHA);
			}
			if (point.isOpen) {
				drawBar(ctx, geometry, point.xu, height, OPEN_OVERLAY, 1);
			}
		});
	}
	function drawBandEdges(ctx, geometry, points, palette) {
		useCssSpace(ctx, geometry);
		ctx.lineWidth = BAND_EDGE_WIDTH;
		ctx.strokeStyle = palette.bandEdge;
		['high', 'low'].forEach(key => {
			ctx.beginPath();
			splitRuns(points, [key]).forEach(run => {
				run.forEach((point, index) => {
					if (index === 0) {
						ctx.moveTo(point.x, runY(geometry, point, key));
					} else {
						ctx.lineTo(point.x, runY(geometry, point, key));
					}
				});
			});
			ctx.stroke();
		});
	}
	function drawAverage(ctx, geometry, points, palette) {
		ctx.lineWidth = AVERAGE_WIDTH;
		ctx.strokeStyle = palette.average;
		ctx.lineJoin = 'round';
		ctx.beginPath();
		splitRuns(points, ['sma']).forEach(run => {
			run.forEach((point, index) => {
				const y = runY(geometry, point, 'sma');
				if (index === 0) {
					ctx.moveTo(point.x, y);
					return;
				}
				const previous = run[index - 1];
				const previousY = runY(geometry, previous, 'sma');
				ctx.quadraticCurveTo(previous.x, previousY, (previous.x + point.x) / 2, (previousY + y) / 2);
				if (index === run.length - 1) {
					ctx.lineTo(point.x, y);
				}
			});
		});
		ctx.stroke();
	}
	function drawEndDot(ctx, x, y, palette) {
		ctx.fillStyle = DOT_OUTER_COLOR;
		ctx.beginPath();
		ctx.arc(x, y, DOT_OUTER_RADIUS, 0, Math.PI * 2);
		ctx.fill();
		ctx.fillStyle = palette.average;
		ctx.beginPath();
		ctx.arc(x, y, DOT_INNER_RADIUS, 0, Math.PI * 2);
		ctx.fill();
	}
	function drawLegend(ctx, geometry, labels, palette) {
		const items = [[palette.average, labels.legendAverage], [LEGEND_NORM_SWATCH, labels.legendNorm]];
		ctx.font = `500 11px ${palette.font}`;
		ctx.textBaseline = 'middle';
		let x = geometry.width - LEGEND_RIGHT_GAP;
		for (let index = items.length - 1; index >= 0; index--) {
			const [color, text] = items[index];
			x -= ctx.measureText(text).width;
			ctx.fillStyle = LEGEND_TEXT_COLOR;
			ctx.fillText(text, x, LEGEND_Y + 0.5);
			x -= 13;
			ctx.fillStyle = color;
			ctx.beginPath();
			ctx.roundRect(x, LEGEND_Y - 4, 8, 8, 2);
			ctx.fill();
			x -= 14;
		}
	}
	function drawCaption(ctx, geometry, centerX, anchorY, text, palette) {
		ctx.font = `600 11px ${palette.font}`;
		const width = ctx.measureText(text).width + CAPTION_PADDING * 2;
		const top = clamp(anchorY - CAPTION_OFFSET_Y, CAPTION_TOP, geometry.height - CAPTION_BOTTOM_GAP);
		let left = centerX - width / 2;
		left = Math.min(left, geometry.width - CAPTION_EDGE_GAP - width);
		left = Math.max(left, geometry.textRight + CAPTION_EDGE_GAP);
		ctx.fillStyle = CAPTION_BACKGROUND;
		ctx.beginPath();
		ctx.roundRect(left, top, width, CAPTION_HEIGHT, CAPTION_HEIGHT / 2);
		ctx.fill();
		ctx.strokeStyle = CAPTION_BORDER;
		ctx.lineWidth = 1;
		ctx.stroke();
		ctx.fillStyle = CAPTION_TEXT_COLOR;
		ctx.textBaseline = 'middle';
		ctx.fillText(text, left + CAPTION_PADDING, top + CAPTION_HEIGHT / 2 + 0.5);
	}
	function lastWithAverage(points) {
		for (let index = points.length - 1; index >= 0; index--) {
			if (points[index].sma !== null) {
				return points[index];
			}
		}
		return null;
	}
	function captionValue(view, openValue) {
		if (openValue !== null) {
			return openValue;
		}
		for (let index = view.closed.length - 1; index >= 0; index--) {
			if (view.closed[index].value !== null) {
				return view.closed[index].value;
			}
		}
		return null;
	}
	function paintFrame(ctx, view, geometry, frame, palette, labels) {
		clear(ctx, geometry);
		if (view.isEmpty || geometry.capacity === 0) {
			return;
		}
		const shiftOffset = BAR_STEP * (1 - easeOutCubic(frame.shiftProgress));
		const points = collectPoints(view, geometry, shiftOffset, frame.openValue);
		useCssSpace(ctx, geometry);
		drawBand(ctx, geometry, points, palette);
		drawBars(ctx, geometry, points, palette);
		drawBandEdges(ctx, geometry, points, palette);
		drawAverage(ctx, geometry, points, palette);
		const end = lastWithAverage(points);
		if (end === null) {
			return;
		}
		const endY = runY(geometry, end, 'sma');
		drawEndDot(ctx, end.x, endY, palette);
		if (labels === null) {
			return;
		}
		drawLegend(ctx, geometry, labels, palette);
		const value = captionValue(view, frame.openValue);
		if (value !== null) {
			drawCaption(ctx, geometry, end.x, endY, labels.caption(Math.round(value)), palette);
		}
	}

	const VARIABLE_PREFIX = '--bizproc-ai-agents-load-graph-';
	const DEFAULT_PALETTE = Object.freeze({
		fillFrom: '#1BCE7B',
		fillTo: '#34D5CA',
		fillHi: '#63F2CD',
		average: '#0F9F5E',
		band: 'rgba(52,213,202,.12)',
		bandEdge: 'rgba(52,213,202,.45)',
		font: 'system-ui, sans-serif'
	});
	const VARIABLES = {
		fillFrom: 'fill-from',
		fillTo: 'fill-to',
		fillHi: 'fill-highlight',
		average: 'average',
		band: 'band',
		bandEdge: 'band-edge'
	};
	function readPalette(element) {
		const style = getComputedStyle(element);
		const palette = {
			...DEFAULT_PALETTE
		};
		Object.keys(VARIABLES).forEach(key => {
			const value = style.getPropertyValue(VARIABLE_PREFIX + VARIABLES[key]).trim();
			if (value !== '') {
				palette[key] = value;
			}
		});
		const font = style.fontFamily.trim();
		if (font !== '') {
			palette.font = font;
		}
		return palette;
	}

	const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
	function defaultEnvironment$1() {
		return {
			document,
			IntersectionObserver: window.IntersectionObserver,
			matchMedia: window.matchMedia ? query => window.matchMedia(query) : undefined
		};
	}
	class VisibilityGate {
		#document;
		#onChange;
		#observer = null;
		#mediaQuery = null;
		#intersecting = true;
		#lastActive;
		#lastReduced;
		#destroyed = false;
		constructor(target, onChange, environment = defaultEnvironment$1()) {
			this.#document = environment.document;
			this.#onChange = onChange;
			main_core.Event.bind(this.#document, 'visibilitychange', this.#handleChange);
			if (environment.matchMedia) {
				this.#mediaQuery = environment.matchMedia(REDUCED_MOTION_QUERY);
				main_core.Event.bind(this.#mediaQuery, 'change', this.#handleChange);
			}
			if (environment.IntersectionObserver) {
				this.#observer = new environment.IntersectionObserver(entries => {
					const entry = entries[entries.length - 1];
					if (entry) {
						this.#intersecting = entry.isIntersecting;
						this.#handleChange();
					}
				});
				this.#observer.observe(target);
			}
			this.#lastActive = this.isActive();
			this.#lastReduced = this.isReducedMotion();
		}
		isActive() {
			return this.isVisible() && !this.isReducedMotion();
		}
		isVisible() {
			return !this.#isHidden() && this.#intersecting;
		}
		isReducedMotion() {
			return this.#mediaQuery?.matches === true;
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			main_core.Event.unbind(this.#document, 'visibilitychange', this.#handleChange);
			if (this.#mediaQuery) {
				main_core.Event.unbind(this.#mediaQuery, 'change', this.#handleChange);
			}
			this.#observer?.disconnect();
		}
		#isHidden() {
			return this.#document.visibilityState === 'hidden' || this.#document.hidden === true;
		}
		#handleChange = () => {
			if (this.#destroyed) {
				return;
			}
			const active = this.isActive();
			const reduced = this.isReducedMotion();
			if (active === this.#lastActive && reduced === this.#lastReduced) {
				return;
			}
			this.#lastActive = active;
			this.#lastReduced = reduced;
			this.#onChange(active);
		};
	}

	const PHRASES = Object.freeze({
		caption: 'BIZPROC_JS_AI_AGENTS_LOAD_GRAPH_CAPTION',
		legendAverage: 'BIZPROC_JS_AI_AGENTS_LOAD_GRAPH_LEGEND_AVERAGE',
		legendNorm: 'BIZPROC_JS_AI_AGENTS_LOAD_GRAPH_LEGEND_NORM',
		demo: 'BIZPROC_JS_AI_AGENTS_LOAD_GRAPH_A11Y_DEMO',
		empty: 'BIZPROC_JS_AI_AGENTS_LOAD_GRAPH_A11Y_EMPTY',
		value: 'BIZPROC_JS_AI_AGENTS_LOAD_GRAPH_A11Y_VALUE'
	});
	function percent(value) {
		return String(Math.round(Math.min(100, Math.max(0, value))));
	}
	function lastValueIndex(view) {
		for (let index = view.closed.length - 1; index >= 0; index--) {
			if (view.closed[index].value !== null) {
				return index;
			}
		}
		return -1;
	}
	function describeForScreenReader(view) {
		if (view.isDemo) {
			return main_core.Loc.getMessage(PHRASES.demo) ?? '';
		}
		const index = lastValueIndex(view);
		const low = index >= 0 ? view.stats.low[index] : null;
		const high = index >= 0 ? view.stats.high[index] : null;
		if (index < 0 || low === null || high === null) {
			return main_core.Loc.getMessage(PHRASES.empty) ?? '';
		}
		return main_core.Loc.getMessage(PHRASES.value, {
			'#VALUE#': percent(view.closed[index].value),
			'#LOW#': percent(low),
			'#HIGH#': percent(high)
		}) ?? '';
	}
	function painterLabels(view) {
		if (view.isDemo) {
			return null;
		}
		return {
			caption: value => main_core.Loc.getMessage(PHRASES.caption, {
				'#VALUE#': String(value)
			}) ?? '',
			legendAverage: main_core.Loc.getMessage(PHRASES.legendAverage) ?? '',
			legendNorm: main_core.Loc.getMessage(PHRASES.legendNorm) ?? ''
		};
	}

	const LIVE_CLASS = '--load-graph-live';
	const SCENE_SELECTOR = '[data-testid="bizproc-ai-agents-load-graph"]';
	const TEXT_SELECTOR = '.ai-agents-header-container';
	const CANVAS_CLASS = 'bizproc-ai-agents-load-graph__canvas';
	const DESCRIPTION_CLASS = 'bizproc-ai-agents-load-graph__description';
	const SHIFT_DURATION_MS = 400;
	const MAX_FRAME_STEP_S = 0.05;
	const SPRING_STIFFNESS = 70;
	const SPRING_DAMPING = 16;
	const SETTLE_EPSILON = 0.01;
	const sourceFactories = new Map();
	const instances = new WeakMap();
	function registerLoadSource(name, factory) {
		sourceFactories.set(name, factory);
	}
	registerLoadSource('demo', config => new DemoLoadSource({
		intervalMs: config.intervalMs
	}));
	function defaultEnvironment() {
		return {
			window,
			document,
			now: () => performance.now(),
			ResizeObserver: window.ResizeObserver,
			IntersectionObserver: window.IntersectionObserver,
			matchMedia: window.matchMedia ? query => window.matchMedia(query) : undefined
		};
	}
	class LoadGraphController {
		#wrapper;
		#scene;
		#source;
		#config;
		#environment;
		#model = new LoadSeriesModel({
			capacity: 0
		});
		#canvas;
		#ctx;
		#description;
		#gate = null;
		#resizeObserver = null;
		#unsubscribe = null;
		#geometry = null;
		#palette = {
			...DEFAULT_PALETTE
		};
		#labels = null;
		#requestedWindow = 0;
		#sourceRunning = true;
		#frameId = null;
		#frameCount = 0;
		#lastFrameAt = null;
		#shiftStartedAt = null;
		#openValue = null;
		#openVelocity = 0;
		#isLive = false;
		#hasSnapshot = false;
		#started = false;
		#begun = false;
		#destroyed = false;
		constructor(params) {
			this.#wrapper = params.wrapper;
			this.#scene = params.scene;
			this.#source = params.source;
			this.#config = params.config;
			this.#environment = params.environment;
			this.#canvas = main_core.Dom.create('canvas', {
				attrs: {
					'aria-hidden': 'true'
				},
				props: {
					className: CANVAS_CLASS
				}
			});
			const ctx = this.#canvas.getContext('2d');
			if (!ctx) {
				throw new Error('canvas 2D context is not available');
			}
			this.#ctx = ctx;
			this.#description = main_core.Dom.create('div', {
				attrs: {
					role: 'img'
				},
				props: {
					className: DESCRIPTION_CLASS
				}
			});
		}
		start() {
			if (this.#started || this.#destroyed) {
				return;
			}
			this.#started = true;
			this.#createNodes();
			if (this.#environment.document.readyState === 'complete') {
				this.#begin();
			} else {
				main_core.Event.bind(this.#environment.window, 'load', this.#handleLoad);
			}
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			main_core.Event.unbind(this.#environment.window, 'load', this.#handleLoad);
			this.#cancelFrame();
			this.#gate?.destroy();
			this.#resizeObserver?.disconnect();
			this.#unsubscribe?.();
			this.#source.destroy();
			main_core.Dom.remove(this.#canvas);
			main_core.Dom.remove(this.#description);
			main_core.Dom.removeClass(this.#wrapper, LIVE_CLASS);
			if (instances.get(this.#wrapper) === this) {
				instances.delete(this.#wrapper);
			}
		}
		getFrameCount() {
			return this.#frameCount;
		}
		getView() {
			return this.#model.getView();
		}
		#createNodes() {
			main_core.Dom.append(this.#canvas, this.#scene);
			main_core.Dom.append(this.#description, this.#scene);
			this.#updateDescription();
		}
		#handleLoad = () => {
			main_core.Event.unbind(this.#environment.window, 'load', this.#handleLoad);
			this.#begin();
		};
		#begin() {
			if (this.#begun || this.#destroyed) {
				return;
			}
			this.#begun = true;
			this.#gate = new VisibilityGate(this.#wrapper, this.#handleGateChange, this.#environment);
			this.#syncSource();
			this.#unsubscribe = this.#source.subscribe(this.#handleEvent);
			const {
				ResizeObserver: Observer
			} = this.#environment;
			if (Observer) {
				this.#resizeObserver = new Observer(entries => {
					const rect = entries[entries.length - 1]?.contentRect;
					this.#resize(rect?.width ?? 0, rect?.height ?? 0);
				});
				this.#resizeObserver.observe(this.#wrapper);
			} else {
				this.#resize(this.#wrapper.clientWidth, this.#wrapper.clientHeight);
			}
		}
		#resize(width, height) {
			if (this.#destroyed) {
				return;
			}
			const text = this.#wrapper.querySelector(TEXT_SELECTOR);
			const textRight = text ? text.getBoundingClientRect().right - this.#wrapper.getBoundingClientRect().left : 0;
			const geometry = computeGeometry({
				width,
				height,
				devicePixelRatio: this.#environment.window.devicePixelRatio,
				textRight
			});
			this.#geometry = geometry;
			this.#palette = readPalette(this.#scene);
			const canvasWidth = Math.round(geometry.width * geometry.dpr);
			const canvasHeight = Math.round(geometry.height * geometry.dpr);
			if (this.#canvas.width !== canvasWidth || this.#canvas.height !== canvasHeight) {
				this.#canvas.width = canvasWidth;
				this.#canvas.height = canvasHeight;
			}
			this.#model.setCapacity(geometry.capacity);
			const windowSize = geometry.capacity > 0 ? geometry.capacity + DEFAULT_BAND_WINDOW : 0;
			if (windowSize > this.#requestedWindow) {
				this.#requestedWindow = windowSize;
				this.#source.requestWindow(windowSize);
			}
			this.#repaint();
		}
		#handleEvent = event => {
			if (this.#destroyed) {
				return;
			}
			const result = this.#model.apply(event);
			if (result === 'none') {
				return;
			}
			this.#updateOpenAnimation(result);
			if (result === 'progress') {
				this.#scheduleFrame();
				return;
			}
			this.#updateDescription();
			this.#repaint();
		};
		#updateOpenAnimation(result) {
			const view = this.#model.getView();
			if (result === 'reset') {
				this.#hasSnapshot = true;
				this.#shiftStartedAt = null;
				this.#openValue = view.open?.value ?? this.#lastClosedValue(view);
				this.#openVelocity = 0;
				this.#labels = painterLabels(view);
			} else if (result === 'shift') {
				this.#shiftStartedAt = view.skippedShifts > 0 ? null : this.#environment.now();
				this.#openValue = this.#lastClosedValue(view);
				this.#openVelocity = 0;
			} else if (this.#openValue === null) {
				this.#openValue = view.open?.value ?? null;
			}
		}
		#lastClosedValue(view) {
			return view.closed.length > 0 ? view.closed[view.closed.length - 1].value : null;
		}
		#targetValue() {
			return this.#model.getView().open?.value ?? this.#openValue;
		}
		#handleGateChange = () => {
			if (this.#destroyed) {
				return;
			}
			this.#syncSource();
			if (this.#gate?.isActive()) {
				this.#lastFrameAt = null;
				this.#scheduleFrame(true);
			} else {
				this.#cancelFrame();
				this.#repaint();
			}
		};
		#syncSource() {
			const gate = this.#gate;
			if (gate === null) {
				return;
			}
			const shouldRun = gate.isVisible() && !(gate.isReducedMotion() && this.#config.isDemo);
			if (shouldRun === this.#sourceRunning) {
				return;
			}
			this.#sourceRunning = shouldRun;
			if (shouldRun) {
				this.#source.resume();
			} else {
				this.#source.pause();
			}
		}
		#repaint() {
			if (this.#gate?.isActive()) {
				this.#scheduleFrame(true);
			} else if (this.#gate?.isReducedMotion()) {
				this.#paint({
					shiftProgress: 1,
					openValue: this.#targetValue()
				});
			}
		}
		#scheduleFrame(force = false) {
			if (this.#frameId !== null || this.#geometry === null || !this.#gate?.isActive()) {
				return;
			}
			if (!force && !this.#isAnimating()) {
				return;
			}
			this.#frameId = this.#environment.window.requestAnimationFrame(this.#handleFrame);
		}
		#cancelFrame() {
			if (this.#frameId !== null) {
				this.#environment.window.cancelAnimationFrame(this.#frameId);
				this.#frameId = null;
			}
		}
		#handleFrame = () => {
			this.#frameId = null;
			if (this.#destroyed) {
				return;
			}
			const now = this.#environment.now();
			const elapsed = this.#lastFrameAt === null ? 0 : (now - this.#lastFrameAt) / 1000;
			const step = Math.min(MAX_FRAME_STEP_S, Math.max(0, elapsed));
			this.#lastFrameAt = now;
			this.#stepSpring(step);
			const shiftProgress = this.#shiftStartedAt === null ? 1 : (now - this.#shiftStartedAt) / SHIFT_DURATION_MS;
			if (shiftProgress >= 1) {
				this.#shiftStartedAt = null;
			}
			if (this.#paint({
				shiftProgress: Math.min(1, shiftProgress),
				openValue: this.#openValue
			})) {
				this.#frameCount++;
				this.#scheduleFrame();
			}
		};
		#stepSpring(step) {
			const target = this.#targetValue();
			if (target === null || this.#openValue === null) {
				this.#openValue = target;
				this.#openVelocity = 0;
				return;
			}
			const acceleration = (target - this.#openValue) * SPRING_STIFFNESS - this.#openVelocity * SPRING_DAMPING;
			this.#openVelocity += acceleration * step;
			this.#openValue += this.#openVelocity * step;
			if (Math.abs(target - this.#openValue) < SETTLE_EPSILON && Math.abs(this.#openVelocity) < SETTLE_EPSILON) {
				this.#openValue = target;
				this.#openVelocity = 0;
			}
		}
		#isAnimating() {
			return this.#shiftStartedAt !== null || this.#openValue !== this.#targetValue() || this.#openVelocity !== 0;
		}
		#paint(frame) {
			if (this.#geometry === null || !this.#hasSnapshot) {
				return false;
			}
			try {
				paintFrame(this.#ctx, this.#model.getView(), this.#geometry, frame, this.#palette, this.#labels);
			} catch (error) {
				console.warn('bizproc.ai-agents.load-graph: painting failed, static header is kept', error);
				this.destroy();
				return false;
			}
			if (!this.#isLive) {
				this.#isLive = true;
				main_core.Dom.addClass(this.#wrapper, LIVE_CLASS);
			}
			return true;
		}
		#updateDescription() {
			const text = describeForScreenReader(this.#model.getView());
			if (this.#description.getAttribute('aria-label') !== text) {
				this.#description.setAttribute('aria-label', text);
			}
		}
	}
	function mountWithEnvironment(wrapper, config, environment) {
		let controller = null;
		try {
			if (!main_core.Type.isDomNode(wrapper)) {
				throw new Error('wrapper is not an element');
			}
			const scene = wrapper.querySelector(SCENE_SELECTOR);
			if (!main_core.Type.isDomNode(scene)) {
				throw new Error('mount point is not found');
			}
			const factory = sourceFactories.get(config?.source);
			if (!factory) {
				throw new Error(`unknown source "${String(config?.source)}"`);
			}
			instances.get(wrapper)?.destroy();
			controller = new LoadGraphController({
				wrapper,
				scene: scene,
				source: factory(config),
				config,
				environment
			});
			controller.start();
			instances.set(wrapper, controller);
			return controller;
		} catch (error) {
			console.warn('bizproc.ai-agents.load-graph: graph is not mounted, static header is kept', error);
			controller?.destroy();
			return null;
		}
	}
	function mount(wrapper, config) {
		return mountWithEnvironment(wrapper, config, defaultEnvironment());
	}
	function getInstance(wrapper) {
		return wrapper ? instances.get(wrapper) ?? null : null;
	}

	exports.DemoLoadSource = DemoLoadSource;
	exports.LoadGraphController = LoadGraphController;
	exports.LoadSeriesModel = LoadSeriesModel;
	exports.getInstance = getInstance;
	exports.mount = mount;

})(this.BX.Bizproc.Ai.Agents.LoadGraph = this.BX.Bizproc.Ai.Agents.LoadGraph || {}, BX);
//# sourceMappingURL=load-graph.bundle.js.map

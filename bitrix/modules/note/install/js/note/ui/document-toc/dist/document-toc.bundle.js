/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
(function (exports, main_core, ui_vue3) {
	'use strict';

	const LOADED_RATIOS_LIMIT = 200;
	const loadedRatios = new Map();
	const loading = new Map();
	const waiting = new Map();
	const PARALLEL_LOADS = 4;
	const LOAD_TIMEOUT = 15000;
	function thumbKey(thumb) {
		return thumb.src || thumb.video || '';
	}
	function rememberRatio(key, width, height) {
		const oldest = loadedRatios.keys().next().value;
		if (loadedRatios.size >= LOADED_RATIOS_LIMIT && oldest !== undefined) {
			loadedRatios.delete(oldest);
		}
		loadedRatios.set(key, width > 0 && height > 0 ? width / height : 1);
	}
	function sizeOf(media) {
		if (media instanceof HTMLVideoElement) {
			return [media.videoWidth, media.videoHeight];
		}
		return media instanceof HTMLImageElement ? [media.naturalWidth, media.naturalHeight] : [0, 0];
	}
	function ratioOfThumb(thumb) {
		if (!thumb) {
			return null;
		}
		return thumb.ratio ?? loadedRatios.get(thumbKey(thumb)) ?? null;
	}
	function learnThumbRatio(thumb, media) {
		const key = thumbKey(thumb);
		if (key !== '' && ratioOfThumb(thumb) === null) {
			rememberRatio(key, ...sizeOf(media));
		}
	}
	function loadNext() {
		while (loading.size < PARALLEL_LOADS && waiting.size > 0) {
			const [key, thumb] = waiting.entries().next().value;
			waiting.delete(key);
			if (ratioOfThumb(thumb) === null) {
				load(thumb, key);
			}
		}
	}
	function load(thumb, key) {
		const media = thumb.src ? new Image() : document.createElement('video');
		let timer = 0;
		const settle = event => {
			if (loading.get(key) !== media) {
				return;
			}
			loading.delete(key);
			window.clearTimeout(timer);
			if (event && event.type !== 'error') {
				learnThumbRatio(thumb, media);
			}
			media.removeAttribute('src');
			if (media instanceof HTMLVideoElement) {
				media.load();
			}
			loadNext();
		};
		loading.set(key, media);
		timer = window.setTimeout(() => settle(null), LOAD_TIMEOUT);
		main_core.Event.bindOnce(media, 'error', settle);
		if (media instanceof HTMLVideoElement) {
			media.muted = true;
			media.preload = 'metadata';
			main_core.Event.bindOnce(media, 'loadedmetadata', settle);
			media.src = thumb.video ?? '';
			return;
		}
		main_core.Event.bindOnce(media, 'load', settle);
		media.src = thumb.src;
	}
	function prefetchThumbRatios(thumbs) {
		thumbs.forEach(thumb => {
			const key = thumb ? thumbKey(thumb) : '';
			if (!thumb || key === '' || ratioOfThumb(thumb) !== null || loading.has(key) || waiting.has(key) || waiting.size >= LOADED_RATIOS_LIMIT) {
				return;
			}
			waiting.set(key, thumb);
		});
		loadNext();
	}
	function cancelThumbPrefetch() {
		waiting.clear();
	}

	function useTocCore(props) {
		const currentIndex = ui_vue3.computed(() => {
			const index = props.currentIndex;
			return index >= 0 && index < props.items.length ? index : -1;
		});
		const entries = ui_vue3.computed(() => buildTocEntries(ui_vue3.toRaw(props.items)));
		return {
			entries,
			currentIndex,
			layoutStyle: ui_vue3.computed(() => buildLayoutStyle(props))
		};
	}
	function buildTocEntries(items) {
		const topLevel = Math.min(...items.map(item => item.level));
		return items.map(item => ({
			...item,
			depth: item.level - topLevel
		}));
	}
	function buildLayoutStyle(props) {
		const style = {
			'--note-toc-count': String(props.items.length)
		};
		if (props.viewport) {
			style['--note-toc-viewport-top'] = `${props.viewport.top}px`;
			style['--note-toc-viewport-height'] = `${props.viewport.height}px`;
		}
		return style;
	}

	function useTocArrival(shown) {
		const moving = ui_vue3.ref(false);
		let frame = 0;
		const cancel = () => {
			window.cancelAnimationFrame(frame);
		};
		ui_vue3.watch(shown, value => {
			cancel();
			moving.value = false;
			if (value) {
				frame = window.requestAnimationFrame(() => {
					frame = window.requestAnimationFrame(() => {
						moving.value = shown.value;
					});
				});
			}
		}, {
			immediate: true
		});
		ui_vue3.onBeforeUnmount(cancel);
		return moving;
	}

	function useTickGeometry(boxes) {
		const middles = ui_vue3.shallowRef([]);
		let railTop = 0;
		let railHeight = 0;
		let ticksRect = null;
		let stale = true;
		const measure = () => {
			stale = false;
			const rail = boxes.rail.value;
			const ticks = boxes.ticks.value;
			if (!rail || !ticks) {
				middles.value = [];
				ticksRect = null;
				railHeight = 0;
				return;
			}
			railTop = rail.getBoundingClientRect().top;
			railHeight = rail.clientHeight;
			ticksRect = ticks.getBoundingClientRect();
			middles.value = [...ticks.children].map(tick => {
				const rect = tick.getBoundingClientRect();
				return rect.top + rect.height / 2 - railTop;
			});
		};
		const measured = () => {
			if (stale) {
				measure();
			}
		};
		const invalidate = () => {
			stale = true;
		};
		const observer = main_core.Type.isFunction(window.ResizeObserver) ? new ResizeObserver(invalidate) : null;
		ui_vue3.watch(boxes.rail, rail => {
			invalidate();
			observer?.disconnect();
			if (rail) {
				observer?.observe(rail);
			}
		});
		main_core.Event.bind(document, 'scroll', invalidate, {
			capture: true,
			passive: true
		});
		main_core.Event.bind(window, 'resize', invalidate);
		ui_vue3.onBeforeUnmount(() => {
			observer?.disconnect();
			main_core.Event.unbind(document, 'scroll', invalidate, {
				capture: true,
				passive: true
			});
			main_core.Event.unbind(window, 'resize', invalidate);
		});
		return {
			middles,
			railTop: () => railTop,
			railHeight: () => {
				measured();
				return railHeight;
			},
			ticksRect: () => {
				measured();
				return ticksRect;
			},
			measure,
			measured,
			invalidate
		};
	}
	function useFramePoint(follow) {
		let frame = 0;
		let pending = null;
		const cancel = () => {
			window.cancelAnimationFrame(frame);
			frame = 0;
			pending = null;
		};
		const flush = () => {
			const clientY = pending;
			cancel();
			if (clientY !== null) {
				follow(clientY);
			}
		};
		ui_vue3.onBeforeUnmount(cancel);
		return {
			later: clientY => {
				pending = clientY;
				if (frame === 0) {
					frame = window.requestAnimationFrame(flush);
				}
			},
			flush,
			cancel
		};
	}
	function firstAtOrAfter(sorted, value) {
		let low = 0;
		let high = sorted.length;
		while (low < high) {
			const middle = low + high >> 1;
			if (sorted[middle] < value) {
				low = middle + 1;
			} else {
				high = middle;
			}
		}
		return low;
	}
	function nearestTick(middles, y) {
		let found = -1;
		let distance = Infinity;
		middles.forEach((middle, index) => {
			if (Math.abs(middle - y) < distance) {
				distance = Math.abs(middle - y);
				found = index;
			}
		});
		return found;
	}
	function useEscapeClose(hot, close) {
		const closeOnEscape = event => {
			if (event.key === 'Escape' && hot.value >= 0) {
				event.preventDefault();
				event.stopPropagation();
				close();
			}
		};
		ui_vue3.watch(hot, (index, previous) => {
			if (index >= 0 && previous < 0) {
				main_core.Event.bind(document, 'keydown', closeOnEscape, {
					capture: true
				});
			} else if (index < 0) {
				main_core.Event.unbind(document, 'keydown', closeOnEscape, {
					capture: true
				});
			}
		});
		ui_vue3.onBeforeUnmount(() => main_core.Event.unbind(document, 'keydown', closeOnEscape, {
			capture: true
		}));
	}
	function useTocProbe(boxes, options) {
		const hot = ui_vue3.ref(-1);
		const pointerY = ui_vue3.ref(null);
		const geometry = useTickGeometry(boxes);
		const track = clientY => {
			geometry.measured();
			if (geometry.middles.value.length > 0) {
				pointerY.value = clientY - geometry.railTop();
				hot.value = nearestTick(geometry.middles.value, pointerY.value);
			}
		};
		const point = useFramePoint(track);
		const reset = () => {
			point.cancel();
			hot.value = -1;
			pointerY.value = null;
		};
		const follow = (clientY, fresh) => {
			point.cancel();
			if (fresh) {
				geometry.measure();
			}
			track(clientY);
		};
		const go = () => {
			point.flush();
			if (hot.value >= 0) {
				options.navigate(hot.value, false);
			}
		};
		const makeHot = index => {
			point.cancel();
			if (hot.value < 0) {
				geometry.measure();
			} else {
				geometry.measured();
			}
			pointerY.value = null;
			hot.value = index;
		};
		ui_vue3.watch(options.count, () => {
			geometry.invalidate();
			reset();
		});
		useEscapeClose(hot, reset);
		return {
			hot,
			pointerY,
			middles: geometry.middles,
			tickMiddle: index => {
				geometry.measured();
				return geometry.middles.value[index] ?? null;
			},
			railHeight: geometry.railHeight,
			ticksRect: geometry.ticksRect,
			follow,
			followLater: point.later,
			flush: point.flush,
			go,
			reset,
			handleProbePointerEnter: event => follow(event.clientY, true),
			handleProbePointerMove: event => point.later(event.clientY),
			handleProbePointerLeave: reset,
			handleProbeClick: go,
			handleProbeKeyDown: event => {
				const from = [hot.value, options.focusedIndex.value, options.currentIndex.value].find(index => index >= 0);
				const target = resolveProbeKey(event.key, from ?? -1, options.count.value);
				if (target !== null) {
					event.preventDefault();
					makeHot(target);
					return target;
				}
				if (event.key === ' ' && from !== undefined) {
					event.preventDefault();
					options.navigate(from, true);
				}
				return null;
			},
			handleProbeFocus: makeHot,
			handleProbeBlur: reset
		};
	}
	function resolveProbeKey(key, from, count) {
		const last = count - 1;
		if (last < 0) {
			return null;
		}
		if (key === 'Home' || key === 'End') {
			return key === 'Home' ? 0 : last;
		}
		if (key !== 'ArrowDown' && key !== 'ArrowUp') {
			return null;
		}
		const next = key === 'ArrowDown' ? from + 1 : from - 1;
		return Math.min(Math.max(next, 0), last);
	}

	const TOC_WAVE_GAIN = 0.9;
	const TOC_WAVE_SPREAD = 12;
	const TOC_WAVE_LEAST = 0.005;
	const TOC_WAVE_REACH = TOC_WAVE_SPREAD * Math.sqrt(2 * Math.log(TOC_WAVE_GAIN / TOC_WAVE_LEAST)) + 1;
	function waveCentre(probe) {
		if (probe.hot.value < 0) {
			return null;
		}
		return probe.pointerY.value ?? probe.middles.value[probe.hot.value] ?? null;
	}
	function waveScales(middles, centre) {
		const scales = new Map();
		if (centre === null) {
			return scales;
		}
		for (let index = firstAtOrAfter(middles, centre - TOC_WAVE_REACH); index < middles.length && middles[index] <= centre + TOC_WAVE_REACH; index++) {
			const distance = middles[index] - centre;
			const gain = TOC_WAVE_GAIN * Math.exp(-(distance ** 2) / (2 * TOC_WAVE_SPREAD ** 2));
			if (gain >= TOC_WAVE_LEAST) {
				scales.set(index, Number((1 + gain).toFixed(3)));
			}
		}
		return scales;
	}
	function createWaveMotion(show, duration) {
		const motions = new Map();
		let frame = 0;
		const valueAt = (motion, now, length) => {
			const progress = length > 0 ? Math.min(Math.max((now - motion.start) / length, 0), 1) : 1;
			return motion.from + (motion.to - motion.from) * progress;
		};
		const play = now => {
			frame = 0;
			const length = duration();
			let moving = false;
			for (const [index, motion] of motions) {
				const value = valueAt(motion, now, length);
				const done = value === motion.to;
				if (done && motion.to === 1) {
					show(index, null);
					motions.delete(index);
					continue;
				}
				const shown = value.toFixed(3);
				if (shown !== motion.shown) {
					show(index, shown);
					motion.shown = shown;
				}
				moving = moving || !done;
			}
			if (moving) {
				frame = window.requestAnimationFrame(play);
			}
		};
		const stop = () => {
			window.cancelAnimationFrame(frame);
			frame = 0;
		};
		return {
			aim: scales => {
				const frameTime = document.timeline?.currentTime;
				const now = main_core.Type.isNumber(frameTime) ? frameTime : performance.now();
				const length = duration();
				const aimAt = index => {
					const to = scales.get(index) ?? 1;
					const motion = motions.get(index);
					if (motion?.to === to) {
						return;
					}
					const from = motion ? valueAt(motion, now, length) : 1;
					motions.set(index, {
						from,
						to,
						start: now,
						shown: motion?.shown ?? null
					});
				};
				motions.forEach((motion, index) => aimAt(index));
				scales.forEach((scale, index) => aimAt(index));
				if (length <= 0) {
					stop();
					play(now);
				} else if (frame === 0) {
					frame = window.requestAnimationFrame(play);
				}
			},
			forget: () => {
				stop();
				motions.clear();
			},
			stop
		};
	}

	const TICK_SCALE = '--note-toc-tick-scale';
	const WAVE_DURATION = '--note-toc-motion-wave';
	function unstretch(tick) {
		if (tick?.hasAttribute('style')) {
			main_core.Dom.style(tick, null);
		}
	}
	function setTick(tick, state) {
		const classes = {
			'--hot': state.hot,
			'--current': state.current,
			'--read': state.read
		};
		Object.entries(classes).forEach(([name, on]) => {
			if (main_core.Dom.hasClass(tick, name) !== on) {
				main_core.Dom.toggleClass(tick, name, on);
			}
		});
		unstretch(tick);
		const link = tick.firstElementChild;
		if (link && link.hasAttribute('aria-current') !== state.current) {
			if (state.current) {
				link.setAttribute('aria-current', 'location');
			} else {
				link.removeAttribute('aria-current');
			}
		}
		const order = state.tabStop ? '0' : '-1';
		if (link && link.getAttribute('tabindex') !== order) {
			link.setAttribute('tabindex', order);
		}
	}
	function useTocTickStates(options) {
		const {
			probe,
			ticks: list,
			entries,
			currentIndex,
			tabStop
		} = options;
		let ticks = [];
		const shown = {
			hot: -1,
			current: -1,
			tabStop: -1
		};
		let waveDuration = null;
		const mark = (index, name, on) => {
			main_core.Dom.toggleClass(ticks[index], name, on);
		};
		const link = index => ticks[index]?.firstElementChild ?? null;
		const markLocation = (index, on) => {
			if (on) {
				link(index)?.setAttribute('aria-current', 'location');
			} else {
				link(index)?.removeAttribute('aria-current');
			}
		};
		const motionAllowed = window.matchMedia?.('(prefers-reduced-motion: no-preference)') ?? null;
		const readWaveDuration = () => {
			if (waveDuration === null && list.value) {
				const value = getComputedStyle(list.value).getPropertyValue(WAVE_DURATION).trim();
				const [, amount = '0', unit = 'ms'] = value.match(/^([\d.]+)(ms|s)$/) ?? [];
				waveDuration = Number(amount) * (unit === 's' ? 1000 : 1);
			}
			return motionAllowed?.matches === false ? 0 : waveDuration ?? 0;
		};
		const wave = createWaveMotion((index, scale) => {
			if (scale === null) {
				unstretch(ticks[index]);
			} else {
				main_core.Dom.style(ticks[index], TICK_SCALE, scale);
			}
		}, readWaveDuration);
		ui_vue3.onBeforeUnmount(wave.stop);
		const showHot = index => {
			mark(shown.hot, '--hot', false);
			mark(index, '--hot', true);
			shown.hot = index;
		};
		const showCurrent = index => {
			const from = shown.current;
			for (let tick = Math.max(Math.min(from, index), 0); tick < Math.max(from, index); tick++) {
				mark(tick, '--read', tick < index);
			}
			mark(from, '--current', false);
			markLocation(from, false);
			mark(index, '--current', true);
			markLocation(index, true);
			shown.current = index;
		};
		const showTabStop = index => {
			link(shown.tabStop)?.setAttribute('tabindex', '-1');
			link(index)?.setAttribute('tabindex', '0');
			shown.tabStop = index;
		};
		const showWave = () => {
			wave.aim(waveScales(probe.middles.value, waveCentre(probe)));
		};
		const showAll = () => {
			ticks = list.value ? [...list.value.children] : [];
			const hot = probe.hot.value;
			const current = currentIndex.value;
			const stop = tabStop.value;
			ticks.forEach((tick, index) => {
				setTick(tick, {
					hot: index === hot,
					current: index === current,
					read: index < current,
					tabStop: index === stop
				});
			});
			shown.hot = hot;
			shown.current = current;
			shown.tabStop = stop;
			wave.forget();
			showWave();
		};
		ui_vue3.watch([list, entries], showAll, {
			flush: 'post'
		});
		ui_vue3.watch(probe.hot, showHot, {
			flush: 'post'
		});
		ui_vue3.watch([probe.hot, probe.pointerY, probe.middles], showWave, {
			flush: 'post'
		});
		ui_vue3.watch(currentIndex, showCurrent, {
			flush: 'post'
		});
		ui_vue3.watch(tabStop, showTabStop, {
			flush: 'post'
		});
	}

	const TOC_TOUCH_SLOP_PX = 8;
	function isTouch(event) {
		return event.pointerType === 'touch' || event.pointerType === 'pen';
	}
	function useHeldPreview(probe, boxes) {
		const touchHeld = ui_vue3.ref(false);
		const release = () => {
			touchHeld.value = false;
		};
		const hide = () => {
			release();
			probe.reset();
		};
		const handleOutsidePointerDown = event => {
			const target = event.target;
			const inside = target instanceof Node && (boxes.ticks.value?.contains(target) || boxes.card()?.contains(target));
			if (!inside) {
				hide();
			}
		};
		const bindOutside = bound => {
			const toggle = bound ? main_core.Event.bind : main_core.Event.unbind;
			toggle(document, 'pointerdown', handleOutsidePointerDown, {
				capture: true
			});
			toggle(document, 'scroll', hide, {
				capture: true,
				passive: true
			});
		};
		ui_vue3.watch(touchHeld, bindOutside);
		ui_vue3.onBeforeUnmount(() => bindOutside(false));
		return {
			touchHeld,
			release,
			hide
		};
	}
	function useTocTouch(probe, boxes, navigate) {
		const {
			touchHeld,
			release,
			hide
		} = useHeldPreview(probe, boxes);
		let gesture = null;
		let clickTaken = false;
		const overRail = event => {
			const rect = probe.ticksRect();
			return rect !== null && event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
		};
		const ownGesture = event => gesture !== null && event.pointerId === gesture.id;
		return {
			touchHeld,
			touchActive: () => gesture !== null,
			release,
			handleTouchPointerDown: event => {
				clickTaken = false;
				if (isTouch(event) && event.isPrimary && event.button === 0) {
					gesture = {
						id: event.pointerId,
						x: event.clientX,
						y: event.clientY,
						moved: false
					};
					release();
					boxes.ticks.value?.setPointerCapture(event.pointerId);
					probe.follow(event.clientY, true);
				}
			},
			handleTouchPointerMove: event => {
				if (!gesture || !ownGesture(event)) {
					return false;
				}
				const distance = Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y);
				gesture.moved = gesture.moved || distance > TOC_TOUCH_SLOP_PX;
				if (overRail(event)) {
					probe.followLater(event.clientY);
				} else {
					probe.reset();
				}
				return true;
			},
			handleTouchPointerUp: event => {
				if (!gesture || !ownGesture(event)) {
					return;
				}
				const {
					moved
				} = gesture;
				gesture = null;
				clickTaken = true;
				probe.flush();
				if (!moved) {
					touchHeld.value = probe.hot.value >= 0;
					return;
				}
				if (overRail(event)) {
					probe.go();
				}
				probe.reset();
			},
			handleTouchPointerCancel: event => {
				if (ownGesture(event)) {
					gesture = null;
					hide();
				}
			},
			handleTouchClick: event => {
				const type = event.pointerType;
				const taken = clickTaken || type === 'touch' || type === 'pen';
				clickTaken = false;
				return taken;
			},
			handleCardClick: index => {
				if (touchHeld.value) {
					hide();
					navigate(index);
				}
			}
		};
	}

	function cssLength(element, name) {
		return Number.parseFloat(getComputedStyle(element).getPropertyValue(name)) || 0;
	}

	function fitPreviewCode(holder) {
		const code = holder.querySelector('pre > code');
		if (!(code instanceof HTMLElement)) {
			return null;
		}
		const frame = holder.offsetHeight - code.offsetHeight;
		const lineHeight = Number.parseFloat(getComputedStyle(code).lineHeight);
		if (Number.isNaN(lineHeight) || lineHeight <= 0) {
			return null;
		}
		const lines = Math.round(code.offsetHeight / lineHeight);
		return room => {
			const shown = Math.min(lines, Math.floor((room - frame) / lineHeight));
			if (shown < 1) {
				return false;
			}
			main_core.Dom.style(code, 'height', `${shown * lineHeight}px`);
			return true;
		};
	}

	const MORE_CLASS = '--more';
	const MIN_ROWS = 2;
	function moreCell(row) {
		const cell = document.createElement(row.cells[0]?.tagName === 'TH' ? 'th' : 'td');
		main_core.Dom.addClass(cell, MORE_CLASS);
		cell.textContent = '…';
		return cell;
	}
	function fitColumns(table, width, min, more) {
		const columns = table.rows[0]?.cells.length ?? 0;
		if (min <= 0 || columns * min <= width) {
			return columns;
		}
		const keep = Math.max(1, Math.floor((width - more) / min));
		[...table.rows].forEach(row => {
			while (row.cells.length > keep) {
				row.deleteCell(-1);
			}
			row.append(moreCell(row));
		});
		return keep + 1;
	}
	function fitRows(table, rows, room, columns) {
		const body = table.tBodies[0];
		main_core.Dom.clean(body);
		rows.forEach(row => main_core.Dom.append(row, body));
		let shown = rows.length;
		while (shown > MIN_ROWS && table.offsetHeight > room) {
			shown -= 1;
			main_core.Dom.remove(rows[shown]);
		}
		if (table.offsetHeight > room) {
			return false;
		}
		if (Number(table.dataset.rows) > shown) {
			const more = document.createElement('tr');
			main_core.Dom.addClass(more, MORE_CLASS);
			const cell = document.createElement('td');
			cell.colSpan = columns;
			cell.textContent = '…';
			more.append(cell);
			body.append(more);
			if (table.offsetHeight > room) {
				main_core.Dom.remove(more);
			}
		}
		return true;
	}
	function fitPreviewTable(holder) {
		const table = holder.querySelector('table');
		const body = table?.tBodies[0];
		if (!table || !body) {
			return null;
		}
		const columns = fitColumns(table, holder.clientWidth, cssLength(holder, '--note-toc-preview-table-column'), cssLength(holder, '--note-toc-preview-table-more'));
		const rows = [...body.rows];
		return room => fitRows(table, rows, room, columns);
	}

	const LEAD_SELECTOR = '.note-document-toc-preview__lead';
	const TABLE_CLASS = 'note-document-toc-preview__table';
	const CODE_CLASS = 'note-document-toc-preview__code';
	const FILE_CLASS = 'note-document-toc-preview__file';
	const BLOCK_SELECTOR = `.${TABLE_CLASS}, .${CODE_CLASS}, .${FILE_CLASS}`;
	const CUT_CLASS = '--cut';
	const PART_LINES = '--note-toc-preview-part-lines';
	const LINES_ABOVE_BLOCK = 2;
	const LINE_SLACK = 0.01;
	function fitterOf(holder) {
		if (main_core.Dom.hasClass(holder, FILE_CLASS)) {
			return room => holder.offsetHeight <= room;
		}
		return main_core.Dom.hasClass(holder, TABLE_CLASS) ? fitPreviewTable(holder) : fitPreviewCode(holder);
	}
	function findLead(box, lineHeight) {
		const element = box.querySelector(LEAD_SELECTOR);
		if (!(element instanceof HTMLElement)) {
			return null;
		}
		const parts = [...element.children].filter(part => part instanceof HTMLElement).map(part => {
			const holder = part.querySelector(BLOCK_SELECTOR);
			return {
				element: part,
				fit: holder instanceof HTMLElement ? fitterOf(holder) : null
			};
		});
		return {
			element,
			parts,
			lineHeight
		};
	}
	function isBlock(part) {
		return part.fit !== null;
	}
	function topOf(lead, part) {
		return part.element.getBoundingClientRect().top - lead.element.getBoundingClientRect().top;
	}
	function restore(lead, parts) {
		parts.forEach(part => {
			main_core.Dom.removeClass(part.element, CUT_CLASS);
			main_core.Dom.style(part.element, PART_LINES, '');
			main_core.Dom.append(part.element, lead.element);
		});
	}
	function fitText(lead, part, bottom, first) {
		const top = topOf(lead, part);
		const left = Math.floor((bottom - top) / lead.lineHeight + LINE_SLACK);
		if (left < 1 && !first) {
			main_core.Dom.remove(part.element);
			return false;
		}
		if (part.element.offsetHeight > left * lead.lineHeight + LINE_SLACK) {
			main_core.Dom.addClass(part.element, CUT_CLASS);
			main_core.Dom.style(part.element, PART_LINES, String(Math.max(left, 1)));
			return false;
		}
		return true;
	}
	function fitParts(lead, parts, bottom) {
		let room = true;
		parts.forEach((part, index) => {
			if (!room) {
				main_core.Dom.remove(part.element);
			} else if (part.fit) {
				room = part.fit(bottom - topOf(lead, part));
				if (!room) {
					main_core.Dom.remove(part.element);
				}
			} else {
				room = fitText(lead, part, bottom, index === 0 && lead.element.firstElementChild === part.element);
			}
		});
	}
	function fitFromBlock(lead, first, lines, room) {
		restore(lead, lead.parts);
		const above = lead.parts.slice(0, first);
		if (lines === 0) {
			above.forEach(part => main_core.Dom.remove(part.element));
		} else {
			fitParts(lead, above, lines * lead.lineHeight);
		}
		const block = lead.parts[first];
		if (!block.fit?.(room - topOf(lead, block))) {
			return false;
		}
		fitParts(lead, lead.parts.slice(first + 1), room);
		return true;
	}
	function fitPreview(box) {
		const lineHeight = cssLength(box, '--note-toc-preview-text-line-height');
		const room = cssLength(box, '--note-toc-preview-text-lines') * lineHeight;
		const lead = findLead(box, lineHeight);
		if (!lead) {
			return;
		}
		const first = lead.parts.findIndex(part => isBlock(part));
		if (first === -1) {
			fitParts(lead, lead.parts, room);
			return;
		}
		const above = first === 0 ? 0 : Math.round(topOf(lead, lead.parts[first]) / lineHeight);
		for (let lines = Math.min(above, LINES_ABOVE_BLOCK); lines >= 0; lines--) {
			if (fitFromBlock(lead, first, lines, room)) {
				return;
			}
		}
		restore(lead, lead.parts);
		lead.parts.slice(first).forEach(part => main_core.Dom.remove(part.element));
		fitParts(lead, lead.parts.slice(0, first), room);
	}

	const TOC_PREVIEW_DRAW_DELAY = 150;
	const HOLDS_MESSAGES = {
		image: 'NOTE_UI_DOCUMENT_TOC_PREVIEW_HOLDS_IMAGE',
		video: 'NOTE_UI_DOCUMENT_TOC_PREVIEW_HOLDS_VIDEO',
		diagram: 'NOTE_UI_DOCUMENT_TOC_PREVIEW_HOLDS_DIAGRAM'
	};
	const VIDEO_FRAME_AT = '#t=0.1';
	const fittedBodies = new WeakMap();
	function formatDuration(seconds) {
		const minutes = Math.floor(seconds / 60);
		return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
	}
	const DocumentTocPreview = ui_vue3.defineComponent({
		name: 'NoteDocumentTocPreview',
		props: {
			entries: {
				type: Array,
				required: true
			},
			index: {
				type: Number,
				default: -1
			},
			shown: {
				type: Boolean,
				default: false
			},
			previewOf: {
				type: Function,
				default: null
			}
		},
		emits: ['rendered'],
		data() {
			return {
				preview: null,
				drawTimer: null,
				appear: false,
				ratio: null
			};
		},
		computed: {
			entry() {
				return this.entries[this.index] ?? null;
			},
			text() {
				const preview = this.preview;
				if (preview && preview.leadKind !== 'none') {
					return preview.lead;
				}
				if (preview && !preview.bare) {
					return preview.thumb ? '' : this.stand();
				}
				const children = this.directChildren();
				if (children.length === 0) {
					return main_core.Loc.getMessage('NOTE_UI_DOCUMENT_TOC_PREVIEW_EMPTY') ?? '';
				}
				return main_core.Loc.getMessage('NOTE_UI_DOCUMENT_TOC_PREVIEW_SUBSECTIONS', {
					'#LIST#': children.join(', ')
				}) ?? '';
			},
			rich() {
				return Boolean(this.preview?.content);
			},
			hint() {
				return !this.preview || this.preview.leadKind === 'none' || this.preview.leadKind === 'figure';
			},
			thumb() {
				return this.preview?.thumb ?? null;
			},
			frameSrc() {
				const thumb = this.thumb;
				return thumb?.kind === 'video' && !thumb.src && thumb.video ? `${thumb.video.split('#')[0]}${VIDEO_FRAME_AT}` : '';
			},
			duration() {
				return this.thumb?.duration ? formatDuration(this.thumb.duration) : '';
			},
			thumbStyle() {
				return this.ratio === null ? {} : {
					'--note-toc-preview-thumb-ratio': String(this.ratio)
				};
			},
			more() {
				const more = this.thumb?.more ?? 0;
				return more > 0 ? `+${more}` : '';
			}
		},
		watch: {
			index() {
				this.appear = false;
				this.render();
			},
			shown(shown) {
				if (shown) {
					this.appear = false;
					this.render();
				} else {
					this.cancelDraw();
				}
			},
			entries() {
				this.render();
			}
		},
		mounted() {
			this.render();
		},
		beforeUnmount() {
			this.cancelDraw();
		},
		methods: {
			stand() {
				const kind = this.preview?.thumb?.kind ?? this.preview?.holds;
				const code = kind ? HOLDS_MESSAGES[kind] : 'NOTE_UI_DOCUMENT_TOC_PREVIEW_EMPTY';
				return main_core.Loc.getMessage(code) ?? '';
			},
			directChildren() {
				const entry = this.entry;
				if (!entry) {
					return [];
				}
				const children = [];
				for (let index = this.index + 1; index < this.entries.length; index++) {
					const next = this.entries[index];
					if (next.depth <= entry.depth) {
						break;
					}
					children.push(next);
				}
				const nearest = Math.min(...children.map(child => child.depth));
				return children.filter(child => child.depth === nearest).map(child => child.text);
			},
			render() {
				this.preview = this.entry && this.previewOf ? this.previewOf(this.entry.slug) : null;
				const ratio = ratioOfThumb(this.preview?.thumb ?? null);
				this.ratio = ratio;
				this.scheduleDraw();
				const preview = this.preview;
				void ui_vue3.nextTick(() => {
					if (this.preview !== preview) {
						return;
					}
					const box = this.$refs.rich;
					if (box instanceof HTMLElement) {
						this.fillBody(box, preview, ratio);
					}
					this.$emit('rendered');
				});
			},
			fillBody(box, preview, ratio) {
				const fitted = preview ? fittedBodies.get(preview) : undefined;
				main_core.Dom.clean(box);
				if (fitted && fitted.ratio === ratio) {
					fitted.nodes.forEach(node => main_core.Dom.append(node, box));
					return;
				}
				if (preview?.content) {
					main_core.Dom.append(preview.content.cloneNode(true), box);
				}
				fitPreview(box);
				if (preview && this.preview === preview && this.ratio === ratio) {
					fittedBodies.set(preview, {
						ratio,
						nodes: [...box.childNodes]
					});
				}
			},
			scheduleDraw() {
				this.cancelDraw();
				const draw = this.preview?.thumb?.pending ? this.preview.thumb.draw : null;
				if (!this.shown || !draw) {
					return;
				}
				const index = this.index;
				this.drawTimer = window.setTimeout(() => {
					this.drawTimer = null;
					void draw().then(() => {
						if (this.shown && this.index === index) {
							this.appear = true;
							this.render();
						}
					});
				}, TOC_PREVIEW_DRAW_DELAY);
			},
			learnRatio(event) {
				const thumb = this.thumb;
				if (!thumb || this.ratio !== null) {
					return;
				}
				learnThumbRatio(thumb, event.target);
				if (ratioOfThumb(thumb) !== null) {
					this.appear = true;
					this.render();
				}
			},
			cancelDraw() {
				if (this.drawTimer !== null) {
					window.clearTimeout(this.drawTimer);
					this.drawTimer = null;
				}
			}
		},
		template: `
		<div class="note-document-toc-preview" :class="{ '--shown': shown }" aria-hidden="true">
			<div class="note-document-toc-preview__title">{{ entry?.text }}</div>
			<div class="note-document-toc-preview__body">
				<div v-show="rich" ref="rich" class="note-document-toc-preview__text --doc" inert></div>
				<div v-if="!rich && text" class="note-document-toc-preview__text" :class="{ '--hint': hint }">
					{{ text }}
				</div>
			</div>
			<div
				v-if="thumb"
				class="note-document-toc-preview__thumb"
				:class="['--' + thumb.kind, { '--unknown': ratio === null }]"
				:style="thumbStyle"
			>
				<div class="note-document-toc-preview__frame" :class="{ '--appear': appear }">
					<img
						v-if="thumb.src"
						class="note-document-toc-preview__image"
						:src="thumb.src"
						alt=""
						draggable="false"
						@load="learnRatio"
					>
					<video
						v-else-if="frameSrc"
						class="note-document-toc-preview__image"
						:src="frameSrc"
						muted
						playsinline
						preload="metadata"
						disablepictureinpicture
						disableremoteplayback
						tabindex="-1"
						@loadedmetadata="learnRatio"
					></video>
					<span v-if="thumb.kind === 'video'" class="note-document-toc-preview__play">
						<span class="ui-icon-set --play-l"></span>
					</span>
					<span v-if="duration" class="note-document-toc-preview__badge --duration">{{ duration }}</span>
					<span v-if="more" class="note-document-toc-preview__badge --more">{{ more }}</span>
				</div>
			</div>
		</div>
	`
	});

	const THUMB_PREFETCH_SLICE = 4;
	const MODIFIER_KEYS = new Set(['Alt', 'AltGraph', 'Control', 'Meta', 'Shift', 'OS', 'CapsLock', 'Fn']);
	function isShortcut(event) {
		return MODIFIER_KEYS.has(event.key) || event.ctrlKey || event.metaKey || event.altKey;
	}
	function linkIndex(target) {
		const tick = target instanceof Element ? target.closest('[data-toc-index]') : null;
		return tick instanceof HTMLElement ? Number(tick.dataset.tocIndex) : -1;
	}
	function createFocusHandlers(probe, touch, links, showRing, prefetchThumbs) {
		return {
			handleTicksKeyDown: event => {
				if (!isShortcut(event)) {
					showRing(true);
				}
				const target = probe.handleProbeKeyDown(event);
				if (target !== null) {
					links.focusLink(target);
				}
			},
			handleTicksFocusIn: event => {
				prefetchThumbs();
				const index = linkIndex(event.target);
				links.setFocused(index);
				if (index >= 0 && event.target instanceof Element && event.target.matches(':focus-visible')) {
					showRing(true);
					probe.handleProbeFocus(index);
				}
			},
			handleTicksFocusOut: event => {
				if (event.relatedTarget instanceof Node && event.currentTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) {
					return;
				}
				links.setFocused(-1);
				showRing(false);
				if (!touch.touchHeld.value) {
					probe.handleProbeBlur();
				}
			}
		};
	}
	function createTicksHandlers(probe, touch, links, prefetchThumbs) {
		const keyboardRing = ui_vue3.ref(false);
		const pointed = event => {
			if (event.pointerType === 'mouse') {
				keyboardRing.value = false;
			}
		};
		const hovers = event => event.pointerType !== 'touch' && !touch.touchActive();
		return {
			keyboardRing,
			handleTicksPointerDown: event => {
				keyboardRing.value = false;
				touch.handleTouchPointerDown(event);
			},
			handleTicksPointerEnter: event => {
				prefetchThumbs();
				if (hovers(event)) {
					touch.release();
					pointed(event);
					probe.handleProbePointerEnter(event);
				}
			},
			handleTicksPointerMove: event => {
				if (!touch.handleTouchPointerMove(event) && hovers(event)) {
					touch.release();
					pointed(event);
					probe.handleProbePointerMove(event);
				}
			},
			handleTicksPointerLeave: event => {
				if (hovers(event) && !touch.touchHeld.value) {
					probe.handleProbePointerLeave();
				}
			},
			handleTicksPointerUp: touch.handleTouchPointerUp,
			handleTicksPointerCancel: touch.handleTouchPointerCancel,
			handleTicksClick: event => {
				if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
					return;
				}
				event.preventDefault();
				if (event.detail === 0) {
					const index = linkIndex(event.target);
					if (index >= 0) {
						links.navigate(index, true);
					}
					return;
				}
				if (!touch.handleTouchClick(event)) {
					probe.handleProbeClick();
				}
			},
			...createFocusHandlers(probe, touch, links, on => {
				keyboardRing.value = on;
			}, prefetchThumbs)
		};
	}
	function usePreviewCard(probe) {
		const previewCard = ui_vue3.ref(null);
		const previewIndex = ui_vue3.ref(-1);
		const previewTop = ui_vue3.ref(0);
		const placePreview = () => {
			const card = previewCard.value?.$el;
			const middle = probe.tickMiddle(previewIndex.value);
			if (!(card instanceof HTMLElement) || middle === null) {
				return;
			}
			const title = card.querySelector('.note-document-toc-preview__title');
			const anchor = title instanceof HTMLElement ? title.offsetTop + title.offsetHeight / 2 : card.offsetHeight / 2;
			const height = card.offsetHeight;
			previewTop.value = Math.max(0, Math.min(middle - anchor, probe.railHeight() - height));
		};
		ui_vue3.watch(probe.hot, hot => {
			if (hot >= 0) {
				previewIndex.value = hot;
				void ui_vue3.nextTick(placePreview);
			}
		});
		const previewShown = ui_vue3.computed(() => probe.hot.value >= 0);
		return {
			previewCard,
			previewIndex,
			previewShown,
			previewMoving: useTocArrival(previewShown),
			previewStyle: ui_vue3.computed(() => ({
				'--note-toc-preview-top': `${previewTop.value}px`
			})),
			placePreview
		};
	}
	function useThumbPrefetch(items, previewOf) {
		const visited = new Set();
		let visitedItems = null;
		let timer = null;
		ui_vue3.onBeforeUnmount(() => {
			if (timer !== null) {
				window.clearTimeout(timer);
			}
			cancelThumbPrefetch();
		});
		return () => {
			const preview = previewOf();
			const list = items();
			if (timer !== null || list === visitedItems || !preview) {
				return;
			}
			visitedItems = list;
			const slugs = list.map(item => item.slug).filter(slug => !visited.has(slug));
			const visit = from => {
				const until = performance.now() + THUMB_PREFETCH_SLICE;
				let index = from;
				const thumbs = [];
				while (index < slugs.length && performance.now() < until) {
					visited.add(slugs[index]);
					thumbs.push(preview(slugs[index])?.thumb ?? null);
					index++;
				}
				prefetchThumbRatios(thumbs);
				timer = index < slugs.length ? window.setTimeout(() => visit(index), 0) : null;
			};
			timer = window.setTimeout(() => visit(0), 0);
		};
	}
	const DocumentToc = ui_vue3.defineComponent({
		name: 'NoteDocumentToc',
		components: {
			DocumentTocPreview
		},
		props: {
			items: {
				type: Array,
				required: true
			},
			currentIndex: {
				type: Number,
				default: -1
			},
			viewport: {
				type: Object,
				default: null
			},
			previewOf: {
				type: Function,
				default: null
			}
		},
		emits: ['navigate'],
		setup(props, {
			emit
		}) {
			const core = useTocCore(props);
			const boxes = {
				rail: ui_vue3.ref(null),
				ticks: ui_vue3.ref(null)
			};
			const navigate = (index, keyboard = false) => {
				const item = props.items[index];
				if (item) {
					emit('navigate', item.slug, {
						focus: keyboard
					});
				}
			};
			const focusedIndex = ui_vue3.ref(-1);
			const focusLink = index => {
				const ticks = boxes.ticks.value;
				const link = ticks ? ticks.querySelectorAll('.note-document-toc__link')[index] : null;
				if (link instanceof HTMLElement) {
					link.focus({
						preventScroll: true
					});
				}
			};
			const probe = useTocProbe(boxes, {
				count: ui_vue3.computed(() => props.items.length),
				currentIndex: core.currentIndex,
				focusedIndex,
				navigate
			});
			const previewCard = usePreviewCard(probe);
			const touch = useTocTouch(probe, {
				ticks: boxes.ticks,
				card: () => previewCard.previewCard.value?.$el ?? null
			}, navigate);
			useTocTickStates({
				ticks: boxes.ticks,
				entries: core.entries,
				probe,
				currentIndex: core.currentIndex,
				tabStop: ui_vue3.computed(() => {
					if (focusedIndex.value >= 0) {
						return focusedIndex.value;
					}
					return Math.max(core.currentIndex.value, 0);
				})
			});
			return {
				...core,
				...createTicksHandlers(probe, touch, {
					setFocused: index => {
						focusedIndex.value = index;
					},
					focusLink,
					navigate
				}, useThumbPrefetch(() => props.items, () => props.previewOf)),
				...boxes,
				...previewCard,
				touchHeld: touch.touchHeld,
				handleCardClick: () => touch.handleCardClick(previewCard.previewIndex.value),
				railLabel: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_TOC_RAIL_ARIA') ?? ''
			};
		},
		template: `
		<div class="note-document-toc" :style="layoutStyle">
			<nav v-if="items.length > 0 && viewport" ref="rail" class="note-document-toc__rail" :aria-label="railLabel">
				<div class="note-document-toc__column">
					<ul
						ref="ticks"
						v-memo="[entries, keyboardRing]"
						class="note-document-toc__ticks"
						:class="{ '--keyboard': keyboardRing }"
						role="list"
						@pointerdown="handleTicksPointerDown"
						@pointerenter="handleTicksPointerEnter"
						@pointermove="handleTicksPointerMove"
						@pointerleave="handleTicksPointerLeave"
						@pointerup="handleTicksPointerUp"
						@pointercancel="handleTicksPointerCancel"
						@click="handleTicksClick"
						@keydown="handleTicksKeyDown"
						@focusin="handleTicksFocusIn"
						@focusout="handleTicksFocusOut"
					>
						<li
							v-for="(entry, index) in entries"
							:key="entry.slug"
							v-memo="[entry.slug, entry.text, index]"
							class="note-document-toc__tick"
							:data-toc-index="index"
						>
							<a
								class="note-document-toc__link"
								:href="'#' + entry.slug"
								:aria-label="entry.text"
								tabindex="-1"
								draggable="false"
							></a>
						</li>
					</ul>
				</div>
				<DocumentTocPreview
					ref="previewCard"
					:entries="entries"
					:index="previewIndex"
					:shown="previewShown"
					:class="{ '--moving': previewMoving, '--touch': touchHeld }"
					:preview-of="previewOf"
					:style="previewStyle"
					@rendered="placePreview"
					@click="handleCardClick"
				/>
			</nav>
		</div>
	`
	});

	exports.DocumentToc = DocumentToc;
	exports.buildTocEntries = buildTocEntries;

})(this.BX.Note.Ui = this.BX.Note.Ui || {}, BX, BX.Vue3);
//# sourceMappingURL=document-toc.bundle.js.map

import { Event, Type } from 'main.core';
import { onBeforeUnmount, ref, shallowRef, watch, type ComputedRef, type Ref } from 'ui.vue3';

export type TocProbeBoxes = {
	rail: Ref<HTMLElement | null>,
	ticks: Ref<HTMLElement | null>,
};

export type TocProbeOptions = {
	count: ComputedRef<number>,
	currentIndex: ComputedRef<number>,
	// The tick whose link has the focus, -1 for none.
	focusedIndex: Ref<number>,
	// `keyboard` when the section is chosen without the pointer: the reader goes on from its heading.
	navigate: (index: number, keyboard: boolean) => void,
};

export type TocProbe = {
	// The tick under the pointer or chosen by the keys, -1 for none.
	hot: Ref<number>,
	// The pointer along the rail, in the coordinates of the rail; null when it is not over the ticks.
	pointerY: Ref<number | null>,
	// The middles of the ticks in the coordinates of the rail, as measured when the probe began.
	middles: Ref<number[]>,
	tickMiddle: (index: number) => number | null,
	railHeight: () => number,
	// The box of the ticks in the window, as measured with the middles.
	ticksRect: () => DOMRect | null,
	// Makes the tick nearest to the point hot, measuring the ticks first when asked.
	follow: (clientY: number, fresh: boolean) => void,
	// The same once in the next frame, with the last point it was given.
	followLater: (clientY: number) => void,
	// Follows the point still waiting for its frame at once.
	flush: () => void,
	go: () => void,
	reset: () => void,
	handleProbePointerEnter: (event: PointerEvent) => void,
	handleProbePointerMove: (event: PointerEvent) => void,
	handleProbePointerLeave: () => void,
	handleProbeClick: () => void,
	// The tick the keys moved to, for its link to take the focus; null when they did not move.
	handleProbeKeyDown: (event: KeyboardEvent) => number | null,
	// The link of a tick took the focus from the keyboard: it is hot.
	handleProbeFocus: (index: number) => void,
	handleProbeBlur: () => void,
};

type TickGeometry = {
	middles: Ref<number[]>,
	railTop: () => number,
	railHeight: () => number,
	ticksRect: () => DOMRect | null,
	// Measures the ticks now.
	measure: () => void,
	// Measures the ticks only when they may have moved since.
	measured: () => void,
	invalidate: () => void,
};

/**
 * Where the ticks are, measured once and kept until the list, the rail or the page around it changes: the size of
 * the rail, a scroll of anything around it, a resize of the window.
 */
function useTickGeometry(boxes: TocProbeBoxes): TickGeometry
{
	const middles: Ref<number[]> = shallowRef([]);
	let railTop = 0;
	let railHeight = 0;
	let ticksRect: DOMRect | null = null;
	let stale = true;

	const measure = (): void => {
		stale = false;
		const rail = boxes.rail.value;
		const ticks = boxes.ticks.value;
		if (!rail || !ticks)
		{
			middles.value = [];
			ticksRect = null;
			railHeight = 0;

			return;
		}

		railTop = rail.getBoundingClientRect().top;
		railHeight = rail.clientHeight;
		ticksRect = ticks.getBoundingClientRect();
		middles.value = [...ticks.children].map((tick: Element) => {
			const rect = tick.getBoundingClientRect();

			return rect.top + rect.height / 2 - railTop;
		});
	};

	const measured = (): void => {
		if (stale)
		{
			measure();
		}
	};

	const invalidate = (): void => {
		stale = true;
	};

	const observer = Type.isFunction(window.ResizeObserver) ? new ResizeObserver(invalidate) : null;
	watch(boxes.rail, (rail: HTMLElement | null) => {
		invalidate();
		observer?.disconnect();
		if (rail)
		{
			observer?.observe(rail);
		}
	});
	Event.bind(document, 'scroll', invalidate, { capture: true, passive: true });
	Event.bind(window, 'resize', invalidate);
	onBeforeUnmount(() => {
		observer?.disconnect();
		Event.unbind(document, 'scroll', invalidate, { capture: true, passive: true });
		Event.unbind(window, 'resize', invalidate);
	});

	return {
		middles,
		railTop: (): number => railTop,
		railHeight: (): number => {
			measured();

			return railHeight;
		},
		ticksRect: (): DOMRect | null => {
			measured();

			return ticksRect;
		},
		measure,
		measured,
		invalidate,
	};
}

type FramePoint = {
	later: (clientY: number) => void,
	flush: () => void,
	cancel: () => void,
};

// The pointer is followed once a frame, at the last point it reached.
function useFramePoint(follow: (clientY: number) => void): FramePoint
{
	let frame = 0;
	let pending: number | null = null;
	const cancel = (): void => {
		window.cancelAnimationFrame(frame);
		frame = 0;
		pending = null;
	};

	const flush = (): void => {
		const clientY = pending;
		cancel();
		if (clientY !== null)
		{
			follow(clientY);
		}
	};

	onBeforeUnmount(cancel);

	return {
		later: (clientY: number): void => {
			pending = clientY;
			if (frame === 0)
			{
				frame = window.requestAnimationFrame(flush);
			}
		},
		flush,
		cancel,
	};
}

// The first of the values going up in order that is not below the given one; their count when all are below.
export function firstAtOrAfter(sorted: number[], value: number): number
{
	let low = 0;
	let high = sorted.length;
	while (low < high)
	{
		const middle = (low + high) >> 1;
		if (sorted[middle] < value)
		{
			low = middle + 1;
		}
		else
		{
			high = middle;
		}
	}

	return low;
}

function nearestTick(middles: number[], y: number): number
{
	let found = -1;
	let distance = Infinity;
	middles.forEach((middle: number, index: number) => {
		if (Math.abs(middle - y) < distance)
		{
			distance = Math.abs(middle - y);
			found = index;
		}
	});

	return found;
}

// The card is closed by Escape wherever the focus is, under the pointer as from the keys, and the key closes nothing
// else: the card is the topmost thing on the page while it is shown.
function useEscapeClose(hot: Ref<number>, close: () => void): void
{
	const closeOnEscape = (event: KeyboardEvent): void => {
		if (event.key === 'Escape' && hot.value >= 0)
		{
			event.preventDefault();
			event.stopPropagation();
			close();
		}
	};
	watch(hot, (index: number, previous: number) => {
		if (index >= 0 && previous < 0)
		{
			Event.bind(document, 'keydown', closeOnEscape, { capture: true });
		}
		else if (index < 0)
		{
			Event.unbind(document, 'keydown', closeOnEscape, { capture: true });
		}
	});
	onBeforeUnmount(() => Event.unbind(document, 'keydown', closeOnEscape, { capture: true }));
}

/**
 * The ticks themselves as the way through the document: the tick nearest to the pointer, or the one the arrows
 * move to, is hot; a press or Enter goes to its section.
 */
export function useTocProbe(boxes: TocProbeBoxes, options: TocProbeOptions): TocProbe
{
	const hot = ref(-1);
	const pointerY: Ref<number | null> = ref(null);
	const geometry = useTickGeometry(boxes);

	const track = (clientY: number): void => {
		geometry.measured();
		if (geometry.middles.value.length > 0)
		{
			pointerY.value = clientY - geometry.railTop();
			hot.value = nearestTick(geometry.middles.value, pointerY.value);
		}
	};
	const point = useFramePoint(track);

	const reset = (): void => {
		point.cancel();
		hot.value = -1;
		pointerY.value = null;
	};

	const follow = (clientY: number, fresh: boolean): void => {
		point.cancel();
		if (fresh)
		{
			geometry.measure();
		}

		track(clientY);
	};

	const go = (): void => {
		point.flush();
		if (hot.value >= 0)
		{
			options.navigate(hot.value, false);
		}
	};

	const makeHot = (index: number): void => {
		point.cancel();
		// The first key begins the probe as the pointer does.
		if (hot.value < 0)
		{
			geometry.measure();
		}
		else
		{
			geometry.measured();
		}

		pointerY.value = null;
		hot.value = index;
	};

	watch(options.count, () => {
		geometry.invalidate();
		reset();
	});

	useEscapeClose(hot, reset);

	return {
		hot,
		pointerY,
		middles: geometry.middles,
		tickMiddle: (index: number): number | null => {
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
		handleProbePointerEnter: (event: PointerEvent): void => follow(event.clientY, true),
		handleProbePointerMove: (event: PointerEvent): void => point.later(event.clientY),
		handleProbePointerLeave: reset,
		handleProbeClick: go,
		handleProbeKeyDown: (event: KeyboardEvent): number | null => {
			const from = [hot.value, options.focusedIndex.value, options.currentIndex.value]
				.find((index: number) => index >= 0)
			;
			const target = resolveProbeKey(event.key, from ?? -1, options.count.value);
			if (target !== null)
			{
				event.preventDefault();
				makeHot(target);

				return target;
			}

			// Enter is the link's own: it clicks it. Space on a link would scroll the page.
			if (event.key === ' ' && from !== undefined)
			{
				event.preventDefault();
				options.navigate(from, true);
			}

			return null;
		},
		handleProbeFocus: makeHot,
		handleProbeBlur: reset,
	};
}

// The arrows start from the hot tick, else from the focused one, else from the section being read.
function resolveProbeKey(key: string, from: number, count: number): number | null
{
	const last = count - 1;
	if (last < 0)
	{
		return null;
	}

	if (key === 'Home' || key === 'End')
	{
		return key === 'Home' ? 0 : last;
	}

	if (key !== 'ArrowDown' && key !== 'ArrowUp')
	{
		return null;
	}

	const next = key === 'ArrowDown' ? from + 1 : from - 1;

	return Math.min(Math.max(next, 0), last);
}

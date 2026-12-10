import { Dom } from 'main.core';
import { onBeforeUnmount, watch, type ComputedRef, type Ref } from 'ui.vue3';

import { type TocEntry } from './use-document-toc';
import { type TocProbe } from './use-toc-probe';
import { createWaveMotion, waveCentre, waveScales } from './use-toc-wave';

const TICK_SCALE = '--note-toc-tick-scale';
const WAVE_DURATION = '--note-toc-motion-wave';

export type TocTickStatesOptions = {
	ticks: Ref<HTMLElement | null>,
	entries: ComputedRef<TocEntry[]>,
	probe: TocProbe,
	currentIndex: ComputedRef<number>,
	tabStop: ComputedRef<number>,
};

type TickState = { hot: boolean, current: boolean, read: boolean, tabStop: boolean };

// The scale is the only style of a tick: a tick without the attribute is at rest, and the styles round only a
// stretched one by a mask.
function unstretch(tick: HTMLElement | undefined): void
{
	if (tick?.hasAttribute('style'))
	{
		Dom.style(tick, null);
	}
}

// A tick kept from the list before is mostly in its state already and is only written to where it is not: a
// heading being typed into draws the list anew at every key.
function setTick(tick: HTMLElement, state: TickState): void
{
	const classes = { '--hot': state.hot, '--current': state.current, '--read': state.read };
	Object.entries(classes).forEach(([name, on]: [string, boolean]) => {
		if (Dom.hasClass(tick, name) !== on)
		{
			Dom.toggleClass(tick, name, on);
		}
	});
	unstretch(tick);
	const link = tick.firstElementChild;
	if (link && link.hasAttribute('aria-current') !== state.current)
	{
		if (state.current)
		{
			link.setAttribute('aria-current', 'location');
		}
		else
		{
			link.removeAttribute('aria-current');
		}
	}

	const order = state.tabStop ? '0' : '-1';
	if (link && link.getAttribute('tabindex') !== order)
	{
		link.setAttribute('tabindex', order);
	}
}

/**
 * What tells a tick from the others as the reader moves: the hot one and the wave around it, the section being read
 * and the read ones above it, the one link in the order of Tab. The template draws the list once per list of
 * entries; these are put on the ticks that change only, so a move of the pointer or a scroll restyles a few ticks
 * of a long document rather than draws all of them again.
 */
export function useTocTickStates(options: TocTickStatesOptions): void
{
	const { probe, ticks: list, entries, currentIndex, tabStop } = options;
	let ticks: HTMLElement[] = [];
	const shown = { hot: -1, current: -1, tabStop: -1 };
	let waveDuration: number | null = null;

	const mark = (index: number, name: string, on: boolean): void => {
		Dom.toggleClass(ticks[index], name, on);
	};
	const link = (index: number): Element | null => ticks[index]?.firstElementChild ?? null;
	const markLocation = (index: number, on: boolean): void => {
		if (on)
		{
			link(index)?.setAttribute('aria-current', 'location');
		}
		else
		{
			link(index)?.removeAttribute('aria-current');
		}
	};

	// The duration is a token of the styles, read once the ticks are there; a reader who asked for less motion is
	// not shown the wave moving.
	const motionAllowed = window.matchMedia?.('(prefers-reduced-motion: no-preference)') ?? null;
	const readWaveDuration = (): number => {
		if (waveDuration === null && list.value)
		{
			const value = getComputedStyle(list.value).getPropertyValue(WAVE_DURATION).trim();
			const [, amount = '0', unit = 'ms'] = value.match(/^([\d.]+)(ms|s)$/) ?? [];
			waveDuration = Number(amount) * (unit === 's' ? 1000 : 1);
		}

		return motionAllowed?.matches === false ? 0 : (waveDuration ?? 0);
	};
	const wave = createWaveMotion((index: number, scale: string | null): void => {
		if (scale === null)
		{
			unstretch(ticks[index]);
		}
		else
		{
			Dom.style(ticks[index], TICK_SCALE, scale);
		}
	}, readWaveDuration);
	onBeforeUnmount(wave.stop);

	const showHot = (index: number): void => {
		mark(shown.hot, '--hot', false);
		mark(index, '--hot', true);
		shown.hot = index;
	};

	// Only the ticks between the old section and the new one change sides.
	const showCurrent = (index: number): void => {
		const from = shown.current;
		for (let tick = Math.max(Math.min(from, index), 0); tick < Math.max(from, index); tick++)
		{
			mark(tick, '--read', tick < index);
		}

		mark(from, '--current', false);
		markLocation(from, false);
		mark(index, '--current', true);
		markLocation(index, true);
		shown.current = index;
	};

	const showTabStop = (index: number): void => {
		link(shown.tabStop)?.setAttribute('tabindex', '-1');
		link(index)?.setAttribute('tabindex', '0');
		shown.tabStop = index;
	};

	const showWave = (): void => {
		wave.aim(waveScales(probe.middles.value, waveCentre(probe)));
	};

	// A new list, or the list drawn anew: every tick is set from the state as it is now.
	const showAll = (): void => {
		ticks = list.value ? [...list.value.children] as HTMLElement[] : [];
		const hot = probe.hot.value;
		const current = currentIndex.value;
		const stop = tabStop.value;
		ticks.forEach((tick: HTMLElement, index: number) => {
			setTick(tick, {
				hot: index === hot,
				current: index === current,
				read: index < current,
				tabStop: index === stop,
			});
		});
		shown.hot = hot;
		shown.current = current;
		shown.tabStop = stop;
		wave.forget();
		showWave();
	};

	watch([list, entries], showAll, { flush: 'post' });
	watch(probe.hot, showHot, { flush: 'post' });
	watch([probe.hot, probe.pointerY, probe.middles], showWave, { flush: 'post' });
	watch(currentIndex, showCurrent, { flush: 'post' });
	watch(tabStop, showTabStop, { flush: 'post' });
}

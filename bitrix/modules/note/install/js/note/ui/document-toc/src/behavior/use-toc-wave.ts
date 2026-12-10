import { Type } from 'main.core';

import { firstAtOrAfter, type TocProbe } from './use-toc-probe';

// The wave: a tick at distance d from the pointer is stretched 1 + gain * exp(-d² / (2 * spread²)) times.
const TOC_WAVE_GAIN = 0.9;
const TOC_WAVE_SPREAD = 12;
// A tick stretched by less than this is left as it is: only the ticks near the pointer are restyled.
const TOC_WAVE_LEAST = 0.005;
// No tick farther than this from the centre is stretched by the least; a pixel more is for the rounding.
const TOC_WAVE_REACH = TOC_WAVE_SPREAD * Math.sqrt(2 * Math.log(TOC_WAVE_GAIN / TOC_WAVE_LEAST)) + 1;

// The ticks around the pointer of the probe, or around the tick the keys reached, stretch out like a wave.
export function waveCentre(probe: TocProbe): number | null
{
	if (probe.hot.value < 0)
	{
		return null;
	}

	return probe.pointerY.value ?? probe.middles.value[probe.hot.value] ?? null;
}

// The stretch of every tick the wave reaches, by its index. The middles go down the rail in order, so only the
// ticks near the centre are visited however long the list is.
export function waveScales(middles: number[], centre: number | null): Map<number, number>
{
	const scales: Map<number, number> = new Map();
	if (centre === null)
	{
		return scales;
	}

	for (
		let index = firstAtOrAfter(middles, centre - TOC_WAVE_REACH);
		index < middles.length && middles[index] <= centre + TOC_WAVE_REACH;
		index++
	)
	{
		const distance = middles[index] - centre;
		const gain = TOC_WAVE_GAIN * Math.exp(-(distance ** 2) / (2 * TOC_WAVE_SPREAD ** 2));
		if (gain >= TOC_WAVE_LEAST)
		{
			scales.set(index, Number((1 + gain).toFixed(3)));
		}
	}

	return scales;
}

type TickMotion = {
	from: number,
	to: number,
	start: number,
	shown: string | null,
};

export type WaveMotion = {
	// The stretches the ticks go to now, by index; a tick left out goes back to its own length.
	aim: (scales: Map<number, number>) => void,
	// Forgets every tick without touching it: the list is drawn anew.
	forget: () => void,
	stop: () => void,
};

/**
 * The ticks go to their new stretch the way a linear transition of the given duration would: from where they are
 * now, restarted whenever the aim changes. It is played in frames here rather than by a transition of each tick:
 * the wave changes some hundred ticks of a long document every frame, and a transition restarted on each of them
 * costs several times the change itself. `show` puts a stretch on a tick, null takes it off.
 */
export function createWaveMotion(
	show: (index: number, scale: string | null) => void,
	duration: () => number,
): WaveMotion
{
	const motions: Map<number, TickMotion> = new Map();
	let frame = 0;

	const valueAt = (motion: TickMotion, now: number, length: number): number => {
		const progress = length > 0 ? Math.min(Math.max((now - motion.start) / length, 0), 1) : 1;

		return motion.from + (motion.to - motion.from) * progress;
	};

	const play = (now: number): void => {
		frame = 0;
		const length = duration();
		let moving = false;
		for (const [index, motion] of motions)
		{
			const value = valueAt(motion, now, length);
			const done = value === motion.to;
			if (done && motion.to === 1)
			{
				show(index, null);
				motions.delete(index);

				continue;
			}

			const shown = value.toFixed(3);
			if (shown !== motion.shown)
			{
				show(index, shown);
				motion.shown = shown;
			}

			moving = moving || !done;
		}

		if (moving)
		{
			frame = window.requestAnimationFrame(play);
		}
	};

	const stop = (): void => {
		window.cancelAnimationFrame(frame);
		frame = 0;
	};

	return {
		aim: (scales: Map<number, number>): void => {
			// The time of the frame, as a transition would start from, rather than the moment within it.
			const frameTime = document.timeline?.currentTime;
			const now = Type.isNumber(frameTime) ? frameTime : performance.now();
			const length = duration();
			const aimAt = (index: number): void => {
				const to = scales.get(index) ?? 1;
				const motion = motions.get(index);
				if (motion?.to === to)
				{
					return;
				}

				const from = motion ? valueAt(motion, now, length) : 1;
				motions.set(index, { from, to, start: now, shown: motion?.shown ?? null });
			};
			motions.forEach((motion: TickMotion, index: number) => aimAt(index));
			scales.forEach((scale: number, index: number) => aimAt(index));
			if (length <= 0)
			{
				stop();
				play(now);
			}
			else if (frame === 0)
			{
				frame = window.requestAnimationFrame(play);
			}
		},
		forget: (): void => {
			stop();
			motions.clear();
		},
		stop,
	};
}

import { createRng, gauss, type Rng } from './random';

export type LoadProcessOptions = {
	/** Lower reflection bound */
	lo?: number;
	/** Upper reflection bound */
	hi?: number;
	/** Mean level of the slow rhythm */
	base?: number;
	/** Amplitude of the slow rhythm */
	amp?: number;
	/** Period of the slow rhythm, in steps */
	period?: number;
	/** Phase of the slow rhythm, in radians */
	phase?: number;
	/** Initial value, defaults to base */
	start?: number;
	/** Step of the first burst, random by default */
	firstBurst?: number;
	/** Minimal gap between bursts, in steps */
	bgap?: number;
	/** Minimal burst width, in steps */
	bw?: number;
	/** Minimal burst amplitude */
	ba?: number;
	/** Random addition to the burst amplitude */
	bv?: number;
	/** Mean reversion rate */
	theta?: number;
	/** Noise intensity */
	sigma?: number;
};

type Burst = {
	center: number;
	width: number;
	amplitude: number;
};

export const DEMO_LOAD_PROCESS_OPTIONS: Readonly<LoadProcessOptions> = Object.freeze({
	base: 55,
	amp: 14,
	phase: -0.3,
	bgap: 38,
	lo: 20,
	hi: 95,
});

const REFLECTION = 0.3;

/**
 * Ornstein-Uhlenbeck process around a slow rhythm with rare smooth bursts.
 * One step is one aggregation interval; values are load percents bounded by lo..hi.
 */
export class LoadProcess
{
	readonly #rng: Rng;
	readonly #lo: number;
	readonly #hi: number;
	readonly #base: number;
	readonly #amp: number;
	readonly #period: number;
	readonly #phase: number;
	readonly #burstGap: number;
	readonly #burstWidth: number;
	readonly #burstAmplitude: number;
	readonly #burstVariance: number;
	readonly #theta: number;
	readonly #sigma: number;

	#time: number = 0;
	#value: number;
	#bursts: Burst[] = [];
	#nextBurst: number;
	#burstCount: number = 0;

	constructor(seed: number, options: LoadProcessOptions = {})
	{
		const settings: LoadProcessOptions = { ...DEMO_LOAD_PROCESS_OPTIONS, ...options };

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
		this.#nextBurst = settings.firstBurst ?? (25 + this.#rng() * 30);
	}

	step(): number
	{
		const nextTime = this.#time + 1;
		while (nextTime >= this.#nextBurst)
		{
			this.#bursts.push({
				center: this.#nextBurst + 3 + this.#rng() * 3,
				width: this.#burstWidth + this.#rng() * 3,
				amplitude: this.#burstAmplitude + this.#rng() * this.#burstVariance,
			});
			this.#burstCount++;
			this.#nextBurst += this.#burstGap + this.#rng() * 35;
		}

		this.#bursts = this.#bursts.filter((burst) => this.#time < burst.center + 4 * burst.width);

		const decay = Math.exp(-this.#theta);
		const mean = this.#mean(nextTime);
		const noise = this.#sigma * Math.sqrt((1 - decay * decay) / (2 * this.#theta)) * gauss(this.#rng);
		let value = mean + (this.#value - mean) * decay + noise;

		if (value > this.#hi)
		{
			value = this.#hi - (value - this.#hi) * REFLECTION;
		}

		if (value < this.#lo)
		{
			value = this.#lo + (this.#lo - value) * REFLECTION;
		}

		this.#time = nextTime;
		this.#value = value;

		return value;
	}

	getBurstCount(): number
	{
		return this.#burstCount;
	}

	#mean(time: number): number
	{
		let mean = this.#base + this.#amp * Math.sin(2 * Math.PI * time / this.#period + this.#phase);
		for (const burst of this.#bursts)
		{
			const z = (time - burst.center) / burst.width;
			mean += burst.amplitude * Math.exp(-z * z);
		}

		return mean;
	}
}

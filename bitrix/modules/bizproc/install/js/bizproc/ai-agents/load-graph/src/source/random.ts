export type Rng = () => number;

/**
 * Mulberry32: deterministic uniform generator in [0, 1).
 */
export function createRng(seed: number): Rng
{
	let state = seed >>> 0;

	return (): number => {
		state = (state + 0x6D2B79F5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

		return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
	};
}

/**
 * Box-Muller: standard normal sample.
 */
export function gauss(rng: Rng): number
{
	const u = 1 - rng();
	const v = rng();

	return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

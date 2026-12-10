/**
 * The only source of time for the editing layer of the page: timers and the clock go through it,
 * so the tests replace it (or fake the timers of the browser) instead of waiting.
 */
export type Scheduler = {
	now(): number,
	setTimeout(callback: () => void, ms: number): number,
	clearTimeout(id: number): void,
};

// The globals are read on each call: fake timers installed after the bundle was evaluated still apply.
export const browserScheduler: Scheduler = Object.freeze({
	now: (): number => Date.now(),
	setTimeout: (callback: () => void, ms: number): number => globalThis.setTimeout(callback, ms) as unknown as number,
	clearTimeout: (id: number): void => {
		globalThis.clearTimeout(id);
	},
});

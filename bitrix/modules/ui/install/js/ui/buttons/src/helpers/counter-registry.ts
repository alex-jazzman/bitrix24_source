import { type ButtonCounter } from '../button-counter';

// A counter wrapper drawn by a button keeps its counter object, so a button rebuilt from the same node
// by ButtonManager.createFromNode() takes the live counter instead of drawing a detached copy.
const counters: WeakMap<Element, ButtonCounter> = new WeakMap();

export function registerCounterContainer(container: HTMLElement, counter: ButtonCounter): void
{
	counters.set(container, counter);
}

export function getRegisteredCounter(container: Element | null | undefined): ButtonCounter | null
{
	return container ? (counters.get(container) ?? null) : null;
}

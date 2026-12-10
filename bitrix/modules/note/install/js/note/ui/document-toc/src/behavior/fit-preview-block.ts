// Fits a block of the card into `room` px, or tells it does not fit even at its smallest.
export type FitBlock = (room: number) => boolean;

export function cssLength(element: HTMLElement, name: string): number
{
	return Number.parseFloat(getComputedStyle(element).getPropertyValue(name)) || 0;
}

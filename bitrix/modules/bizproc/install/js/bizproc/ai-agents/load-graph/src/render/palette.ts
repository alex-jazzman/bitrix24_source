export type Palette = {
	fillFrom: string;
	fillTo: string;
	fillHi: string;
	average: string;
	band: string;
	bandEdge: string;
	font: string;
};

const VARIABLE_PREFIX = '--bizproc-ai-agents-load-graph-';

export const DEFAULT_PALETTE: Readonly<Palette> = Object.freeze({
	fillFrom: '#1BCE7B',
	fillTo: '#34D5CA',
	fillHi: '#63F2CD',
	average: '#0F9F5E',
	band: 'rgba(52,213,202,.12)',
	bandEdge: 'rgba(52,213,202,.45)',
	font: 'system-ui, sans-serif',
});

type ColorKey = Exclude<keyof Palette, 'font'>;

const VARIABLES: Record<ColorKey, string> = {
	fillFrom: 'fill-from',
	fillTo: 'fill-to',
	fillHi: 'fill-highlight',
	average: 'average',
	band: 'band',
	bandEdge: 'band-edge',
};

/**
 * Reads graph colors from CSS variables of the element. Call it on mount and resize, not per frame.
 */
export function readPalette(element: Element): Palette
{
	const style = getComputedStyle(element);
	const palette: Palette = { ...DEFAULT_PALETTE };

	(Object.keys(VARIABLES) as ColorKey[]).forEach((key) => {
		const value = style.getPropertyValue(VARIABLE_PREFIX + VARIABLES[key]).trim();
		if (value !== '')
		{
			palette[key] = value;
		}
	});

	const font = style.fontFamily.trim();
	if (font !== '')
	{
		palette.font = font;
	}

	return palette;
}

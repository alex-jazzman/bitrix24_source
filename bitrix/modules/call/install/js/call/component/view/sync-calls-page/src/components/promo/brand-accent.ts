export type BrandAccentParts = {
	before: string;
	accent: string;
	after: string;
};

const ACCENT_START = '#BRAND_ACCENT_START#';
const ACCENT_END = '#BRAND_ACCENT_END#';

// The phrase marks the accent with markers instead of tags, so a translator never sees markup and the
// page never takes markup from a lang file. Anything but one start followed by one end is broken: a
// repeated marker would stay inside a part and reach the page as text.
export function splitBrandAccent(phrase: string): BrandAccentParts | null
{
	const startParts = phrase.split(ACCENT_START);
	if (startParts.length !== 2)
	{
		return null;
	}

	const [before, rest] = startParts;
	const endParts = rest.split(ACCENT_END);
	if (endParts.length !== 2 || before.includes(ACCENT_END))
	{
		return null;
	}

	const [accent, after] = endParts;

	return { before, accent, after };
}

export function stripBrandAccentMarkers(phrase: string): string
{
	return phrase.split(ACCENT_START).join('').split(ACCENT_END).join('');
}

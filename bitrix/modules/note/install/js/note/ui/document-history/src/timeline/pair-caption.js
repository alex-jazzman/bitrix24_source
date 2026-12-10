/**
 * The caption of the switcher once a pair is chosen, cut into what it is drawn from.
 *
 * The phrase is one sentence with two places in it: #COUNT# for the counter of chosen versions and
 * #RESET# for the button that drops the choice. Each language puts them where its grammar wants
 * them; the panel only draws the pieces in the order the phrase gives.
 */
export const PairCaptionPart = Object.freeze({
	Text: 'text',
	Count: 'count',
	Reset: 'reset',
});

const PLACES = Object.freeze({
	'#COUNT#': PairCaptionPart.Count,
	'#RESET#': PairCaptionPart.Reset,
});

export function splitPairCaption(phrase: string): Array<{ kind: string, text?: string }>
{
	const text = String(phrase || '');
	const parts = [];
	const placed = new Set();
	const pushText = (piece) => {
		const trimmed = piece.trim();
		if (trimmed !== '')
		{
			parts.push({ kind: PairCaptionPart.Text, text: trimmed });
		}
	};

	let from = 0;
	for (const match of text.matchAll(/#COUNT#|#RESET#/g))
	{
		pushText(text.slice(from, match.index));
		const kind = PLACES[match[0]];
		if (!placed.has(kind))
		{
			parts.push({ kind });
			placed.add(kind);
		}
		from = match.index + match[0].length;
	}
	pushText(text.slice(from));

	// A translation that lost a place still shows the counter and the way out of the choice.
	[PairCaptionPart.Count, PairCaptionPart.Reset].forEach((kind) => {
		if (!placed.has(kind))
		{
			parts.push({ kind });
		}
	});

	return parts;
}

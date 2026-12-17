/**
 * The client side of the server palette (Bitrix\Mail\Internal\Service\Label\LabelColor): the server
 * owns which codes are allowed, the client knows how a code is named and which custom property
 * holds its color. What a code looks like is bound to a design token once, in
 * src/css/color-indicator.css, so the palette follows the portal theme and no list of colors is
 * kept here.
 *
 * Phrase keys are spelled out rather than built from the code: a computed key is invisible to the
 * tools that look for phrases nobody uses, and an unused-looking phrase misses the translation order.
 */
const LABEL_COLOR_PHRASE_KEYS: { [code: string]: string } = Object.freeze({
	green: 'MAIL_LABEL_CORE_COLOR_GREEN',
	blue: 'MAIL_LABEL_CORE_COLOR_BLUE',
	cyan: 'MAIL_LABEL_CORE_COLOR_CYAN',
	teal: 'MAIL_LABEL_CORE_COLOR_TEAL',
	orange: 'MAIL_LABEL_CORE_COLOR_ORANGE',
	brown: 'MAIL_LABEL_CORE_COLOR_BROWN',
	red: 'MAIL_LABEL_CORE_COLOR_RED',
	pink: 'MAIL_LABEL_CORE_COLOR_PINK',
	violet: 'MAIL_LABEL_CORE_COLOR_VIOLET',
	gray: 'MAIL_LABEL_CORE_COLOR_GRAY',
});

// Comes from the design tokens rather than from this extension, so a label keeps a visible
// indicator even where the stylesheet declaring the properties did not load.
const FALLBACK_LABEL_COLOR: string = 'var(--ui-color-base-3)';

export const DEFAULT_LABEL_COLOR: string = 'blue';

export function getLabelColorCodes(): string[]
{
	return Object.keys(LABEL_COLOR_PHRASE_KEYS);
}

export function resolveLabelColor(code: string): string
{
	return `var(--mail-label-color-${resolveCode(code)}, ${FALLBACK_LABEL_COLOR})`;
}

export function getLabelColorPhraseKey(code: string): string
{
	return LABEL_COLOR_PHRASE_KEYS[resolveCode(code)];
}

// A code the client does not know about still has to be painted and named, so it falls back to the default one.
function resolveCode(code: string): string
{
	return Object.prototype.hasOwnProperty.call(LABEL_COLOR_PHRASE_KEYS, code) ? code : DEFAULT_LABEL_COLOR;
}

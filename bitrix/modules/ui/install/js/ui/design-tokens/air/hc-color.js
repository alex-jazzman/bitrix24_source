/**
 * Colour parsing and arithmetic for the high-contrast palette generator.
 * Kept separate from the filesystem/PostCSS generator so browser unit tests can import it.
 * This module contains no contrast policy, roles, or output rules.
 */

export function clamp(value, min, max)
{
	return Math.min(max, Math.max(min, value));
}

export function parseColor(value)
{
	const text = String(value ?? '').trim();

	const short = text.match(/^#([\dA-Fa-f])([\dA-Fa-f])([\dA-Fa-f])([\dA-Fa-f])?$/);
	if (short)
	{
		const expand = (channel) => Number.parseInt(channel + channel, 16);

		return {
			r: expand(short[1]),
			g: expand(short[2]),
			b: expand(short[3]),
			a: short[4] === undefined ? 1 : expand(short[4]) / 255,
		};
	}

	const long = text.match(/^#([\dA-Fa-f]{2})([\dA-Fa-f]{2})([\dA-Fa-f]{2})([\dA-Fa-f]{2})?$/);
	if (long)
	{
		return {
			r: Number.parseInt(long[1], 16),
			g: Number.parseInt(long[2], 16),
			b: Number.parseInt(long[3], 16),
			a: long[4] === undefined ? 1 : Number.parseInt(long[4], 16) / 255,
		};
	}

	// Legacy tokens sometimes store RGB channels as a comma-separated triple for rgba().
	const triple = text.match(/^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/);
	if (triple)
	{
		const channels = [triple[1], triple[2], triple[3]].map((channel) => Number.parseInt(channel, 10));
		if (channels.every((channel) => channel <= 255))
		{
			return { r: channels[0], g: channels[1], b: channels[2], a: 1, triple: true };
		}
	}

	return parseFunctionalColor(text);
}

const READABLE_FUNCTIONS = new Set(['rgb', 'rgba', 'hsl', 'hsla']);

/**
 * Recognised CSS colour functions. A colour-like value that parseColor cannot read is a
 * generator error; it must not silently pass as a non-colour when new syntax appears.
 */
const COLOR_FUNCTIONS = new Set([
	...READABLE_FUNCTIONS,
	'hwb',
	'lab',
	'lch',
	'oklab',
	'oklch',
	'color',
	'color-mix',
	'light-dark',
	'device-cmyk',
]);

// Explicitly allowed non-colour values.
const COLOR_KEYWORDS = new Set(['none', 'transparent']);

export function isColorKeyword(value)
{
	return COLOR_KEYWORDS.has(String(value ?? '').trim().toLowerCase());
}

/** true with parseColor() === null means an unsupported colour notation. */
export function looksLikeColor(value)
{
	const text = String(value ?? '').trim();

	if (text.startsWith('#'))
	{
		return true;
	}

	const call = /^([a-zA-Z][\w-]*)\(/.exec(text);

	return call !== null && COLOR_FUNCTIONS.has(call[1].toLowerCase());
}

const FUNCTIONAL = /^([a-zA-Z][\w-]*)\(\s*([^()]*)\)$/;

/**
 * Parses comma and space/slash forms of rgb(), rgba(), hsl(), and hsla(). Channels and alpha
 * can be numbers or percentages.
 */
function parseFunctionalColor(text)
{
	const call = FUNCTIONAL.exec(text);
	if (call === null || !READABLE_FUNCTIONS.has(call[1].toLowerCase()))
	{
		return null;
	}

	const name = call[1].toLowerCase();
	const [head, tail, extra] = call[2].split('/');
	if (extra !== undefined)
	{
		return null;
	}

	const commas = head.includes(',');
	const parts = head.trim().split(/[\s,]+/).filter((part) => part.length > 0);
	// A fourth channel is alpha only in the comma form; the space form requires a slash.
	const alphaText = tail === undefined
		? (commas && parts.length === 4 ? parts.pop() : undefined)
		: tail.trim();
	if (parts.length !== 3)
	{
		return null;
	}

	const alpha = parseAlpha(alphaText);
	if (alpha === null)
	{
		return null;
	}

	const values = name.startsWith('rgb') ? parseRgbChannels(parts) : parseHslChannels(parts);

	return values === null ? null : { ...values, a: alpha };
}

function parseRgbChannels(parts)
{
	const channels = parts.map((part) => {
		const number = Number.parseFloat(part);
		if (!Number.isFinite(number) || !/^[-+]?(?:\d*\.\d+|\d+)%?$/.test(part))
		{
			return Number.NaN;
		}

		return clamp(part.endsWith('%') ? (number * 255) / 100 : number, 0, 255);
	});

	if (!channels.every((channel) => Number.isFinite(channel)))
	{
		return null;
	}

	return { r: Math.round(channels[0]), g: Math.round(channels[1]), b: Math.round(channels[2]) };
}

function parseHslChannels(parts)
{
	const hue = parseHue(parts[0]);
	// Both 50% and bare 50 represent half saturation or lightness here.
	const saturation = parsePortion(parts[1]);
	const lightness = parsePortion(parts[2]);

	if (hue === null || saturation === null || lightness === null)
	{
		return null;
	}

	const rgb = hslToRgb({ h: hue, s: saturation, l: lightness });

	return { r: Math.round(rgb.r), g: Math.round(rgb.g), b: Math.round(rgb.b) };
}

const HUE_UNITS = { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 };

function parseHue(part)
{
	const match = /^([-+]?(?:\d*\.\d+|\d+))(deg|grad|rad|turn)?$/.exec(part);
	if (match === null)
	{
		return null;
	}

	const degrees = Number.parseFloat(match[1]) * (match[2] === undefined ? 1 : HUE_UNITS[match[2]]);

	return ((degrees % 360) + 360) % 360;
}

function parsePortion(part)
{
	if (!/^[-+]?(?:\d*\.\d+|\d+)%?$/.test(part))
	{
		return null;
	}

	return clamp(Number.parseFloat(part) / 100, 0, 1);
}

function parseAlpha(part)
{
	if (part === undefined)
	{
		return 1;
	}

	if (!/^[-+]?(?:\d*\.\d+|\d+)%?$/.test(part))
	{
		return null;
	}

	const number = Number.parseFloat(part);

	return clamp(part.endsWith('%') ? number / 100 : number, 0, 1);
}

export function toHex({ r, g, b })
{
	const channel = (value) => Math.round(clamp(value, 0, 255)).toString(16).padStart(2, '0').toUpperCase();

	return `#${channel(r)}${channel(g)}${channel(b)}`;
}

/**
 * Preserve the original alpha. Compositing a translucent token before output would replace
 * its intended tint, such as rgba(0, 0, 0, .04) over a themed wallpaper.
 */
export function toHexAlpha({ r, g, b }, alpha)
{
	if (alpha >= 1)
	{
		return toHex({ r, g, b });
	}

	const channel = Math.round(clamp(alpha * 255, 0, 255)).toString(16).padStart(2, '0').toUpperCase();

	return `${toHex({ r, g, b })}${channel}`;
}

export function effectiveColor(color, background)
{
	return compositeOverBackground(color, background);
}

export function toTriple({ r, g, b })
{
	return [r, g, b].map((value) => Math.round(clamp(value, 0, 255))).join(', ');
}

// Contrast against an unknown backdrop cannot be guaranteed, so composite translucent base values on the HC background.
export function compositeOverBackground(color, background)
{
	if (color.a >= 1)
	{
		return { r: color.r, g: color.g, b: color.b };
	}

	// Round the composite to browser channel precision before measuring contrast; a threshold
	// met by fractional channels may fail on screen.
	const mix = (channel, base) => Math.round(channel * color.a + base * (1 - color.a));

	return {
		r: mix(color.r, background.r),
		g: mix(color.g, background.g),
		b: mix(color.b, background.b),
	};
}

function channelLuminance(channel)
{
	const value = channel / 255;

	return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance({ r, g, b })
{
	return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

export function contrastRatio(first, second)
{
	const a = relativeLuminance(first);
	const b = relativeLuminance(second);

	return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function rgbToHsl({ r, g, b })
{
	const red = r / 255;
	const green = g / 255;
	const blue = b / 255;
	const max = Math.max(red, green, blue);
	const min = Math.min(red, green, blue);
	const delta = max - min;
	const l = (max + min) / 2;

	if (delta === 0)
	{
		return { h: 0, s: 0, l };
	}

	const s = delta / (1 - Math.abs(2 * l - 1));
	let h = 0;

	if (max === red)
	{
		h = ((green - blue) / delta) % 6;
	}
	else if (max === green)
	{
		h = (blue - red) / delta + 2;
	}
	else
	{
		h = (red - green) / delta + 4;
	}

	h *= 60;
	if (h < 0)
	{
		h += 360;
	}

	return { h, s, l };
}

export function hslToRgb({ h, s, l })
{
	const c = (1 - Math.abs(2 * l - 1)) * s;
	const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
	const m = l - c / 2;
	let rgb = [0, 0, 0];

	if (h < 60)
	{
		rgb = [c, x, 0];
	}
	else if (h < 120)
	{
		rgb = [x, c, 0];
	}
	else if (h < 180)
	{
		rgb = [0, c, x];
	}
	else if (h < 240)
	{
		rgb = [0, x, c];
	}
	else if (h < 300)
	{
		rgb = [x, 0, c];
	}
	else
	{
		rgb = [c, 0, x];
	}

	return {
		r: (rgb[0] + m) * 255,
		g: (rgb[1] + m) * 255,
		b: (rgb[2] + m) * 255,
	};
}

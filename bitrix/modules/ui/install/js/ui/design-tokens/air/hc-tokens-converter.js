/**
 * High-contrast palette generator (mode layer A).
 *
 * Inputs: generated air and legacy token CSS, designer overrides, and the token/raw-colour
 * usage census. Regenerate the census with ui/dev/high-contrast/token-usage/cli.js.
 * Outputs in --out: hc-palette.json, hc-unclassified.json, high-contrast-tokens.css,
 * hc-raw-palette.json, and high-contrast-raw.css.
 *
 * Run from air/:
 *   node hc-tokens-converter.js --base=./dist/air-design-tokens.css \
 *     --legacy=../dist/ui.design-tokens.css \
 *     --overrides=./src/hc-overrides.json \
 *     --usage=./src/hc-token-usage.json \
 *     --out=./high-contrast/dist/
 */

import postcss from 'postcss';

import {
	clamp,
	compositeOverBackground,
	contrastRatio,
	effectiveColor,
	hslToRgb,
	isColorKeyword,
	looksLikeColor,
	parseColor,
	relativeLuminance,
	rgbToHsl,
	toHex,
	toHexAlpha,
	toTriple,
} from './hc-color.js';
import { rawBucketOf } from './hc-raw-name.js';

// Node built-ins are resolved on call, not on load: the extension's unit tests import the generator in a browser.
function nodeModule(id)
{
	return globalThis.process.getBuiltinModule(id);
}

function scriptDir()
{
	return nodeModule('node:path').dirname(nodeModule('node:url').fileURLToPath(import.meta.url));
}

const CONTEXT_SELECTORS = new Map([
	[':root, .--ui-context-content-light', 'content-light'],
	['.--ui-context-content-dark', 'content-dark'],
	['.--ui-context-edge-light', 'edge-light'],
	['.--ui-context-edge-dark', 'edge-dark'],
]);

const HOOK_CLASS = '--ui-context-high-contrast';

/** Wallpaper is replaced by the content surface; edge contexts share its polarity. */
const CONTEXT_OUTPUT_SELECTORS = new Map([
	['content-light', [
		`:root.${HOOK_CLASS}`,
		`:root.${HOOK_CLASS} .--ui-context-content-light`,
		`:root.${HOOK_CLASS} .--ui-context-edge-light`,
	]],
	['content-dark', [`:root.${HOOK_CLASS} .--ui-context-content-dark`, `:root.${HOOK_CLASS} .--ui-context-edge-dark`]],
]);

// The default context also supplies top-level fields for palette readers without context support.
const DEFAULT_CONTEXT = 'content-light';

// Preserve each colour while increasing contrast (ADR §8.2). Scale extremes are fallbacks
// only when shiftToContrast cannot reach a threshold within the scale.
const HC_BACKGROUND = '#FFFFFF';
const HC_FOREGROUND = '#000000';

const PAGE_TOKEN = '--ui-color-bg-content-primary';

// Text and icons use WCAG AAA; borders and dividers use the non-text AA threshold.
const ROLE_THRESHOLDS = {
	text: 7,
	dual: 7,
	icon: 7,
	status: 7,
	accent: 7,
	border: 3,
	divider: 3,
};

/**
 * A token used as a fill needs margin above its nominal contrast threshold. At exactly 7:1
 * against the page, its white content also measures exactly 7:1; subsequent 8-bit rounding
 * can take that content below the threshold.
 */
const CONTRAST_MARGIN = 1.15;

// Accent and status values may also serve as fills beneath white content, so they need
// CONTRAST_MARGIN. Other roles only appear on a backdrop.
const MARGIN_ROLES = new Set(['accent', 'status']);

/**
 * Minimum contrast for a dual-use token's fill/content pair (ADR §9.4). A pair that already
 * failed this 3:1 floor in the base is legacy debt; a pair that passed must keep passing.
 */
const PAIR_FLOOR = ROLE_THRESHOLDS.border;

const PAIR_TOLERANCE = 0.005;

// Pair constraints apply to accent/status tokens, scale steps, and raw colours. A generic
// text token is used across many unrelated fills, so constraining it by those fills would
// prevent broad text contrast improvements.
const USAGE_ROLES = MARGIN_ROLES;

// Held tokens only accumulate across passes; this limit catches an unexpected failure to converge.
const USAGE_PASS_LIMIT = 8;

const FILL_TARGET = ROLE_THRESHOLDS.text * CONTRAST_MARGIN;

// A component fill must remain visible against the surrounding surface at the 3:1 non-text threshold.
const SURFACE_TARGET = ROLE_THRESHOLDS.border;

const LIGHTNESS_STEP = 0.002;
const LIGHTNESS_STEPS = Math.ceil(1 / LIGHTNESS_STEP);

// The rightmost marker determines a token role because air token names act like paths.
const ROLE_MARKERS = new Map([
	['divider', 'divider'],
	['dividers', 'divider'],
	['separator', 'divider'],
	['stroke', 'border'],
	['strokes', 'border'],
	['border', 'border'],
	['outline', 'border'],
	['icon', 'icon'],
	['icons', 'icon'],
	['pointer', 'icon'],
	['bg', 'bg'],
	['background', 'bg'],
	['backgrounds', 'bg'],
	['overlay', 'bg'],
	['overlayed', 'bg'],
	['fill', 'bg'],
	['surface', 'bg'],
	['glass', 'bg'],
	['tint', 'bg'],
	['soft', 'bg'],
	['message', 'bg'],
	['messages', 'bg'],
	['poll', 'bg'],
	['bubble', 'bg'],
	['citation', 'bg'],
	['cmnt', 'bg'],
	['text', 'text'],
	['content', 'text'],
	['label', 'text'],
	['chevron', 'text'],
	['title', 'text'],
	['caption', 'text'],
	['link', 'text'],
	['on', 'text'],
	['color', 'text'],
]);

const STATUS_WORDS = new Set([
	'success',
	'alert',
	'warning',
	'error',
	'danger',
	'info',
	'attention',
	'note',
	'disabled',
	'na',
]);

const ACCENT_WORDS = new Set([
	'accent',
	'primary',
	'secondary',
	'tertiary',
	'main',
	'element',
	'selection',
	'focus',
	'gradient',
	'pattern',
	'glass',
	'invert',
	'tech',
	'fixed',
	'solid',
	'base',
	'shade',
	'palette',
	'push',
	'avatar',
	'extranet',
	'tag',
	'boost',
	'market',
	'copilot',
	'collab',
	'marta',
	'glance',
	'pie',
	'stage',
	'blue',
	'green',
	'red',
	'orange',
	'yellow',
	'violet',
	'purple',
	'pink',
	'aqua',
	'turquoise',
	'brown',
	'beige',
	'grey',
	'gray',
	'black',
	'white',
]);

// region CLI

function parseArgs(argv)
{
	const args = {};
	for (const item of argv)
	{
		const match = item.match(/^--([\w-]+)(?:=(.*))?$/);
		if (!match || !['base', 'legacy', 'overrides', 'usage', 'out'].includes(match[1]) || !match[2])
		{
			throw new Error(`Неизвестный аргумент или пустое значение: ${item}`);
		}

		args[match[1]] = match[2];
	}

	return args;
}

function resolveOptions(argv)
{
	const args = parseArgs(argv);
	const path = nodeModule('node:path');
	const dir = scriptDir();

	return {
		base: path.resolve(args.base ?? path.join(dir, 'dist/air-design-tokens.css')),
		legacy: path.resolve(args.legacy ?? path.join(dir, '../dist/ui.design-tokens.css')),
		overrides: path.resolve(args.overrides ?? path.join(dir, 'src/hc-overrides.json')),
		usage: path.resolve(args.usage ?? path.join(dir, 'src/hc-token-usage.json')),
		out: path.resolve(args.out ?? path.join(dir, 'high-contrast/dist/')),
	};
}

/**
 * The generator's only contact with the outside world: reading an input, naming it in the report
 * and hashing the census. Unit tests replace it to run the generator on an in-memory fixture.
 */
function fileSystemIo()
{
	const fs = nodeModule('node:fs');
	const path = nodeModule('node:path');
	const { createHash } = nodeModule('node:crypto');
	const dir = scriptDir();

	return {
		read: (file) => fs.readFileSync(file, 'utf8'),
		source: (file) => path.relative(dir, file),
		sha256: (text) => createHash('sha256').update(text).digest('hex'),
	};
}

// endregion

// region Colour


/** Maximum reachable contrast on either side of a backdrop, accounting for alpha. */
function reachableAbove(against, under, alpha)
{
	return contrastRatio(effectiveColor({ ...parseColor(HC_BACKGROUND), a: alpha }, under), against);
}

function reachableBelow(against, under, alpha)
{
	return contrastRatio(effectiveColor({ ...parseColor(HC_FOREGROUND), a: alpha }, under), against);
}

/**
 * Choose the scale direction that can meet the threshold. Prefer the colour's current side
 * when both work to minimise change; otherwise the backdrop determines the viable side.
 */
function shiftDirection(rgb, threshold, against, under, alpha)
{
	const above = reachableAbove(against, under, alpha);
	const below = reachableBelow(against, under, alpha);

	if ((above >= threshold) !== (below >= threshold))
	{
		return above >= threshold ? 1 : -1;
	}

	if (above >= threshold)
	{
		// Either direction works: keep the current side to minimise movement.
		return relativeLuminance(rgb) <= relativeLuminance(against) ? -1 : 1;
	}

	// Neither works: if movement is required, choose the side with higher contrast.
	return above >= below ? 1 : -1;
}

function reachable(threshold, against, under, alpha)
{
	return Math.max(reachableAbove(against, under, alpha), reachableBelow(against, under, alpha)) >= threshold;
}

/** Near-white HSL saturation can spike from a one-channel difference; use channel span to detect meaningful chroma. */
const ACHROMATIC_CHROMA = 16;

function isChromatic({ r, g, b })
{
	return Math.max(r, g, b) - Math.min(r, g, b) >= ACHROMATIC_CHROMA;
}

/**
 * Change only lightness while preserving hue and alpha. Measure the visible composite, and
 * cap channel span so nearly grey colours do not become vivid during the search. An extreme
 * is a fallback only when the threshold is unreachable within the scale.
 *
 * @param {object} color Colour with its original alpha.
 * @param {number} threshold
 * @param {object} against Opaque colour used for the threshold.
 * @param {object} [under=against] Backdrop on which the colour is rendered. This differs from
 *   against for a fill measured against the extreme where its content is pinned.
 * @param {boolean} [follow=false] Move toward the best reachable contrast even below the
 *   threshold, only for achromatic content whose fill moved.
 */
function shiftToContrast(color, threshold, against, under = against, follow = false)
{
	const alpha = color.a ?? 1;
	const seen = (rgb) => (alpha >= 1 ? rgb : effectiveColor({ ...rgb, a: alpha }, under));
	const rgb = { r: color.r, g: color.g, b: color.b };

	if (contrastRatio(seen(rgb), against) >= threshold)
	{
		return toHexAlpha(rgb, alpha);
	}

	// With this alpha, neither extreme reaches the threshold. Preserve a chromatic value's
	// hue instead of moving it to an equally inadequate black or white (ADR §8.5).
	// Following a moved fill below the threshold is useful only for achromatic content,
	// which has no hue to lose.
	if (!reachable(threshold, against, under, alpha) && (isChromatic(rgb) || !follow))
	{
		return toHexAlpha(rgb, alpha);
	}

	const direction = shiftDirection(seen(rgb), threshold, against, under, alpha);
	const { h, s, l } = rgbToHsl(rgb);
	const chroma = (1 - Math.abs(2 * l - 1)) * s;

	for (let step = 1; step <= LIGHTNESS_STEPS; step++)
	{
		const lightness = clamp(l + direction * step * LIGHTNESS_STEP, 0, 1);
		const span = 1 - Math.abs(2 * lightness - 1);
		const candidate = hslToRgb({ h, s: span > 0 ? Math.min(s, chroma / span) : s, l: lightness });
		const rounded = {
			r: Math.round(candidate.r),
			g: Math.round(candidate.g),
			b: Math.round(candidate.b),
		};

		if (contrastRatio(seen(rounded), against) >= threshold)
		{
			return toHexAlpha(rounded, alpha);
		}

		if (lightness === 0 || lightness === 1)
		{
			break;
		}
	}

	return toHexAlpha(parseColor(direction < 0 ? HC_FOREGROUND : HC_BACKGROUND), alpha);
}

// endregion

// region Classification and derivation

function segmentsOf(token)
{
	return token
		.replace(/^--ui-color-/, '')
		.replace(/^--ui-/, '')
		.split(/[_-]/)
		.filter((segment) => segment.length > 0);
}

export function classifyRole(token)
{
	const segments = segmentsOf(token);

	if (segments.includes('shadow'))
	{
		return 'bg';
	}

	for (let index = segments.length - 1; index >= 0; index--)
	{
		const role = ROLE_MARKERS.get(segments[index]);
		if (!role)
		{
			continue;
		}

		// In bg-content-primary, content names an area rather than text placed on it.
		if (role === 'text' && segments[index] === 'content' && segments.includes('bg'))
		{
			return 'bg';
		}

		// The rightmost element marker overrides soft in accent-soft-element-* names. The usage
		// census also shows these tokens used equally for ink and fills: they are dual-use tokens.
		if (role === 'bg' && segments[index] === 'soft' && segments.includes('element'))
		{
			continue;
		}

		return role;
	}

	for (let index = segments.length - 1; index >= 0; index--)
	{
		if (STATUS_WORDS.has(segments[index]))
		{
			return 'status';
		}
	}

	for (let index = segments.length - 1; index >= 0; index--)
	{
		if (ACCENT_WORDS.has(segments[index]))
		{
			return 'accent';
		}
	}

	return null;
}

function targetFor(role)
{
	return MARGIN_ROLES.has(role) ? ROLE_THRESHOLDS[role] * CONTRAST_MARGIN : ROLE_THRESHOLDS[role];
}

export function censusRole(entry, threshold = 0.8)
{
	const ink = entry?.ink ?? 0;
	const fill = entry?.fill ?? 0;
	const border = entry?.border ?? 0;
	const total = ink + fill + border;
	if (total === 0)
	{
		return null;
	}

	if (ink / total >= threshold)
	{
		return 'text';
	}
	if (fill / total >= threshold)
	{
		return 'bg';
	}
	if (border / total >= threshold)
	{
		return 'border';
	}

	return 'dual';
}

/** Palette scale families come from the source token names, in legacy and air forms. */
const SCALE_FAMILIES = new Set(['base', 'blue', 'green', 'orange', 'red', 'gray', 'grey']);

// A scale family can have an unnumbered base step and fixed extremes.
const SCALE_STEPS = new Set(['solid', 'default', 'base', 'black-fixed', 'white-fixed']);

const COLOR_PREFIX = '--ui-color-';

/**
 * A scale step's role and permission to move come from actual usage (ADR D3), since its
 * name alone does not say whether it is used for a fill or text.
 * @param {string} token
 * @returns {boolean}
 */
export function isScaleToken(token)
{
	if (!token.startsWith(COLOR_PREFIX))
	{
		return false;
	}

	// The -rgb companion stores the same step as channels for rgba().
	const name = token.slice(COLOR_PREFIX.length).replace(/-rgb$/, '');
	if (name.startsWith('palette-'))
	{
		return true;
	}

	const separator = name.indexOf('-');
	if (separator < 0)
	{
		return false;
	}

	const family = name.slice(0, separator);
	const step = name.slice(separator + 1);

	return SCALE_FAMILIES.has(family) && (/^\d+$/.test(step) || SCALE_STEPS.has(step));
}

function roleOf(token, usage, report)
{
	if (!isScaleToken(token))
	{
		return classifyRole(token);
	}

	const principal = token.endsWith('-rgb') ? token.slice(0, -'-rgb'.length) : token;
	const entry = usage[principal];
	const role = censusRole(entry) ?? 'keep';
	report.scaleRoles[token] = {
		role,
		ink: entry?.ink ?? 0,
		fill: entry?.fill ?? 0,
		border: entry?.border ?? 0,
	};

	return role;
}

function surfaceValue(color)
{
	return toHexAlpha(color, color.a);
}

/**
 * Find a fill value that satisfies both content contrast against its pinned extreme and
 * its own 3:1 edge against the context surface. Search both lightness directions so the
 * nearest acceptable step wins; preserve hue, alpha, and channel-span limits.
 * @returns {string|null} null if no step satisfies both constraints.
 */
function solveFillValue(color, pinned, backdrop, surfaceTarget)
{
	const alpha = color.a ?? 1;
	const against = parseColor(pinned);

	return searchLightness(color, (rgb) => {
		const seen = effectiveColor({ ...rgb, a: alpha }, backdrop);

		return contrastRatio(seen, against) >= FILL_TARGET && contrastRatio(seen, backdrop) >= surfaceTarget;
	});
}

/**
 * Search both lightness directions for the nearest acceptable step without increasing
 * channel span, which would make nearly grey colours vivid.
 * @param {object} color
 * @param {(rgb: object) => boolean} accept
 * @returns {string|null} null if the scale has no acceptable step.
 */
function searchLightness(color, accept)
{
	const alpha = color.a ?? 1;
	const { h, s, l } = rgbToHsl(color);
	const chroma = (1 - Math.abs(2 * l - 1)) * s;

	if (accept(color))
	{
		return toHexAlpha(color, alpha);
	}

	for (let step = 1; step <= LIGHTNESS_STEPS; step++)
	{
		for (const direction of [-1, 1])
		{
			const lightness = clamp(l + direction * step * LIGHTNESS_STEP, 0, 1);
			const span = 1 - Math.abs(2 * lightness - 1);
			const candidate = hslToRgb({ h, s: span > 0 ? Math.min(s, chroma / span) : s, l: lightness });
			const rounded = {
				r: Math.round(candidate.r),
				g: Math.round(candidate.g),
				b: Math.round(candidate.b),
			};

			if (accept(rounded))
			{
				return toHexAlpha(rounded, alpha);
			}
		}
	}

	return null;
}

/** Preserve the fill's original edge contrast if possible; otherwise require at least SURFACE_TARGET. */
function fillValueFor(color, pinned, backdrop)
{
	const baseSurface = contrastRatio(effectiveColor(color, backdrop), backdrop);

	return solveFillValue(color, pinned, backdrop, Math.max(SURFACE_TARGET, baseSurface))
		?? solveFillValue(color, pinned, backdrop, SURFACE_TARGET);
}

/**
 * @param {string} role
 * @param {object} color
 * @param {object} background Opaque context surface or component fill beneath the token.
 * @returns {string}
 */
export function deriveHcValue(role, color, background, follow = false)
{
	// A surface or state tint has no role threshold. Compositing it would erase the tint;
	// component fills are handled by fillValueFor instead.
	if (role === 'bg')
	{
		return surfaceValue(color);
	}

	return shiftToContrast(color, targetFor(role), background, background, follow);
}

/**
 * Value of a raw-name bucket in one context (ADR D1). The anchor is the more contrasting of the two
 * extreme colours of the bucket (every channel at the lower or at the upper bound, alpha at the upper
 * one); the value is the usual derivation from it. The value depends on the name and the backdrop
 * only, so a literal of the bucket that is not in the census yet gets the same value.
 *
 * @param {string} role `text`, `border` or `bg`.
 * @param {{ low: object, high: object }} bounds Extreme colours of the bucket (`rawBucketOf`).
 * @param {object} backdrop Opaque surface of the context.
 * @returns {{ anchor: string, hc: string, reached: boolean }} `reached` tells whether the value holds
 *   the role threshold; `bg` has none, its value is the anchor as is.
 */
export function deriveBucketValue(role, bounds, backdrop)
{
	const alpha = bounds.high.a;
	const seen = (color) => contrastRatio(effectiveColor(color, backdrop), backdrop);
	const [low, high] = [bounds.low, bounds.high].map(({ r, g, b }) => ({ r, g, b, a: alpha }));
	const anchor = seen(high) > seen(low) ? high : low;
	const hc = deriveHcValue(role, anchor, backdrop);

	return {
		anchor: toHexAlpha(anchor, alpha),
		hc,
		reached: role === 'bg' || seen(parseColor(hc)) >= targetFor(role),
	};
}

// endregion

// region Dual-use tokens: usage census

/**
 * A token used both as ink and as a fill (ADR §9.4) has one value for both jobs. Moving it
 * for ink may break white content on its fill, while movement in the other polarity may
 * improve the pair. Preserve every base pair that already passed, on either side of the
 * token. Usage data identifies those pairs more reliably than the token name.
 */

/**
 * Pair constraints for one token in one context. Use the other half's base value here so
 * derivation order cannot affect constraints; later passes check both final values.
 * @param {object} entry Parsed token role and base colour.
 * @param {object} usage Usage census entry.
 * @param {(ref: string) => object|null} colorOf Base colour of a token or literal.
 * @param {object} backdrop Context surface.
 * @returns {Array<{ side: 'fill'|'ink', other: object, name: string, count: number, base: number }>}
 */
function usageConstraints(token, entry, census, backdrop)
{
	if (!USAGE_ROLES.has(entry.role) && !isScaleToken(token))
	{
		return [];
	}

	const usage = usageOf(token, census.usage);
	if (!usage)
	{
		return [];
	}

	return pairConstraints(entry.color, usage, census.colorOf, backdrop);
}

/** Constraints of `color` by the pairs of a census record: a token's or a bucket member's. */
function pairConstraints(color, usage, colorOf, backdrop)
{
	const constraints = [];
	const add = (side, name, count) => {
		const other = colorOf(name);
		if (!other)
		{
			return;
		}

		const base = pairContrast(side, color, other.base, backdrop);

		// A pair already failing in the base is legacy debt, not a constraint on this mode.
		if (base + PAIR_TOLERANCE >= PAIR_FLOOR)
		{
			constraints.push({ side, other: other.current, name, count, base });
		}
	};

	for (const [ink, count] of Object.entries(usage.inkOn))
	{
		add('fill', ink, count);
	}

	for (const [fill, count] of Object.entries(usage.onFill))
	{
		add('ink', fill, count);
	}

	return constraints;
}

/** A -rgb companion inherits its primary token's pairs so both notations stay in sync. */
function usageOf(token, usage)
{
	const own = usage[token];
	const principal = token.endsWith('-rgb') ? usage[token.slice(0, -'-rgb'.length)] : undefined;

	if (own === undefined && principal === undefined)
	{
		return null;
	}

	return {
		ink: (principal?.ink ?? 0) + (own?.ink ?? 0),
		fill: (principal?.fill ?? 0) + (own?.fill ?? 0),
		border: (principal?.border ?? 0) + (own?.border ?? 0),
		inkOn: { ...principal?.inkOn, ...own?.inkOn },
		onFill: { ...principal?.onFill, ...own?.onFill },
	};
}

/** Measure translucent pair members after compositing them on their actual backdrop. */
function pairContrast(side, value, other, backdrop)
{
	const plate = side === 'fill'
		? effectiveColor(value, backdrop)
		: effectiveColor(other, backdrop);
	const content = side === 'fill' ? other : value;

	return contrastRatio(effectiveColor(content, plate), plate);
}

function holdsConstraints(constraints, value, backdrop)
{
	return constraints.every(
		({ side, other }) => pairContrast(side, value, other, backdrop) + PAIR_TOLERANCE >= PAIR_FLOOR,
	);
}

/**
 * First try normal derivation, which may improve both ink and fill. If it breaks a pair,
 * retain the base value and report the conflict (ADR §9.4); a farther compromise step
 * could itself break another pair.
 */
function deriveUsageValue(entry, constraints, backdrop, follow)
{
	const wanted = deriveHcValue(entry.role, entry.color, backdrop, follow);

	if (holdsConstraints(constraints, parseColor(wanted), backdrop))
	{
		return { hc: wanted, held: null };
	}

	const broken = constraints
		.map((item) => ({ ...item, hc: pairContrast(item.side, parseColor(wanted), item.other, backdrop) }))
		.filter((item) => item.hc + PAIR_TOLERANCE < PAIR_FLOOR)
		.sort((first, second) => second.count - first.count)[0]
	;

	return {
		hc: surfaceValue(entry.color),
		held: {
			wanted,
			pair: broken.side === 'fill'
				? `${broken.name} на заливке x${broken.count}: ${broken.base.toFixed(2)} -> ${broken.hc.toFixed(2)}`
				: `на заливке ${broken.name} x${broken.count}: ${broken.base.toFixed(2)} -> ${broken.hc.toFixed(2)}`,
		},
	};
}

// endregion

// region Component fill/content pairs

/**
 * Treat a component fill and its content as one contrast unit. Infer pairs from token names
 * so newly added components inherit the rule: air uses *-bg and *-content, while legacy
 * uses X and on-X. Page surfaces do not form component pairs.
 */

const AIR_CONTENT = /^(--ui-color-.+)-content(?:-.+)?$/;
const LEGACY_CONTENT = /^--ui-color-on-(.+)$/;

function groupOfContent(token)
{
	const air = AIR_CONTENT.exec(token);
	if (air)
	{
		return air[1];
	}

	const legacy = LEGACY_CONTENT.exec(token);

	return legacy ? `--ui-color-${legacy[1]}` : null;
}

function isFillOf(token, group)
{
	return token === group || token === `${group}-bg` || token.startsWith(`${group}-bg-`);
}

/** Choose the fill with the lowest achievable contrast for its content, across all polarities and gradient stops. */
function hardestFill(tokens, values, backdrop)
{
	let hardest = null;

	for (const token of tokens)
	{
		const value = values.get(token);
		// Measure a translucent fill after compositing it on the context surface.
		const effective = effectiveColor(parseColor(value), backdrop);
		const reachable = Math.max(reachableAbove(effective, effective, 1), reachableBelow(effective, effective, 1));

		if (hardest === null || reachable < hardest.reachable)
		{
			hardest = { token, value, effective: toHex(effective), reachable };
		}
	}

	return hardest;
}

/**
 * Find content pinned to a pure white or black extreme. If it cannot meet the threshold
 * against its fill, move the fill instead; recolouring the pinned content would replace it.
 * Without pinned content, leave the fill at its base and adjust content lightness.
 */
function pinnedEscape(bucket, entries, fillEffective)
{
	const background = parseColor(fillEffective);

	for (const token of bucket.contents)
	{
		const entry = entries.get(token);
		const threshold = ROLE_THRESHOLDS[entry.role];
		if (threshold === undefined)
		{
			continue;
		}

		const value = toHex(compositeOverBackground(entry.color, background));
		if (value !== HC_BACKGROUND && value !== HC_FOREGROUND)
		{
			continue;
		}

		if (contrastRatio(parseColor(value), background) < targetFor(entry.role))
		{
			return value;
		}
	}

	return null;
}

/**
 * Derive component fills only when pinned content cannot reach its threshold. Content on
 * other fills moves relative to its own fill, not the page.
 * @param {Map<string, object>} entries Parsed context tokens before HC derivation.
 * @param {Record<string, string>} overrides Designer values, which take precedence.
 * @param {object} backdrop Opaque context surface beneath the fills.
 */
function buildFilledPairs(entries, overrides, backdrop)
{
	const groups = new Map();

	for (const token of entries.keys())
	{
		const group = groupOfContent(token);
		if (group === null)
		{
			continue;
		}

		const bucket = groups.get(group) ?? { fills: [], contents: [] };
		bucket.contents.push(token);
		groups.set(group, bucket);
	}

	for (const [group, bucket] of groups)
	{
		for (const token of entries.keys())
		{
			if (isFillOf(token, group))
			{
				bucket.fills.push(token);
			}
		}
	}

	const values = new Map();
	const backgrounds = new Map();
	const filled = [];

	for (const [group, bucket] of groups)
	{
		if (bucket.fills.length === 0)
		{
			continue;
		}

		filled.push(group);

		// Check pinned content against the original fill before deciding whether the fill must move.
		const untouched = new Map();
		for (const token of bucket.fills)
		{
			const override = overrides[token];
			untouched.set(token, override ? override.toUpperCase() : surfaceValue(entries.get(token).color));
		}

		const hardest = hardestFill(bucket.fills, untouched, backdrop);
		const escape = pinnedEscape(bucket, entries, hardest.effective);

		/**
		 * Usually move the fill away from the extreme where its content is pinned. On a dark page,
		 * white content and a distinct dark fill may be incompatible; then flip achromatic content
		 * to black and move the fill above the surface. Try the original extreme first.
		 */
		let target = escape;
		if (escape !== null && fillValueFor(entries.get(hardest.token).color, escape, backdrop) === null)
		{
			target = escape === HC_BACKGROUND ? HC_FOREGROUND : HC_BACKGROUND;
		}

		for (const token of bucket.fills)
		{
			const override = overrides[token];
			const solved = target === null ? null : fillValueFor(entries.get(token).color, target, backdrop);

			// If neither extreme works, keep the base fill and report the unreachable pair (ADR §8.5).
			const value = override ? override.toUpperCase() : (solved ?? untouched.get(token));

			values.set(token, value);
		}

		// Keep the original fill to compare the pair before and after derivation.
		const weakest = hardestFill(bucket.fills, values, backdrop);
		weakest.baseEffective = toHex(effectiveColor(entries.get(weakest.token).color, backdrop));

		for (const token of bucket.contents)
		{
			backgrounds.set(token, weakest);
		}
	}

	return { values, backgrounds, groups: filled.sort() };
}

// endregion

// region Input parsing

function readBlocks(css, file)
{
	const blocks = new Map();
	const root = postcss.parse(css, { from: file });

	root.walkRules((rule) => {
		const selector = rule.selector.replaceAll(/\s+/g, ' ').trim();
		const declarations = blocks.get(selector) ?? new Map();

		rule.walkDecls((declaration) => {
			if (declaration.prop.startsWith('--'))
			{
				declarations.set(declaration.prop, declaration.value.trim());
			}
		});

		if (declarations.size > 0)
		{
			blocks.set(selector, declarations);
		}
	});

	return blocks;
}

function resolveValue(value, scopes)
{
	let current = value;

	for (let guard = 0; guard < 32; guard++)
	{
		const reference = current.match(/^var\(\s*(--[\w-]+)\s*\)$/);
		if (!reference)
		{
			return current;
		}

		const next = scopes
			.map((scope) => scope.get(reference[1]))
			.find((candidate) => candidate !== undefined);

		if (next === undefined)
		{
			return null;
		}

		current = next;
	}

	return null;
}

// endregion

/** Parse token value, colour, and role before deriving HC values; component fills must be found first. */
function readEntry(token, rawValue, context, scopes, report, usage)
{
	const value = resolveValue(rawValue, scopes);
	const color = parseColor(value);

	if (!color)
	{
		// An unsupported colour notation is a generator error. Explicit non-colour keywords
		// remain allowed; do not silently classify an unparsed colour as a non-colour.
		if (isColorKeyword(value))
		{
			report.colorKeywordTokens.push({ token, value: String(value).trim().toLowerCase(), context });
		}
		else if (looksLikeColor(value))
		{
			report.unreadableColorTokens.push({ token, value, context });
		}
		else
		{
			report.nonColorTokens.push(token);
		}

		return null;
	}

	const role = roleOf(token, usage, report);
	if (!role)
	{
		report.unclassified.push({ token, value, context });

		return null;
	}

	return { role, base: value, color, context, triple: color.triple === true };
}

/**
 * Derive one token in its context. Overrides take precedence even for fills. Publish both
 * current and base backdrops so later checks can detect a contrast regression when a fill moves.
 */
function deriveEntry(token, entry, overrides, pairs, backdrop, census)
{
	const override = overrides[token];
	const fill = pairs.values.get(token);
	const pair = pairs.backgrounds.get(token);
	const background = pair ? parseColor(pair.effective) : backdrop;

	let hc = null;
	let held = null;
	if (override)
	{
		hc = override.toUpperCase();
	}
	else if (entry.role === 'keep')
	{
		hc = surfaceValue(entry.color);
	}
	else if (fill !== undefined)
	{
		hc = fill;
	}
	else
	{
		// If a fill moved, its content may follow toward better contrast even when the threshold remains unreachable.
		const follow = pair !== undefined && pair.effective !== pair.baseEffective;

		// Named fill pairs already constrain their content (ADR §8.6); usage constraints cover unnamed pairs.
		const constraints = pair === undefined
			? usageConstraints(token, entry, census, background)
			: [];

		if (constraints.length === 0)
		{
			hc = deriveHcValue(entry.role, entry.color, background, follow);
		}
		else
		{
			census.constrained.add(token);

			// A held token stays at base in later passes to prevent oscillation as neighbours become held.
			const standing = census.held.get(`${entry.context}|${token}`);
			if (standing)
			{
				hc = surfaceValue(entry.color);
			}
			else
			{
				({ hc, held } = deriveUsageValue(entry, constraints, background, follow));
			}
		}
	}

	if (held !== null)
	{
		census.held.set(`${entry.context}|${token}`, { token, context: entry.context, base: entry.base, ...held });
	}

	return {
		base: entry.base,
		hc,
		backdrop: toHex(background),
		baseBackdrop: toHex(pair ? parseColor(pair.baseEffective) : backdrop),
		...(pair === undefined ? {} : { background: pair.token }),
	};
}

function renderCss(contexts)
{
	const declaration = (token, entry, triples) => {
		const value = triples.has(token) ? toTriple(parseColor(entry.hc)) : entry.hc;

		return `\t${token}: ${value};`;
	};

	const lines = [
		'/**',
		' * Do not edit directly',
		' * Generated by ui/install/js/ui/design-tokens/air/hc-tokens-converter.js',
		' */',
	];

	for (const [context, output] of contexts)
	{
		lines.push('', `${CONTEXT_OUTPUT_SELECTORS.get(context).join(',\n')} {`);
		for (const token of output.tokens)
		{
			lines.push(declaration(token, output.values.get(token), output.triples));
		}

		if (output.legacyTokens.length > 0)
		{
			lines.push('');
			for (const token of output.legacyTokens)
			{
				lines.push(declaration(token, output.values.get(token), output.triples));
			}
		}

		lines.push('}');
	}

	lines.push('');

	return lines.join('\n');
}

function contextBackdrop(context, block, scopes)
{
	const raw = resolveValue(block.get(PAGE_TOKEN) ?? '', scopes);
	const color = parseColor(raw);

	if (!color)
	{
		throw new Error(`В контексте «${context}» нет разбираемого значения ${PAGE_TOKEN}`);
	}

	if (color.a < 1)
	{
		throw new Error(`Поверхность контекста «${context}» должна быть непрозрачной`);
	}

	return color;
}

/**
 * Resolve the other half of a pair from an air token, legacy token, or literal. Return its
 * base colour for baseline contrast and its current colour for the pass constraint.
 */
function pairColorLookup(context, previous, ...scopes)
{
	return (reference) => {
		if (!reference.startsWith(COLOR_PREFIX))
		{
			const literal = parseColor(reference);

			return literal === null ? null : { base: literal, current: literal };
		}

		for (const scope of scopes)
		{
			const entry = scope.get(reference);
			if (entry)
			{
				const rendered = previous.get(`${context}|${reference}`);

				return { base: entry.color, current: rendered ? parseColor(rendered) : entry.color };
			}
		}

		return null;
	};
}

function renderedValues(contexts)
{
	const values = new Map();

	for (const [context, output] of contexts)
	{
		for (const [token, value] of output.values)
		{
			values.set(`${context}|${token}`, value.hc);
		}
	}

	return values;
}

// An -rgb companion must mirror its primary step, including a held decision.
function alignRgbCompanions(values, census, context)
{
	for (const [token, value] of values)
	{
		if (!token.endsWith('-rgb'))
		{
			continue;
		}

		const principal = values.get(token.slice(0, -'-rgb'.length));
		if (principal)
		{
			value.hc = principal.hc;
			const principalHeld = census.held.get(`${context}|${token.slice(0, -'-rgb'.length)}`);
			if (principalHeld)
			{
				census.held.set(`${context}|${token}`, { ...principalHeld, token, base: value.base });
			}
			else
			{
				census.held.delete(`${context}|${token}`);
			}
		}
	}
}

function deriveContext(context, block, rootBlock, overrides, report, census, legacyColors)
{
	const backdrop = contextBackdrop(context, block, [block, rootBlock]);

	const parsed = new Map();
	const tokens = [];
	const triples = new Set();
	for (const [token, rawValue] of block)
	{
		const entry = readEntry(token, rawValue, context, [block, rootBlock], report, census.usage);
		if (entry)
		{
			parsed.set(token, entry);
			tokens.push(token);
			if (entry.triple)
			{
				triples.add(token);
			}
		}
	}

	const pairs = buildFilledPairs(parsed, overrides, backdrop);
	const scope = {
		...census,
		colorOf: pairColorLookup(context, census.previous, parsed, legacyColors),
	};

	const values = new Map();
	for (const [token, entry] of parsed)
	{
		values.set(token, deriveEntry(token, entry, overrides, pairs, backdrop, scope));
	}
	alignRgbCompanions(values, census, context);

	return {
		context,
		backdrop: toHex(backdrop),
		tokens,
		triples,
		legacyTokens: [],
		values,
		pairs,
		colors: parsed,
	};
}

// Legacy tokens have one base value, but derive separately for light and dark content surfaces.
function deriveLegacy(contexts, legacyBlock, overrides, report, census, legacyColors)
{
	for (const [context, output] of contexts)
	{
		const parsed = new Map();
		for (const [token, rawValue] of legacyBlock)
		{
			if (output.values.has(token))
			{
				continue;
			}

			const entry = readEntry(token, rawValue, context, [legacyBlock], report, census.usage);
			if (entry)
			{
				parsed.set(token, entry);
				output.legacyTokens.push(token);
				if (entry.triple)
				{
					output.triples.add(token);
				}
			}
		}

		const backdrop = parseColor(output.backdrop);
		const pairs = buildFilledPairs(parsed, overrides, backdrop);
		const scope = {
			...census,
			colorOf: pairColorLookup(context, census.previous, parsed, output.colors, legacyColors),
		};

		for (const [token, entry] of parsed)
		{
			output.values.set(token, deriveEntry(token, entry, overrides, pairs, backdrop, scope));
		}
		alignRgbCompanions(output.values, census, context);

		output.legacyPairs = pairs;
	}
}

/**
 * Raw-name buckets take part in the same passes of pair constraints as tokens. The other side of a
 * member's pair is a token with its value from the previous pass or the exact colour of a literal.
 */
function deriveRaw(contexts, buckets, census, legacyColors)
{
	for (const [context, output] of contexts)
	{
		const backdrop = parseColor(output.backdrop);
		const colorOf = pairColorLookup(context, census.previous, output.colors, legacyColors);
		const values = new Map();
		for (const [name, bucket] of buckets)
		{
			values.set(name, deriveBucket(name, bucket, context, backdrop, colorOf, census.held));
		}

		output.rawValues = values;
	}
}

/**
 * Decision on one bucket in one context (ADR D1): `unchanged` when every member holds the role
 * threshold, otherwise `moved` with one value for all members, or `held` with a reason when the
 * threshold is unreachable or the value breaks a pair some member read in the base. There is no
 * compromise step, and a held bucket stands in the following passes, like a held token.
 */
function deriveBucket(name, bucket, context, backdrop, colorOf, held)
{
	const decision = (status, hc, reason) => ({ status, hc, backdrop: toHex(backdrop), reason });
	const threshold = targetFor(bucket.role);
	if (
		bucket.role === 'bg'
		|| bucket.members.every(({ color }) => contrastRatio(effectiveColor(color, backdrop), backdrop) >= threshold)
	)
	{
		return decision('unchanged', null, null);
	}

	const key = `${context}|${name}`;
	const standing = held.get(key);
	if (standing)
	{
		return decision('held', null, standing.reason);
	}

	const { hc, reached } = deriveBucketValue(bucket.role, bucket.bounds, backdrop);
	const wanted = hc.toLowerCase();
	let reason = reached ? null : { kind: 'unreachable', wanted };
	if (reached)
	{
		const value = parseColor(hc);
		const broken = bucket.members
			.flatMap(({ hex, color, usage }) => pairConstraints(color, usage, colorOf, backdrop)
				.map((item) => ({ ...item, member: hex, hc: pairContrast(item.side, value, item.other, backdrop) })))
			.filter((item) => item.hc + PAIR_TOLERANCE < PAIR_FLOOR)
			.sort((first, second) => second.count - first.count)[0]
		;
		if (broken)
		{
			const [ink, fill] = broken.side === 'fill' ? [broken.name, broken.member] : [broken.member, broken.name];
			const ratios = `${broken.base.toFixed(2)} -> ${broken.hc.toFixed(2)}`;
			reason = { kind: 'pair', wanted, pair: `${ink} на заливке ${fill} x${broken.count}: ${ratios}` };
		}
	}

	if (reason === null)
	{
		return decision('moved', wanted, null);
	}

	held.set(key, { token: name, context, reason });

	return decision('held', null, reason);
}

/** Declarations of a member in the role of its bucket: gradient stops are backgrounds too (ADR D2). */
function memberUses(role, usage)
{
	if (role === 'bg')
	{
		return usage.fill + usage.image;
	}

	return role === 'text' ? usage.ink : usage.border;
}

function memberPairs(usage)
{
	const pairs = { ...usage.inkOn };
	for (const [other, count] of Object.entries(usage.onFill))
	{
		pairs[other] = (pairs[other] ?? 0) + count;
	}

	return pairs;
}

/**
 * Every emitted bucket is declared in both blocks: the value where it moved, `initial` where it did
 * not, so that a light container inside a dark one does not inherit the value of the other polarity
 * and its consumers draw their own fallback.
 */
function renderRawCss(names)
{
	const lines = [
		'/**',
		' * Do not edit directly',
		' * Generated by ui/install/js/ui/design-tokens/air/hc-tokens-converter.js',
		' */',
	];
	const emitted = Object.entries(names).filter(([, entry]) => entry.emitted);

	for (const [context, selectors] of CONTEXT_OUTPUT_SELECTORS)
	{
		lines.push('', `${selectors.join(',\n')} {`);
		for (const [name, entry] of emitted)
		{
			lines.push(`\t${name}: ${entry.contexts[context].hc ?? 'initial'};`);
		}
		lines.push('}');
	}

	lines.push('');

	return lines.join('\n');
}

/** Whether the colour lies within the bounds of a bucket, alpha compared in bytes. */
function insideBucket(color, { low, high })
{
	const byte = (alpha) => Math.round(alpha * 255);

	return ['r', 'g', 'b'].every((channel) => color[channel] >= low[channel] && color[channel] <= high[channel])
		&& byte(color.a) >= byte(low.a)
		&& byte(color.a) <= byte(high.a)
	;
}

/**
 * Raw section of the census as buckets: every member is checked to lie within its bucket, so each
 * literal of the census is a member of exactly one catalog entry. Bounds rather than the name rule
 * decide: a literal whose alpha rounds to the zero byte still belongs to the lowest alpha bucket.
 */
function readBuckets(raw)
{
	const buckets = new Map();
	for (const [name, entry] of Object.entries(raw))
	{
		const bounds = rawBucketOf(name);
		if (bounds?.role !== entry.role)
		{
			throw new Error(`В переписи не корзина чеканного имени: ${name}`);
		}

		const members = Object.entries(entry.members).map(([hex, usage]) => {
			const color = parseColor(hex);
			if (color === null || !insideBucket(color, bounds))
			{
				throw new Error(`Участник ${hex} не из корзины ${name}`);
			}

			return { hex, color, usage };
		});
		buckets.set(name, { role: entry.role, bounds, members });
	}

	return buckets;
}

/**
 * @param {object} options Input paths (`resolveOptions`) and optional `io` (`fileSystemIo`).
 */
export function generate(options)
{
	const io = options.io ?? fileSystemIo();
	const baseBlocks = readBlocks(io.read(options.base), options.base);
	const legacyBlocks = readBlocks(io.read(options.legacy), options.legacy);
	const overrides = JSON.parse(io.read(options.overrides));
	const censusText = io.read(options.usage);
	const census = JSON.parse(censusText);

	const contextBlocks = new Map();
	for (const [selector, context] of CONTEXT_SELECTORS)
	{
		const block = baseBlocks.get(selector);
		if (!block)
		{
			throw new Error(`В ${options.base} нет контекстного блока «${selector}»`);
		}

		if (context.startsWith('content-'))
		{
			contextBlocks.set(context, block);
		}
	}
	for (const [edge, content] of [['edge-light', 'content-light'], ['edge-dark', 'content-dark']])
	{
		const edgeBlock = baseBlocks.get([...CONTEXT_SELECTORS].find(([, name]) => name === edge)[0]);
		const missing = [...edgeBlock.keys()].filter((token) => !contextBlocks.get(content).has(token));
		if (missing.length > 0)
		{
			throw new Error(`В ${edge} есть имена без ${content}: ${missing.join(', ')}`);
		}
	}

	const rootBlock = baseBlocks.get(':root') ?? new Map();
	const legacyBlock = legacyBlocks.get(':root') ?? new Map();
	const buckets = readBuckets(census.raw ?? {});
	const allUsage = census.tokens;

	const makeReport = () => ({
		base: io.source(options.base),
		legacy: io.source(options.legacy),
		defaultContext: DEFAULT_CONTEXT,
		contextTokenCount: contextBlocks.get(DEFAULT_CONTEXT).size,
		contextTokens: [...contextBlocks.get(DEFAULT_CONTEXT).keys()],
		legacyTokenCount: legacyBlock.size,
		paletteTokenCount: 0,
		contexts: [],
		unclassified: [],
		nonColorTokens: [],
		colorKeywordTokens: [],
		unreadableColorTokens: [],
		mutedTokens: [],
		scaleRoles: {},
		filledGroups: [],
		filledPairCount: 0,
		usage: {
			source: io.source(options.usage),
			generatedBy: census.generatedBy,
			scannedFiles: census.scannedFiles,
			tokenCount: census.tokenCount,
			pairCount: Object.values(census.tokens)
				.reduce((total, entry) => total + Object.keys(entry.inkOn).length, 0),
			passes: 0,
			constrainedTokens: [],
			held: [],
		},
		raw: {
			buckets: buckets.size,
			members: [...buckets.values()].reduce((total, bucket) => total + bucket.members.length, 0),
			emitted: 0,
			held: [],
		},
	});

	const legacyColors = new Map();
	for (const [token, rawValue] of legacyBlock)
	{
		const color = parseColor(resolveValue(rawValue, [legacyBlock]));
		if (color)
		{
			legacyColors.set(token, { color });
		}
	}

	/**
	 * Check pairs against values the mode will actually render: both members may move. Repeat
	 * derivation using previous-pass values and hold tokens whose constraints conflict. The held
	 * set only grows, so the pass limit guards against an unexpected failure to converge.
	 */
	const held = new Map();
	const constrained = new Set();
	let report = null;
	let contexts = null;
	let previous = new Map();

	for (let pass = 1; pass <= USAGE_PASS_LIMIT; pass++)
	{
		const before = held.size;
		report = makeReport();
		report.usage.passes = pass;
		constrained.clear();
		contexts = new Map();

		const census7 = { usage: allUsage, held, constrained, previous };
		for (const [context, block] of contextBlocks)
		{
			contexts.set(
				context,
				deriveContext(context, block, rootBlock, overrides, report, census7, legacyColors),
			);
		}

		deriveLegacy(contexts, legacyBlock, overrides, report, census7, legacyColors);
		deriveRaw(contexts, buckets, census7, legacyColors);

		if (held.size === before && pass > 1)
		{
			break;
		}

		if (pass === USAGE_PASS_LIMIT)
		{
			throw new Error(`Удержания пар не сошлись за ${USAGE_PASS_LIMIT} проходов`);
		}

		previous = renderedValues(contexts);
	}

	const base = contexts.get(DEFAULT_CONTEXT);

	report.usage.held = [...held.values()].sort((first, second) => (
		first.token === second.token
			? first.context.localeCompare(second.context)
			: first.token.localeCompare(second.token)
	));
	report.usage.constrainedTokens = [...constrained].sort();
	report.usage.held = report.usage.held.filter((item) => !item.token.startsWith('--ui-color-raw-'));

	report.filledGroups = [...base.pairs.groups, ...base.legacyPairs.groups].sort();
	report.filledPairCount = base.pairs.backgrounds.size + base.legacyPairs.backgrounds.size;

	const roles = new Map();
	for (const [context, output] of contexts)
	{
		for (const token of [...output.tokens, ...output.legacyTokens])
		{
			if (!roles.has(token))
			{
				roles.set(token, roleOf(token, allUsage, report));
			}
		}

		report.contexts.push({
			name: context,
			selectors: CONTEXT_OUTPUT_SELECTORS.get(context),
			backdrop: output.backdrop,
			tokenCount: output.tokens.length,
			filledGroupCount: output.pairs.groups.length,
			filledPairCount: output.pairs.backgrounds.size,
		});
	}

	report.unclassified = dedupeBy(report.unclassified, (item) => item.token);
	report.nonColorTokens = [...new Set(report.nonColorTokens)];
	report.colorKeywordTokens = dedupeBy(report.colorKeywordTokens, (item) => item.token);
	report.unreadableColorTokens = dedupeBy(report.unreadableColorTokens, (item) => item.token);

	// Reject all unsupported colour notations before writing dist; report every occurrence together.
	if (report.unreadableColorTokens.length > 0)
	{
		const named = report.unreadableColorTokens.map((item) => `${item.token}: ${item.value}`).join(', ');

		throw new Error(`Генератор не умеет читать запись цвета: ${named}`);
	}

	// Top-level palette fields mirror the default context for readers without context support.
	const publicPalette = {};
	for (const token of roles.keys())
	{
		const perContext = {};
		for (const [context, output] of contexts)
		{
			const value = output.values.get(token);
			if (value !== undefined)
			{
				perContext[context] = value;
			}
		}

		const fallback = base.values.get(token);
		if (fallback !== undefined && perContext[DEFAULT_CONTEXT] === undefined)
		{
			perContext[DEFAULT_CONTEXT] = fallback;
		}

		const preview = perContext[DEFAULT_CONTEXT];
		if (preview === undefined)
		{
			throw new Error(`Токена ${token} нет в контексте «${DEFAULT_CONTEXT}» для полей верхнего уровня`);
		}

		publicPalette[token] = {
			role: roles.get(token),
			base: preview.base,
			hc: preview.hc,
			context: DEFAULT_CONTEXT,
			source: overrides[token] ? 'override' : 'derived',
			...(preview.background === undefined ? {} : { background: preview.background }),
			contexts: perContext,
		};
	}

	const unknownOverrides = Object.keys(overrides).filter((token) => !publicPalette[token]);
	if (unknownOverrides.length > 0)
	{
		const unknown = unknownOverrides.join(', ');

		throw new Error(`В ${options.overrides} есть правки для несуществующих токенов: ${unknown}`);
	}

	report.paletteTokenCount = Object.keys(publicPalette).length;
	const rawPalette = {
		version: 3,
		census: {
			sha256: io.sha256(censusText),
			exclusionsRevision: census.exclusions.revision,
		},
		aliases: { 'edge-light': 'content-light', 'edge-dark': 'content-dark' },
		names: {},
	};
	for (const [name, bucket] of buckets)
	{
		const perContext = {};
		for (const [context, output] of contexts)
		{
			perContext[context] = output.rawValues.get(name);
			if (perContext[context].status === 'held')
			{
				const { kind, wanted, pair = null } = perContext[context].reason;
				report.raw.held.push({ name, context, kind, wanted, pair });
			}
		}

		rawPalette.names[name] = {
			role: bucket.role,
			emitted: Object.values(perContext).some((value) => value.status === 'moved'),
			members: Object.fromEntries(bucket.members.map(({ hex, usage }) => [
				hex, { uses: memberUses(bucket.role, usage), pairs: memberPairs(usage) },
			])),
			contexts: perContext,
		};
	}
	report.raw.emitted = Object.values(rawPalette.names).filter((entry) => entry.emitted).length;

	const css = renderCss(contexts);
	const rawCss = renderRawCss(rawPalette.names);

	return { palette: publicPalette, report, css, rawPalette, rawCss };
}

/** Files of the output directory exactly as the generator writes them; the catalog keeps a line per bucket. */
export function renderOutputs({ palette, report, css, rawPalette, rawCss })
{
	const { names, ...metadata } = rawPalette;
	const rawJson = `${JSON.stringify(metadata, null, '\t').slice(0, -2)},\n\t"names": {\n${Object.entries(names)
		.map(([name, entry]) => `\t\t${JSON.stringify(name)}: ${JSON.stringify(entry)}`)
		.join(',\n')}\n\t}\n}\n`;

	return {
		'hc-palette.json': `${JSON.stringify(palette, null, '\t')}\n`,
		'hc-unclassified.json': `${JSON.stringify(report, null, '\t')}\n`,
		'high-contrast-tokens.css': css,
		'hc-raw-palette.json': rawJson,
		'high-contrast-raw.css': rawCss,
	};
}

function dedupeBy(items, key)
{
	const seen = new Set();

	return items.filter((item) => {
		const value = key(item);
		if (seen.has(value))
		{
			return false;
		}

		seen.add(value);

		return true;
	});
}

function main(argv)
{
	const fs = nodeModule('node:fs');
	const path = nodeModule('node:path');
	const { gzipSync } = nodeModule('node:zlib');
	const { stdout } = globalThis.process;
	const options = resolveOptions(argv);
	const result = generate(options);
	const { report, rawCss } = result;

	fs.mkdirSync(options.out, { recursive: true });
	for (const [file, content] of Object.entries(renderOutputs(result)))
	{
		fs.writeFileSync(path.join(options.out, file), content);
	}

	const held = report.contexts
		.map(({ name }) => [name, report.raw.held.filter((item) => item.context === name).length].join(' '))
		.join(', ');
	stdout.write(
		`hc-tokens-converter: токенов в палитре ${report.paletteTokenCount}`
		+ `, контекстных ${report.contextTokenCount}`
		+ `, не цвет ${report.nonColorTokens.length}`
		+ `, ключевых слов ${report.colorKeywordTokens.length}`
		+ `, без роли ${report.unclassified.length}`
		+ `, залитых групп ${report.filledGroups.length} на ${report.filledPairCount} токенов\n`,
	);
	stdout.write(
		`hc-tokens-converter: корзин ${report.raw.buckets}, участников ${report.raw.members}`
		+ `, выпущено ${report.raw.emitted}`
		+ `, удержано ${held}`
		+ `, raw CSS ${Buffer.byteLength(rawCss)} Б, gzip ${gzipSync(rawCss).length} Б\n`,
	);

	for (const context of report.contexts)
	{
		stdout.write(
			`hc-tokens-converter: ${context.name} — подложка ${context.backdrop}`
			+ `, токенов ${context.tokenCount}`
			+ `, залитых пар ${context.filledPairCount}\n`,
		);
	}

	if (report.unclassified.length > 0)
	{
		stdout.write(
			`hc-tokens-converter: без роли остались ${report.unclassified.map((item) => item.token).join(', ')}\n`,
		);
	}
}

const cliEntry = globalThis.process?.argv?.[1];
if (cliEntry && nodeModule('node:path').resolve(cliEntry) === nodeModule('node:url').fileURLToPath(import.meta.url))
{
	main(globalThis.process.argv.slice(2));
}

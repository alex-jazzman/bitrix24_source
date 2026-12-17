// Strictness levels. Display order matches this list. `Exact` is literal,
// character-for-character comparison; `Normalized` is the level that used to be named `exact`
// (case, "ё"/"е", punctuation and spacing ignored) — renamed 2026-08-20 so the name stops
// promising a literal match it never performed.
export const Strictness = Object.freeze({
	Exact: 'exact',
	Normalized: 'normalized',
	Partial: 'partial',
	Typo: 'typo',
});

export type StrictnessValue = typeof Strictness[keyof typeof Strictness];

export const StrictnessOrder: readonly StrictnessValue[] = Object.freeze([
	Strictness.Exact,
	Strictness.Normalized,
	Strictness.Partial,
	Strictness.Typo,
]);

// A literal `exact` default would silently narrow the result of an already working tool — the
// default stays the forgiving, formatting-insensitive level.
export const DefaultStrictness: StrictnessValue = Strictness.Normalized;

// The phrase naming each level and the phrase holding its catch example: one dictionary per
// phrase kind, keyed by the same wire value.
export const StrictnessTitleLangKey: Readonly<Record<StrictnessValue, string>> = Object.freeze({
	[Strictness.Exact]: 'CRM_DUPLICATE_SEARCH_STRICTNESS_EXACT',
	[Strictness.Normalized]: 'CRM_DUPLICATE_SEARCH_STRICTNESS_NORMALIZED',
	[Strictness.Partial]: 'CRM_DUPLICATE_SEARCH_STRICTNESS_PARTIAL',
	[Strictness.Typo]: 'CRM_DUPLICATE_SEARCH_STRICTNESS_TYPO',
});

export const StrictnessExampleLangKey: Readonly<Record<StrictnessValue, string>> = Object.freeze({
	[Strictness.Exact]: 'CRM_DUPLICATE_SEARCH_STRICTNESS_EXACT_EXAMPLE',
	[Strictness.Normalized]: 'CRM_DUPLICATE_SEARCH_STRICTNESS_NORMALIZED_EXAMPLE',
	[Strictness.Partial]: 'CRM_DUPLICATE_SEARCH_STRICTNESS_PARTIAL_EXAMPLE',
	[Strictness.Typo]: 'CRM_DUPLICATE_SEARCH_STRICTNESS_TYPO_EXAMPLE',
});

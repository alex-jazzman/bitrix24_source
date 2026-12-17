import { Loc } from 'main.core';

type Replacements = { [placeholder: string]: string };

/**
 * A phrase of the panel, or an empty string where the phrase has not arrived: a key translated later
 * than the code answers `null` on a portal of another language, and an element without a caption is
 * not drawn at all rather than drawn empty.
 */
export function phrase(code: string, replacements: Replacements = {}): string
{
	return Loc.getMessage(code, replacements) ?? '';
}

/** The same for a phrase that counts: the form of the plural is the one of the language of the portal. */
export function pluralPhrase(code: string, value: number, replacements: Replacements = {}): string
{
	return Loc.getMessagePlural(code, value, replacements) ?? '';
}

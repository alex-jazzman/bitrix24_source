import { Loc, Type } from 'main.core';

/**
 * Placeholders of a phrase are replaced in one pass: the template is scanned once, and a value put
 * in is never scanned again. `Loc.getMessage` with replacements runs one case-insensitive replace
 * per key in turn, so a title holding `#TO#` or `#to#` would be rewritten by the next key - here it
 * stays as the user typed it.
 *
 * The keys of `values` are placeholder names without the hashes: `{ TITLE: 'Message' }` fills
 * `#TITLE#`. A placeholder the dictionary does not know stays in the text as it is.
 */
const PLACEHOLDER = /#([A-Z_]+)#/g;

export function formatPhrase(template: ?string, values: { [string]: string } = {}): string
{
	if (!Type.isStringFilled(template))
	{
		return '';
	}

	return template.replaceAll(PLACEHOLDER, (placeholder: string, name: string): string => {
		return Object.hasOwn(values, name) ? String(values[name]) : placeholder;
	});
}

/**
 * The plural form is picked by `Loc.getMessagePlural` with no replacements of its own, and the
 * chosen template goes through the same single pass as any other phrase.
 */
export function formatPluralPhrase(id: string, count: number, values: { [string]: string } = {}): string
{
	return formatPhrase(Loc.getMessagePlural(id, count), values);
}

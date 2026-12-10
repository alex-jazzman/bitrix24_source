// Character classes the Markdown rules read around a delimiter.

// A non-ASCII letter or digit = \p{L}∪\p{N}. The web runtime supports Unicode property escapes, so
// we use them directly (no bundle-heavy range table). The mobile copy bakes the equivalent ranges
// instead, because the Android runtime has no property escapes — that table belongs to the mobile
// bundle only, not this web one.
const NON_ASCII_LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

// `char` is one code point (one or two UTF-16 units), as returned by codePointEndingAt/StartingAt.
// ASCII is decided by cheap code ranges; an empty string is not a letter or digit.
export function isLetterOrDigit(char: string): boolean
{
	if (!char)
	{
		return false;
	}

	const code = char.codePointAt(0);

	if (code < 0x80)
	{
		return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
	}

	return NON_ASCII_LETTER_OR_DIGIT.test(char);
}

// A decimal digit of any script = \p{Nd} (0-9, Eastern Arabic, Devanagari, fullwidth, ...). Numbers
// that are not decimal digits (², ½, ①, Ⅻ) are letters or digits but not decimal digits.
const NON_ASCII_DECIMAL_DIGIT = /\p{Nd}/u;

// `char` is one code point, as for isLetterOrDigit; an empty string is not a decimal digit.
export function isDecimalDigit(char: string): boolean
{
	if (!char)
	{
		return false;
	}

	const code = char.codePointAt(0);

	if (code < 0x80)
	{
		return code >= 48 && code <= 57;
	}

	return NON_ASCII_DECIMAL_DIGIT.test(char);
}

// A neighbour glyph may be an astral character (a UTF-16 surrogate pair), so classify the whole code
// point rather than a lone surrogate half — otherwise a math-bold letter like 𝐀 (a letter) would be
// read as a lone surrogate and mistaken for a symbol. These return the full code point at a boundary.
export function codePointEndingAt(source: string, index: number): string
{
	const low = source.charCodeAt(index);
	if (low >= 0xDC00 && low <= 0xDFFF && index - 1 >= 0)
	{
		const high = source.charCodeAt(index - 1);
		if (high >= 0xD800 && high <= 0xDBFF)
		{
			return source.slice(index - 1, index + 1);
		}
	}

	return source[index] ?? '';
}

export function codePointStartingAt(source: string, index: number): string
{
	const high = source.charCodeAt(index);
	if (high >= 0xD800 && high <= 0xDBFF)
	{
		const low = source.charCodeAt(index + 1);
		if (low >= 0xDC00 && low <= 0xDFFF)
		{
			return source.slice(index, index + 2);
		}
	}

	return source[index] ?? '';
}

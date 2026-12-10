/**
 * @module im/messenger/lib/parser/markdown/utils/asterisk-italic-scanner
 */
jn.define('im/messenger/lib/parser/markdown/utils/asterisk-italic-scanner', (require, exports, module) => {
	// Italic through a single asterisk: *text* -> [i]text[/i], found in linear time.
	//
	// The boundary is normative, not a local implementation choice: this file is a verbatim port of the
	// web parser (im.v2.lib.parser, markdown/utils/asterisk-italic-scanner.js), so a divergence is a
	// parity defect. In words, for the asterisks the caller lets delimit (`canDelimit`; any other
	// asterisk is an ordinary character):
	// - an opening asterisk is a delimiter followed by a non-whitespace non-delimiter;
	// - a closing asterisk is a delimiter preceded by a non-whitespace non-delimiter;
	// - a pair never crosses a line terminator (\n, \r, U+2028, U+2029);
	// - from an opener the longer pair is tried first: the nearest closer from i+3 on, then the short
	//   *x*; hence adjacent short pairs glue, a*b*c*d*e -> a[i]b*c[/i]d*e;
	// - after a pair the search resumes behind its closer.
	// Formally it is text.replaceAll(/\*([^\s*](?:.*?[^\s*])?)\*/g, '[i]$1[/i]') with the non-delimiting
	// asterisks read as ordinary characters, per UTF-16 unit like that regex without the u flag. The
	// regex itself is quadratic on openers without a pair, hence this scanner.
	// The differential tests of the accio suite immobile-markdown-digit-asterisk are checked, this comment
	// is not, so they win on any disagreement.
	//
	// No requires on purpose: the module is the web file as is.

	const ASTERISK = '*';

	// The same as /\s/ on one UTF-16 unit.
	function isRegexWhitespace(code)
	{
		return (code >= 9 && code <= 13)
			|| code === 32
			|| code === 0xA0
			|| code === 0x1680
			|| (code >= 0x2000 && code <= 0x200A)
			|| code === 0x2028
			|| code === 0x2029
			|| code === 0x202F
			|| code === 0x205F
			|| code === 0x3000
			|| code === 0xFEFF;
	}

	// What `.` of a regex without the s flag does not cross.
	function isLineTerminator(code)
	{
		return code === 10 || code === 13 || code === 0x2028 || code === 0x2029;
	}

	// The scanner reads UTF-16 units like the regex; codePointAt keeps that result, because an astral
	// code point is neither whitespace nor a line terminator, just as its high surrogate is not.
	function codeAt(text, index)
	{
		return text.codePointAt(index);
	}

	/**
	 * @typedef {object} AsteriskScan
	 * 1 at an asterisk that may delimit; any other character, a literal asterisk too, is ordinary
	 * @property {Uint8Array} delimiter
	 * the nearest closer and the nearest line terminator at or after each position; `length` = none
	 * @property {Int32Array} nextCloser
	 * @property {Int32Array} nextBreak
	 */

	// [^\s*] of the regex: neither whitespace nor a delimiting asterisk.
	function isPlain(text, delimiter, index)
	{
		return delimiter[index] === 0 && !isRegexWhitespace(codeAt(text, index));
	}

	function scanAsterisks(text, first, canDelimit)
	{
		const length = text.length;
		const delimiter = new Uint8Array(length);
		for (let index = first; index !== -1; index = text.indexOf(ASTERISK, index + 1))
		{
			if (canDelimit(index))
			{
				delimiter[index] = 1;
			}
		}

		const nextCloser = new Int32Array(length + 1);
		const nextBreak = new Int32Array(length + 1);
		nextCloser[length] = length;
		nextBreak[length] = length;
		for (let index = length - 1; index >= 0; index--)
		{
			nextBreak[index] = isLineTerminator(codeAt(text, index)) ? index : nextBreak[index + 1];
			nextCloser[index] = (delimiter[index] === 1 && index > 0 && isPlain(text, delimiter, index - 1))
				? index
				: nextCloser[index + 1];
		}

		return { delimiter, nextCloser, nextBreak };
	}

	// The closer of the pair opened at `index`, or -1 when no pair opens there.
	function findCloser(text, scan, index)
	{
		const length = text.length;
		if (scan.delimiter[index] !== 1 || index + 1 >= length || !isPlain(text, scan.delimiter, index + 1))
		{
			return -1;
		}

		// The greedy optional group first: the lazy .*? stops at the nearest closer, and no later closer
		// helps once a line terminator stands before that one.
		const closer = index + 3 < length ? scan.nextCloser[index + 3] : length;
		if (closer < length && scan.nextBreak[index + 1] >= closer)
		{
			return closer;
		}

		// Then the empty group: *x*.
		if (index + 2 < length && scan.delimiter[index + 2] === 1)
		{
			return index + 2;
		}

		return -1;
	}

	function replaceAsteriskItalic(text, canDelimit)
	{
		const first = text.indexOf(ASTERISK);
		if (first === -1)
		{
			return text;
		}

		const scan = scanAsterisks(text, first, canDelimit);
		let result = '';
		let from = 0;
		let index = first;
		while (index !== -1)
		{
			const closer = findCloser(text, scan, index);
			if (closer === -1)
			{
				index = text.indexOf(ASTERISK, index + 1);

				continue;
			}

			result += `${text.slice(from, index)}[i]${text.slice(index + 1, closer)}[/i]`;
			from = closer + 1;
			index = text.indexOf(ASTERISK, from);
		}

		return from === 0 ? text : result + text.slice(from);
	}

	module.exports = {
		replaceAsteriskItalic,
		isRegexWhitespace,
	};
});

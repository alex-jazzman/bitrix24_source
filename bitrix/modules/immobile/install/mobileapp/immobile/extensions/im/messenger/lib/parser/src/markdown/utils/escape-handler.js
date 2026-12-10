/**
 * @module im/messenger/lib/parser/markdown/utils/escape-handler
 */
jn.define('im/messenger/lib/parser/markdown/utils/escape-handler', (require, exports, module) => {
	const { MARKDOWN_ESCAPE_PREFIX, MARKDOWN_PLACEHOLDER_SUFFIX } = require('im/messenger/lib/parser/const');
	const {
		isLetterOrDigit,
		codePointEndingAt,
		codePointStartingAt,
	} = require('im/messenger/lib/parser/markdown/utils/letter-or-digit');
	const ESCAPE_PATTERN = /\\([!#()*+.>[\\\]_`{|}~\-])/g;
	// Derived from the same constants used to protect, so the protect/restore pair can never drift.
	const ESCAPE_PLACEHOLDER_PATTERN = new RegExp(`${MARKDOWN_ESCAPE_PREFIX}(\\d+)${MARKDOWN_PLACEHOLDER_SUFFIX}`, 'g');
	// The bare shape of the same marker, handed out by placeholderPattern below: capture-free and not
	// global, so a consumer can embed it in a pattern of its own without inheriting a group or a
	// lastIndex (table-rules fences protector placeholders inside a canonical table payload).
	const PLACEHOLDER_SHAPE = new RegExp(`${MARKDOWN_ESCAPE_PREFIX}\\d+${MARKDOWN_PLACEHOLDER_SUFFIX}`);

	// Emphasis delimiters are the only escapes that also show up inside symbol art like the
	// shrug ¯\_(ツ)_/¯. When such a delimiter sits between two "art" characters (non-word AND
	// non-space) the backslash is part of the drawing, not an escape, so keep it literal; the
	// placeholder still neutralises the delimiter so no emphasis forms. A word- or space-adjacent
	// \_ / \* / \~ stays an ordinary text escape.
	const EMPHASIS_ESCAPES = new Set(['_', '*', '~']);

	// "Art" = a visible glyph that is neither a word character (\p{L}/\p{N}) nor whitespace: ASCII
	// punctuation/symbols, the shrug's ¯, and every Unicode symbol/punctuation glyph. ASCII via cheap
	// charCode ranges; a non-ASCII neighbour is art iff it is not whitespace and not a letter or digit.
	// This matches the parser's documented "not letter, not digit, not space" rule exactly.
	function isArtChar(char)
	{
		if (!char)
		{
			return false;
		}

		const code = char.charCodeAt(0);

		if (code < 0x80)
		{
			return !(code <= 32 || (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122));
		}

		// Non-ASCII: Unicode whitespace is content; otherwise art iff not a \p{L}/\p{N} letter or digit.
		return !(/\s/.test(char) || isLetterOrDigit(char));
	}

	class EscapeHandler
	{
		#escapes = [];

		/**
		 * The shape of the placeholder protect() emits, for a consumer that has to recognize one.
		 *
		 * @returns {RegExp}
		 */
		get placeholderPattern()
		{
			return PLACEHOLDER_SHAPE;
		}

		protect(text)
		{
			this.#escapes = [];

			return text.replaceAll(ESCAPE_PATTERN, (match, char, offset, source) => {
				// Keep the backslash literal for an emphasis delimiter drawn inside symbol art. The
				// neighbours are read as whole code points so astral letters/symbols classify correctly.
				const keepBackslash = EMPHASIS_ESCAPES.has(char)
					&& isArtChar(codePointEndingAt(source, offset - 1))
					&& isArtChar(codePointStartingAt(source, offset + 2));

				const index = this.#escapes.length;
				this.#escapes.push(keepBackslash ? `\\${char}` : char);

				return `${MARKDOWN_ESCAPE_PREFIX}${index}${MARKDOWN_PLACEHOLDER_SUFFIX}`;
			});
		}

		/**
		 * Put the escaped characters back into a fragment WITHOUT consuming the storage: a rule that has
		 * to decide on the final text of a value needs them early (a URL, whose scheme is checked and
		 * whose brackets are encoded before the tag is written), while the whole-text restore below
		 * still has to run for everything else.
		 *
		 * @param {string} text
		 * @returns {string}
		 */
		resolve(text)
		{
			if (this.#escapes.length === 0)
			{
				return text;
			}

			const escapes = this.#escapes;

			return text.replaceAll(
				ESCAPE_PLACEHOLDER_PATTERN,
				// A user-typed literal "####MD_ESC_N####" (or out-of-range index) has no stored
				// char — leave the marker untouched instead of emitting the string "undefined".
				(match, index) => escapes[Number(index)] ?? match,
			);
		}

		restore(text)
		{
			const result = this.resolve(text);

			this.#escapes = [];

			return result;
		}
	}

	module.exports = {
		EscapeHandler,
	};
});

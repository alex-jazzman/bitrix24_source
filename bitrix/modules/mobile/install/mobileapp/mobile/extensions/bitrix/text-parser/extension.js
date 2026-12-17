/**
 * Attention!
 * This file is generated automatically from the extension `ui.text-parser`.
 * Any manual changes to this file are not allowed.
 *
 * If you need to make some changes, then make edits to the `ui.text-parser`
 * and run the build using 'bitrix build'.
 * During the build, the code will be automatically ported to `text-parser'.
 */

/** @module text-parser */
jn.define('text-parser', (require, exports, module) => {
	const {Type} = jn.require('type');

	const CodePoint = {
		TAB: 9,
		SPACE: 32,
		NBSP: 160,
		NEW_LINE: 10,
		RETURN: 13,
		LINE_FEED: 12,
		EXCLAMATION: 33,
		DOUBLE_QUOTE: 34,
		HASH: 35,
		SINGLE_QUOTE: 39,
		ASTERISK: 42,
		COMMA: 44,
		DOT: 46,
		COLON: 58,
		SEMI_COLON: 59,
		QUESTION: 63,
		ROUND_BRACKET_OPEN: 40,
		ROUND_BRACKET_CLOSE: 41,
		SQUARE_BRACKET_OPEN: 91,
		SQUARE_BRACKET_CLOSE: 93,
		CURLY_BRACKET_OPEN: 123,
		PIPE: 124,
		CURLY_BRACKET_CLOSE: 125,
		HYPHEN: 45
	};

	function toAsciiLowerCase(codePoint) {
		return codePoint >= 65 && codePoint <= 90 ? codePoint + 32 : codePoint;
	}

	class TextParser {
		#currentPosition;
		#text;
		#textStart = -1;
		#textEnd = -1;
		constructor(text, position = 0) {
			this.#text = text;
			this.#currentPosition = position;
		}
		getCurrentPosition() {
			return this.#currentPosition;
		}
		setPosition(position) {
			this.#currentPosition = position;
		}
		tryChangePosition(fn) {
			const currentPosition = this.#currentPosition;
			const success = fn();
			if (!success) {
				this.#currentPosition = currentPosition;
			}
			return success;
		}
		peek() {
			return this.#text.codePointAt(this.#currentPosition);
		}
		moveNext() {
			return this.hasNext() ? this.#moveNext(this.peek()) : NaN;
		}
		#moveNext(code) {
			this.#currentPosition += code > 0xFFFF ? 2 : 1;
			return code;
		}
		peekPrevious() {
			return this.#text.codePointAt(this.#currentPosition - 1);
		}
		hasNext() {
			return this.#currentPosition < this.#text.length;
		}
		hasPendingText() {
			return this.#textStart !== this.#textEnd;
		}
		flushText() {
			if (this.hasPendingText()) {
				this.#textStart = -1;
				this.#textEnd = -1;
			}
		}
		consume(match) {
			const codePoint = this.peek();
			const success = Type.isFunction(match) ? match(codePoint) : codePoint === match;
			if (success) {
				this.moveNext();
			}
			return success;
		}
		consumeWhile(match) {
			const start = this.#currentPosition;
			while (this.hasNext() && this.consume(match)) {
			}
			return this.#currentPosition !== start;
		}
		consumePoints(codePoints) {
			const currentPosition = this.#currentPosition;
			for (const codePoint of codePoints) {
				const currentCodePoint = this.moveNext();
				if (codePoint !== currentCodePoint) {
					this.#currentPosition = currentPosition;
					return false;
				}
			}
			return true;
		}
		consumeTree(tree) {
			return Type.isMap(tree) ? this.#consumeTree(tree, false) : this.#consumeTree(tree.getTreeIndex(), tree.isIgnoreCase());
		}
		#consumeTree(treeIndex, ignoreCase) {
			const currentPosition = this.#currentPosition;
			let node = treeIndex;
			while (this.hasNext()) {
				const codePoint = this.moveNext();
				const index = node.get(ignoreCase ? toAsciiLowerCase(codePoint) : codePoint);
				if (Type.isUndefined(index)) {
					break;
				}
				const [isLeaf, entry] = index;
				if (isLeaf === true) {
					this.#consumeTree(entry, ignoreCase);
					return true;
				}
				node = entry;
			}
			this.#currentPosition = currentPosition;
			return false;
		}
		consumeText() {
			if (this.#textStart === -1) {
				this.#textStart = this.#currentPosition;
				this.#textEnd = this.#currentPosition;
			}
			this.moveNext();
			this.#textEnd = this.#currentPosition;
			return true;
		}
		isWordBoundary() {
			if (this.#currentPosition === 0) {
				return true;
			}
			if (this.hasPendingText()) {
				return isDelimiter(this.peekPrevious());
			}
			return false;
		}
	}
	const wordBoundaries = new Set([CodePoint.DOT, CodePoint.COMMA, CodePoint.SEMI_COLON, CodePoint.COLON, CodePoint.EXCLAMATION, CodePoint.QUESTION, CodePoint.HASH, CodePoint.HYPHEN, CodePoint.ASTERISK, CodePoint.PIPE, CodePoint.ROUND_BRACKET_OPEN, CodePoint.ROUND_BRACKET_CLOSE, CodePoint.SQUARE_BRACKET_OPEN, CodePoint.SQUARE_BRACKET_CLOSE, CodePoint.CURLY_BRACKET_OPEN, CodePoint.CURLY_BRACKET_CLOSE]);
	function isWordBoundary(ch) {
		return wordBoundaries.has(ch);
	}
	function isTextBound(codePoint) {
		return Type.isUndefined(codePoint) || Number.isNaN(codePoint) || isNewLine(codePoint) || isWhitespace(codePoint);
	}
	function isDelimiter(codePoint) {
		return isTextBound(codePoint) || isWordBoundary(codePoint);
	}
	function isWhitespace(codePoint) {
		return codePoint === CodePoint.SPACE || codePoint === CodePoint.TAB || codePoint === CodePoint.NBSP;
	}
	function isNewLine(codePoint) {
		return codePoint === CodePoint.NEW_LINE || codePoint === CodePoint.RETURN || codePoint === CodePoint.LINE_FEED;
	}

	class TokenTree {
		#index = new Map();
		#ignoreCase;
		constructor(options = {}) {
			this.#ignoreCase = options.ignoreCase === true;
		}
		getTreeIndex() {
			return this.#index;
		}
		isIgnoreCase() {
			return this.#ignoreCase;
		}
		addToken(token) {
			if (!Type.isStringFilled(token)) {
				return;
			}
			let index = this.#index;
			const codePoints = [...token].map(char => this.#normalize(char.codePointAt(0)));
			for (let i = 0; i < codePoints.length; i++) {
				const codePoint = codePoints[i];
				if (i === codePoints.length - 1) {
					if (index.has(codePoint)) {
						index.get(codePoint)[0] = true;
					} else {
						index.set(codePoint, [true, new Map()]);
					}
				} else {
					if (!index.has(codePoint)) {
						index.set(codePoint, [false, new Map()]);
					}
					[, index] = index.get(codePoint);
				}
			}
		}
		#normalize(codePoint) {
			return this.#ignoreCase ? toAsciiLowerCase(codePoint) : codePoint;
		}
	}

	exports.CodePoint = CodePoint;
	exports.TextParser = TextParser;
	exports.TokenTree = TokenTree;
	exports.isDelimiter = isDelimiter;
	exports.isNewLine = isNewLine;
	exports.isTextBound = isTextBound;
	exports.isWhitespace = isWhitespace;
	exports.isWordBoundary = isWordBoundary;

});
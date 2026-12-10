/* eslint-disable */
type TokenTreeOptions = {
	ignoreCase?: boolean;
};

type TreeIndex = Map<number, [boolean, TreeIndex]>;

declare namespace BX.UI.TextParser {
	class TextParser {
		constructor(text: string, position?: number);
		getCurrentPosition(): number;
		setPosition(position: number): void;
		tryChangePosition(fn: Function): boolean;
		peek(): number | undefined;
		moveNext(): number;
		peekPrevious(): number | undefined;
		hasNext(): boolean;
		hasPendingText(): boolean;
		flushText(): void;
		consume(match: number | Function): boolean;
		consumeWhile(match: number | Function): boolean;
		consumePoints(codePoints: number[]): boolean;
		/**
		 * Consumes the longest token of the tree at the cursor. A TokenTree is matched with its own case option,
		 * a bare index is matched as is.
		 */
		consumeTree(tree: TokenTree | TreeIndex): boolean;
		consumeText(): true;
		isWordBoundary(): boolean;
	}

	class TokenTree {
		constructor(options?: TokenTreeOptions);
		getTreeIndex(): TreeIndex;
		isIgnoreCase(): boolean;
		addToken(token: string): void;
	}

	function isWordBoundary(ch: number | undefined): boolean;

	function isTextBound(codePoint: number | undefined): boolean;

	function isDelimiter(codePoint: number | undefined): boolean;

	function isWhitespace(codePoint: number): boolean;

	function isNewLine(codePoint: number): boolean;

	const CodePoint: {
		TAB: number;
		SPACE: number;
		NBSP: number;
		NEW_LINE: number;
		RETURN: number;
		LINE_FEED: number;
		EXCLAMATION: number;
		DOUBLE_QUOTE: number;
		HASH: number;
		SINGLE_QUOTE: number;
		ASTERISK: number;
		COMMA: number;
		DOT: number;
		COLON: number;
		SEMI_COLON: number;
		QUESTION: number;
		ROUND_BRACKET_OPEN: number;
		ROUND_BRACKET_CLOSE: number;
		SQUARE_BRACKET_OPEN: number;
		SQUARE_BRACKET_CLOSE: number;
		CURLY_BRACKET_OPEN: number;
		PIPE: number;
		CURLY_BRACKET_CLOSE: number;
		HYPHEN: number;
	};
}

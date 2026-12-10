/* eslint-disable */
type CodeToken = {
	type: string;
	content: string;
};

declare namespace BX.UI.CodeParser {
	const TokenType: Record<string, string>;

	const CommentTokenTypes: Set<string>;

	const StringTokenTypes: Set<string>;

	class CodeParser {
		parse(text: string, merge?: boolean): CodeToken[];
	}
}

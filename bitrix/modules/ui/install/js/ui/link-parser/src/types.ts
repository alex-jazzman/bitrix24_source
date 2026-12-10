export type SchemeName = 'http://' | 'https://' | 'ftp://' | '//' | 'bitrix24://'
	| 'mailto:' | 'magnet:' | 'skype:' | 'callto:' | 'tel:';

export type TextToken = {
	type: 'text';
	value: string;
	start: number;
	end: number;
};

export type LinkToken = {
	type: 'url' | 'email';
	/**
	 * Link text as found in the source. Not HTML-encoded: may contain `'`, `&`.
	 * Insert into HTML only via DOM properties (`textContent`) or after `Text.encode()` from main.core.
	 */
	value: string;
	/**
	 * Target URL. Not HTML-encoded: may contain `'`, `&`.
	 * Insert into HTML only via DOM properties (`element.href = token.href`) or after `Text.encode()` from main.core.
	 */
	href: string;
	start: number;
	end: number;
};

export type LinkParserToken = TextToken | LinkToken;

/**
 * `link` — the cursor is at the end of the token; `absorbed` — the cursor moved past a fragment
 * that stays plain text; `none` — nothing recognized, the cursor position does not matter.
 */
export type MatchOutcome = { kind: 'link'; token: LinkToken } | { kind: 'absorbed' } | { kind: 'none' };

// Shared outcomes without a token: matchers return them at most positions of a text.
export const NONE: MatchOutcome = Object.freeze({ kind: 'none' });
export const ABSORBED: MatchOutcome = Object.freeze({ kind: 'absorbed' });

export type LinkParserOptions = {
	protocols?: SchemeName[];
	defaultProtocol?: 'https' | 'http';
};

/* eslint-disable */
type LinkParserOptions = {
	protocols?: SchemeName[];
	defaultProtocol?: 'https' | 'http';
};

type SchemeName = 'http://' | 'https://' | 'ftp://' | '//' | 'bitrix24://' | 'mailto:' | 'magnet:' | 'skype:' | 'callto:' | 'tel:';

type LinkParserToken = TextToken | LinkToken;

type TextToken = {
	type: 'text';
	value: string;
	start: number;
	end: number;
};

type LinkToken = {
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

declare namespace BX.UI.LinkParser {
	class LinkParser {
		constructor(options?: LinkParserOptions);
		parse(text: string): LinkParserToken[];
	}
}

/**
 * @module im/messenger/lib/parser/markdown/utils/url-protector
 */
jn.define('im/messenger/lib/parser/markdown/utils/url-protector', (require, exports, module) => {
	const { MARKDOWN_URL_PREFIX, MARKDOWN_PLACEHOLDER_SUFFIX } = require('im/messenger/lib/parser/const');
	const { createMarkdownNonce } = require('im/messenger/lib/parser/markdown/utils/nonce');

	const urlPlaceholderPattern = new RegExp(
		`${MARKDOWN_URL_PREFIX}([a-z\\d]{10})N(\\d+)${MARKDOWN_PLACEHOLDER_SUFFIX}`,
		'g',
	);

	class UrlProtector
	{
		#urls = [];
		#nonce = '';

		protect(url)
		{
			if (this.#nonce === '')
			{
				this.#nonce = createMarkdownNonce();
			}

			const index = this.#urls.length;
			this.#urls.push(url);

			return `${MARKDOWN_URL_PREFIX}${this.#nonce}N${index}${MARKDOWN_PLACEHOLDER_SUFFIX}`;
		}

		restore(text)
		{
			if (this.#urls.length === 0)
			{
				return text;
			}

			const urls = this.#urls;
			const nonce = this.#nonce;
			const result = text.replaceAll(
				urlPlaceholderPattern,
				(match, markerNonce, index) => {
					const url = markerNonce === nonce ? urls[Number(index)] : undefined;

					return url === undefined ? match : url;
				},
			);

			this.#urls = [];
			this.#nonce = '';

			return result;
		}
	}

	module.exports = { UrlProtector };
});

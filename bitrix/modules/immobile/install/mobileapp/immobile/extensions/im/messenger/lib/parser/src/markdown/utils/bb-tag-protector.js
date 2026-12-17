/**
 * @module im/messenger/lib/parser/markdown/utils/bb-tag-protector
 */
jn.define('im/messenger/lib/parser/markdown/utils/bb-tag-protector', (require, exports, module) => {
	const {
		MARKDOWN_BB_SPAN_PREFIX,
		MARKDOWN_BB_TAG_PREFIX,
		MARKDOWN_INLINE_CODE_PREFIX,
		MARKDOWN_PLACEHOLDER_SUFFIX,
	} = require('im/messenger/lib/parser/const');
	const { createMarkdownNonce } = require('im/messenger/lib/parser/markdown/utils/nonce');

	const BB_URL_CONTENT_PATTERNS = [
		/\[img(?:\s[^\][\n]*)?](?:(?!\[img)[\s\S])*?\[\/img]/gi,
		/\[URL](?:(?!\[URL)[\s\S])*?\[\/URL]/gi,
	];
	const BB_URL_ATTRIBUTE_PATTERN = /(\[URL=(?:[^\][\n]|\[(?!\/?URL))*])((?:(?!\[URL)[\s\S])*?)(\[\/URL])/gi;
	const placeholderOnlyPattern = new RegExp(
		`^\\s*(?:${MARKDOWN_INLINE_CODE_PREFIX}\\d+${MARKDOWN_PLACEHOLDER_SUFFIX}\\s*)+$`,
	);
	const tagPlaceholderPattern = new RegExp(
		`${MARKDOWN_BB_TAG_PREFIX}([a-z\\d]{10})N(\\d+)${MARKDOWN_PLACEHOLDER_SUFFIX}`,
		'g',
	);
	const spanPlaceholderPattern = new RegExp(
		`${MARKDOWN_BB_SPAN_PREFIX}([a-z\\d]{10})N(\\d+)${MARKDOWN_PLACEHOLDER_SUFFIX}`,
		'g',
	);

	class BbTagProtector
	{
		#tags = [];
		#spans = [];
		#markdownSource = null;
		#markdownSpans = [];
		#nonce = '';

		protect(text)
		{
			this.#tags = [];
			this.#spans = [];
			this.#markdownSource = null;
			this.#markdownSpans = [];

			if (!/\[(?:URL|img)\b/i.test(text))
			{
				return text;
			}

			this.#nonce = createMarkdownNonce();
			let masked = this.#maskCodeSpans(text);

			for (const pattern of BB_URL_CONTENT_PATTERNS)
			{
				masked = masked.replaceAll(pattern, (tag, offset, sourceText) => {
					const openerEnd = offset + tag.indexOf(']') + 1;
					const closerStart = offset + tag.lastIndexOf('[');
					if (
						this.#intersectsMarkdown(sourceText, offset, openerEnd)
						|| this.#intersectsMarkdown(sourceText, closerStart, offset + tag.length)
					)
					{
						return tag;
					}

					return this.#addTag(tag);
				});
			}

			masked = masked.replaceAll(
				BB_URL_ATTRIBUTE_PATTERN,
				(match, opener, linkText, closer, offset, sourceText) => {
					const closerStart = offset + opener.length + linkText.length;
					if (
						this.#intersectsMarkdown(sourceText, offset, offset + opener.length)
						|| this.#intersectsMarkdown(sourceText, closerStart, closerStart + closer.length)
					)
					{
						return match;
					}

					return `${this.#addTag(opener)}${linkText}${this.#addTag(closer)}`;
				},
			);

			return this.#unmaskSpans(masked);
		}

		containsPlaceholder(text)
		{
			if (this.#tags.length === 0)
			{
				return false;
			}

			const nonce = this.#nonce;
			let contains = false;
			text.replace(tagPlaceholderPattern, (match, markerNonce, index) => {
				if (markerNonce === nonce && this.#tags[Number(index)] !== undefined)
				{
					contains = true;
				}

				return match;
			});

			return contains;
		}

		restore(text)
		{
			const result = this.#expandTags(text);

			this.#tags = [];
			this.#nonce = '';

			return result;
		}

		#addTag(tag)
		{
			const index = this.#tags.length;
			this.#tags.push(this.#expandTags(tag));

			return `${MARKDOWN_BB_TAG_PREFIX}${this.#nonce}N${index}${MARKDOWN_PLACEHOLDER_SUFFIX}`;
		}

		#expandTags(text)
		{
			if (this.#tags.length === 0)
			{
				return text;
			}

			const tags = this.#tags;
			const nonce = this.#nonce;

			return text.replaceAll(tagPlaceholderPattern, (match, markerNonce, index) => {
				const tag = markerNonce === nonce ? tags[Number(index)] : undefined;

				return tag === undefined ? match : tag;
			});
		}

		#maskCodeSpans(text)
		{
			if (!text.includes('`'))
			{
				return text;
			}

			let masked = text;
			masked = masked.replaceAll(/```(.+?)```/g, (span) => this.#addSpan(span));
			masked = masked.replaceAll(/``(.+?)``/g, (span, code) => {
				return placeholderOnlyPattern.test(code) ? span : this.#addSpan(span);
			});
			masked = masked.replaceAll(/`([^`]+)`/g, (span, code) => {
				return placeholderOnlyPattern.test(code) ? span : this.#addSpan(span);
			});

			return masked;
		}

		#intersectsMarkdown(text, start, end)
		{
			const spans = this.#getMarkdownSpans(text);
			let left = 0;
			let right = spans.length;
			while (left < right)
			{
				const middle = Math.floor((left + right) / 2);
				if (spans[middle].end <= start)
				{
					left = middle + 1;
				}
				else
				{
					right = middle;
				}
			}

			return left < spans.length && spans[left].start < end;
		}

		#getMarkdownSpans(text)
		{
			if (this.#markdownSource === text)
			{
				return this.#markdownSpans;
			}

			const spans = this.#collectMarkdownSpans(text);
			spans.sort((first, second) => first.start - second.start);

			this.#markdownSource = text;
			this.#markdownSpans = [];
			for (const span of spans)
			{
				const lastSpan = this.#markdownSpans[this.#markdownSpans.length - 1];
				if (lastSpan && span.start <= lastSpan.end)
				{
					lastSpan.end = Math.max(lastSpan.end, span.end);
				}
				else
				{
					this.#markdownSpans.push(span);
				}
			}

			return this.#markdownSpans;
		}

		// eslint-disable-next-line sonarjs/cognitive-complexity -- Splitting this scan adds another full-text pass.
		#collectMarkdownSpans(text)
		{
			const spans = [];
			let imageStarts = [];
			let linkStarts = [];
			let autolinkStart = -1;
			let autolinkContentStart = -1;

			for (let index = 0; index < text.length; index++)
			{
				if (autolinkStart === -1)
				{
					if (text.startsWith('<http://', index))
					{
						autolinkStart = index;
						autolinkContentStart = index + 8;
					}
					else if (text.startsWith('<https://', index))
					{
						autolinkStart = index;
						autolinkContentStart = index + 9;
					}
				}
				else if (text[index] === '>')
				{
					if (index > autolinkContentStart)
					{
						spans.push({ start: autolinkStart, end: index + 1 });
					}

					autolinkStart = -1;
					autolinkContentStart = -1;
				}

				if (text[index] === '!' && text[index + 1] === '[')
				{
					imageStarts.push(index);
				}
				else if (text[index] === '[' && (index === 0 || text[index - 1] !== '!'))
				{
					linkStarts.push(index);
				}

				if (text[index] !== ']')
				{
					continue;
				}

				if (text[index + 1] === '(')
				{
					const span = this.#createMarkdownBracketSpan(text, index, imageStarts, linkStarts);
					if (span)
					{
						spans.push(span);
					}
				}

				imageStarts = [];
				linkStarts = [];
			}

			return spans;
		}

		#createMarkdownBracketSpan(text, closingBracket, imageStarts, linkStarts)
		{
			const imageStart = this.#findFirstStart(imageStarts, closingBracket - 502, closingBracket - 2);
			const linkStart = this.#findFirstStart(linkStarts, closingBracket - 501, closingBracket - 2);
			const start = Math.min(imageStart, linkStart);
			if (start === Number.POSITIVE_INFINITY)
			{
				return null;
			}

			const end = this.#findMarkdownDestinationEnd(text, closingBracket + 2);
			if (end === -1)
			{
				return null;
			}

			return { start, end };
		}

		#findFirstStart(starts, minimum, maximum)
		{
			for (const start of starts)
			{
				if (start >= minimum && start <= maximum)
				{
					return start;
				}
			}

			return Number.POSITIVE_INFINITY;
		}

		#findMarkdownDestinationEnd(text, start)
		{
			for (let index = start; index < text.length; index++)
			{
				if (/\s/.test(text[index]))
				{
					return -1;
				}

				if (text[index] === ')')
				{
					return index + 1;
				}

				if (text[index] !== '(')
				{
					continue;
				}

				index++;
				while (index < text.length && !/[\s()]/.test(text[index]))
				{
					index++;
				}

				if (text[index] !== ')')
				{
					return -1;
				}
			}

			return -1;
		}

		#addSpan(span)
		{
			const index = this.#spans.length;
			this.#spans.push(this.#unmask(span));

			return `${MARKDOWN_BB_SPAN_PREFIX}${this.#nonce}N${index}${MARKDOWN_PLACEHOLDER_SUFFIX}`;
		}

		#unmaskSpans(text)
		{
			if (this.#spans.length === 0)
			{
				return text;
			}

			this.#tags = this.#tags.map((tag) => this.#unmask(tag));
			const result = this.#unmask(text);
			this.#spans = [];

			return result;
		}

		#unmask(text)
		{
			if (this.#spans.length === 0)
			{
				return text;
			}

			const spans = this.#spans;
			const nonce = this.#nonce;

			return text.replaceAll(spanPlaceholderPattern, (match, markerNonce, index) => {
				const span = markerNonce === nonce ? spans[Number(index)] : undefined;

				return span === undefined ? match : span;
			});
		}
	}

	module.exports = { BbTagProtector };
});

/* eslint-disable flowtype/require-return-type */

/**
 * @module im/messenger/lib/parser/parser
 */
jn.define('im/messenger/lib/parser/parser', (require, exports, module) => {
	const { Loc } = require('im/messenger/loc');
	const { Type } = require('type');
	const { Feature } = require('im/messenger/lib/feature');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Logger } = require('im/messenger/lib/logger');
	const { parserUrl } = require('im/messenger/lib/parser/functions/url');
	const { parserQuote } = require('im/messenger/lib/parser/functions/quote');
	const { parserCall } = require('im/messenger/lib/parser/functions/call');
	const { parserCommon } = require('im/messenger/lib/parser/functions/common');
	const { parserEmoji } = require('im/messenger/lib/parser/functions/emoji');
	const { parserLines } = require('im/messenger/lib/parser/functions/lines');
	const { parserMention } = require('im/messenger/lib/parser/functions/mention');
	const { parserSlashCommand } = require('im/messenger/lib/parser/functions/slash-command');
	const { parserAction } = require('im/messenger/lib/parser/functions/action');
	const { parserFont } = require('im/messenger/lib/parser/functions/font');
	const { parserImage } = require('im/messenger/lib/parser/functions/image');
	const { parserTable } = require('im/messenger/lib/parser/functions/table');
	const { parserDisk } = require('im/messenger/lib/parser/functions/disk');
	const { parsedElements } = require('im/messenger/lib/parser/utils/parsed-elements');
	const { parserSmile } = require('im/messenger/lib/parser/functions/smile');
	const { parserContext } = require('im/messenger/lib/parser/functions/context');
	const { parserDate } = require('im/messenger/lib/parser/functions/date');
	const { QuoteActive } = require('im/messenger/lib/parser/elements/dialog/message/quote-active');
	const { QuoteInactive } = require('im/messenger/lib/parser/elements/dialog/message/quote-inactive');
	const { Code } = require('im/messenger/lib/parser/elements/dialog/message/code');
	const { Table } = require('im/messenger/lib/parser/elements/dialog/message/table');
	const { MessageText } = require('im/messenger/lib/parser/elements/dialog/message/text');
	const { MessageComponent } = require('im/messenger/const');
	const { NEW_LINE } = require('im/messenger/lib/parser/const');
	const { markdownConverter } = require('im/messenger/lib/parser/markdown/converter');
	const { createMarkdownNonce } = require('im/messenger/lib/parser/markdown/utils/nonce');
	const { repairVisualStyleBBCode } = require('im/messenger/lib/bbcode/style-canonicalizer');
	const CRLF = '\r\n';

	function removeExtraNewLinesAroundBlocks(elements)
	{
		const blockTypes = new Set([Code.getType()]);
		if (Feature.isChatDialogCompactQuoteSupported)
		{
			blockTypes.add(QuoteActive.getType());
			blockTypes.add(QuoteInactive.getType());
			blockTypes.add(Table.getType());
		}

		return elements.filter((element, index) => {
			if (element.type !== MessageText.getType())
			{
				return true;
			}

			const prevElement = elements[index - 1];
			const nextElement = elements[index + 1];
			const isAfterBlock = prevElement && blockTypes.has(prevElement.type);
			const isBeforeBlock = nextElement && blockTypes.has(nextElement.type);

			if (!isAfterBlock && !isBeforeBlock)
			{
				return true;
			}

			if (element.text === NEW_LINE || element.text === CRLF)
			{
				return false;
			}

			if (isAfterBlock && element.text.startsWith(CRLF))
			{
				element.text = element.text.slice(CRLF.length);
			}
			else if (isAfterBlock && element.text.startsWith(NEW_LINE))
			{
				element.text = element.text.slice(NEW_LINE.length);
			}

			if (isBeforeBlock && element.text.endsWith(CRLF))
			{
				element.text = element.text.slice(0, -CRLF.length);
			}
			else if (isBeforeBlock && element.text.endsWith(NEW_LINE))
			{
				element.text = element.text.slice(0, -NEW_LINE.length);
			}

			return true;
		});
	}

	// The parser Table element leaves under its own name: a builder 'table' is the key-value block.
	const BUILDER_TABLE_TYPE = 'gfmTable';

	/**
	 * Same as text.replace(/(?:\r?\n)+$/, ''), but linear: the regex backtracks quadratically on a long
	 * run of line breaks followed by other text.
	 *
	 * @param {string} text
	 * @returns {string}
	 */
	function cutTrailingNewLines(text)
	{
		let end = text.length;
		while (end > 0 && text[end - 1] === NEW_LINE)
		{
			end--;
			if (end > 0 && text[end - 1] === '\r')
			{
				end--;
			}
		}

		return end === text.length ? text : text.slice(0, end);
	}

	/**
	 * Each structure of a builder text block becomes a block of its own, so the text next to it is a
	 * separate block too: a line break at the edge facing a structure would only draw an empty line, and
	 * a text left with nothing but whitespace would draw an empty block.
	 *
	 * @param {Array<object>} elements
	 * @returns {Array<object>}
	 */
	function trimTextAroundBuilderBlocks(elements)
	{
		const isBlock = (element) => Boolean(element) && element.type !== MessageText.getType();

		return elements.filter((element, index) => {
			if (element.type !== MessageText.getType())
			{
				return true;
			}

			if (isBlock(elements[index - 1]))
			{
				element.text = element.text.replace(/^(?:\r?\n)+/, '');
			}

			if (isBlock(elements[index + 1]))
			{
				element.text = cutTrailingNewLines(element.text);
			}

			return element.text.trim() !== '';
		});
	}

	const QUOTE_LINE_SIGN = '>';
	const BB_QUOTE_LINE_SIGN = '>>';
	const QUOTE_LINE_START_PATTERN = /(^|\n)>/;
	const OUTSIDE_FENCE_PATTERN = /^(`{3,}|~{3,})/;
	// Not anchored at the end: with a line ending in '\r' an anchored `(.*)$` retries every fence length.
	const QUOTE_FENCE_PATTERN = /^(`{3,}|~{3,})(.*)/s;
	const CODE_TAG_PATTERN = /\[(\/?)code]/gi;
	// The bracket of a [code] or [/code] tag as the code step reads it, the closing bracket optional.
	const CODE_TAG_START_PATTERN = /\[(?=\/?code)/gi;
	// The address of a [url=...], [url]...[/url] or [img]...[/img] tag; the converter writes no bracket into it.
	const BB_ADDRESS_PATTERN = /\[url=[^\][]*]|\[url][^[]*\[\/url]|\[img[^\][]*][^[]*\[\/img]/gi;
	// A dash of a server quote delimiter as the converter reads it: a dash, an escaped dash or a character
	// reference the converter decodes into a dash.
	const SERVER_QUOTE_DASH_SOURCE = String.raw`(?:-|\\-|&#0*45;|&#x0*2[Dd];)`;
	const SERVER_QUOTE_DASH_COUNT = 54;
	const SERVER_QUOTE_DASH_RUN_PATTERN = new RegExp(`${SERVER_QUOTE_DASH_SOURCE}{${SERVER_QUOTE_DASH_COUNT}}`);
	const SERVER_QUOTE_DELIMITER_PATTERN = new RegExp(`^${SERVER_QUOTE_DASH_SOURCE}{${SERVER_QUOTE_DASH_COUNT}}$`);
	const SERVER_QUOTE_CONTEXT_PATTERN = / #(?:chat\d+|\d+:\d+)\/\d+$/;
	const QUOTE_MARKERS_PATTERN = /^(?:>[\t ]?)+/;

	/**
	 * Splits a line into the parts outside and inside a [code] block, the tags themselves dropped.
	 *
	 * @param {string} line
	 * @param {boolean} isInCode - the line starts inside a [code] block
	 * @returns {{parts: Array<{text: string, isCode: boolean}>, hasTags: boolean, isInCode: boolean}}
	 */
	function splitByCodeTags(line, isInCode)
	{
		const parts = [];
		let hasTags = false;
		let position = 0;
		let inCode = isInCode;

		for (const match of line.matchAll(CODE_TAG_PATTERN))
		{
			const isClosing = match[1] === '/';
			if (isClosing !== inCode)
			{
				continue;
			}

			parts.push({ text: line.slice(position, match.index), isCode: inCode });
			position = match.index + match[0].length;
			inCode = !isClosing;
			hasTags = true;
		}
		parts.push({ text: line.slice(position), isCode: inCode });

		return { parts, hasTags, isInCode: inCode };
	}

	/**
	 * Finds the line that closes a code block opened outside a quote, or -1 when the block is never closed:
	 * like the converter, an unclosed fence or [code] is not code. The next closing of every line is found
	 * in one backward pass per kind of closing, made on the first request, so a text full of unclosed
	 * openings of any lengths stays linear.
	 *
	 * @param {Array<string>} lines
	 * @returns {function(number): number}
	 */
	function createOutsideCodeEndFinder(lines)
	{
		let nextClosingTagLines = null;
		let nextFenceLines = null;

		const findNextClosingTagLine = (index) => {
			if (!nextClosingTagLines)
			{
				nextClosingTagLines = Array.from({ length: lines.length + 1 }, () => -1);
				for (let i = lines.length - 1; i >= 0; i--)
				{
					nextClosingTagLines[i] = /\[\/code]/i.test(lines[i]) ? i : nextClosingTagLines[i + 1];
				}
			}

			return nextClosingTagLines[index + 1];
		};

		// A fence is closed by the next line starting with a run of its character at least as long. One pass
		// from the end keeps a stack per character with run lengths growing towards its bottom: the runs
		// shorter than the current one can close no line above it.
		const findNextFenceLine = (index) => {
			if (!nextFenceLines)
			{
				nextFenceLines = Array.from({ length: lines.length }, () => -1);
				const stacks = { '`': [], '~': [] };
				for (let i = lines.length - 1; i >= 0; i--)
				{
					const fence = lines[i].match(OUTSIDE_FENCE_PATTERN)?.[1];
					if (!fence)
					{
						continue;
					}

					const stack = stacks[fence[0]];
					while (stack.length > 0 && stack[stack.length - 1].length < fence.length)
					{
						stack.pop();
					}

					nextFenceLines[i] = stack.length > 0 ? stack[stack.length - 1].index : -1;
					stack.push({ index: i, length: fence.length });
				}
			}

			return nextFenceLines[index];
		};

		return (index) => {
			if (OUTSIDE_FENCE_PATTERN.test(lines[index]))
			{
				return findNextFenceLine(index);
			}

			return splitByCodeTags(lines[index], false).isInCode ? findNextClosingTagLine(index) : -1;
		};
	}

	/**
	 * Code typed inside a builder quote stays lines of that quote: the fences and the [code] tags are dropped,
	 * and the content of each code line is hidden behind a placeholder the Markdown rules leave alone, so the
	 * restore puts it back as typed - no Markdown, no escaped BBCode. Code opened outside a quote is passed
	 * through whole: its arrow lines are code. An unclosed code ends with its quote.
	 *
	 * A [code] tag typed in such a line is restored masked, so the code step does not cut the quote by it;
	 * so is the indent of a code line past one separating space, which the arrow quote step would strip.
	 * reveal takes the masks off the finished elements.
	 *
	 * @param {string} text
	 * @returns {{text: string, restore: function(string): string, reveal: function(string): string}}
	 */
	function flattenCodeInBuilderQuotes(text)
	{
		const unchanged = { text, restore: (value) => value, reveal: (value) => value };
		if (!QUOTE_LINE_START_PATTERN.test(text))
		{
			return unchanged;
		}

		const contents = [];
		// Letters and digits only: no Markdown or BBCode rule reads such a word.
		const prefix = `bxquotecode${createMarkdownNonce()}n`;
		const suffix = 'e';
		const hide = (content, indent = '') => {
			if (content === '')
			{
				return '';
			}
			contents.push({ content, indent });

			return `${prefix}${contents.length - 1}${suffix}`;
		};

		const lines = text.split(NEW_LINE);
		const findOutsideCodeEnd = createOutsideCodeEndFinder(lines);
		const result = [];
		let quoteFence = null;
		let isInQuoteCode = false;
		let outsideCodeEnd = -1;

		for (const [index, line] of lines.entries())
		{
			if (index <= outsideCodeEnd)
			{
				result.push(line);

				continue;
			}

			if (!line.startsWith(QUOTE_LINE_SIGN))
			{
				quoteFence = null;
				isInQuoteCode = false;
				outsideCodeEnd = findOutsideCodeEnd(index);
				result.push(line);

				continue;
			}

			const sign = line.startsWith(BB_QUOTE_LINE_SIGN) ? BB_QUOTE_LINE_SIGN : QUOTE_LINE_SIGN;
			const rest = line.slice(sign.length);
			const indent = rest.match(/^[\t ]*/)[0];
			const body = rest.slice(indent.length);
			const separator = indent.startsWith(' ') ? ' ' : '';
			const codeIndent = indent.slice(separator.length);
			const fenceMatch = isInQuoteCode ? null : body.match(QUOTE_FENCE_PATTERN);

			if (quoteFence)
			{
				const isClosing = fenceMatch
					&& fenceMatch[1][0] === quoteFence[0]
					&& fenceMatch[1].length >= quoteFence.length
					&& fenceMatch[2].trim() === '';
				if (isClosing)
				{
					quoteFence = null;
				}
				else
				{
					result.push(body === '' ? `${sign}${indent}` : `${sign}${separator}${hide(body, codeIndent)}`);
				}

				continue;
			}

			// A backtick fence takes no backtick in its info string, else the line is inline code.
			if (fenceMatch && !(fenceMatch[1][0] === '`' && fenceMatch[2].includes('`')))
			{
				quoteFence = fenceMatch[1];

				continue;
			}

			const split = splitByCodeTags(body, isInQuoteCode);
			isInQuoteCode = split.isInCode;
			if (split.hasTags && split.parts.every((part) => part.text.trim() === ''))
			{
				continue;
			}

			const [first, ...others] = split.parts;
			const isIndentOfCode = first.isCode && first.text !== '';
			const content = [
				first.isCode ? hide(first.text, isIndentOfCode ? codeIndent : '') : first.text,
				...others.map((part) => (part.isCode ? hide(part.text) : part.text)),
			].join('');
			result.push(`${sign}${isIndentOfCode ? separator : indent}${content}`);
		}

		if (contents.length === 0)
		{
			return { ...unchanged, text: result.join(NEW_LINE) };
		}

		const pattern = new RegExp(`${prefix}(\\d+)${suffix}`, 'g');

		const tagMask = `${prefix}t`;
		const spaceMask = `${prefix}s`;
		const tabMask = `${prefix}h`;
		const maskIndent = (indent) => indent.replaceAll(' ', spaceMask).replaceAll('\t', tabMask);
		const expand = (match, index) => {
			const hidden = contents[Number(index)];
			if (hidden === undefined)
			{
				return match;
			}

			return maskIndent(hidden.indent) + hidden.content.replaceAll(CODE_TAG_START_PATTERN, tagMask);
		};
		// The scheme of an address was checked on the placeholder, so code put there is percent-encoded,
		// not restored as typed: it can neither carry a scheme nor close the tag.
		const expandInAddress = (match, index) => {
			const hidden = contents[Number(index)];

			return hidden === undefined ? match : encodeURIComponent(hidden.indent + hidden.content);
		};

		return {
			text: result.join(NEW_LINE),
			restore: (value) => value
				.replaceAll(BB_ADDRESS_PATTERN, (address) => address.replaceAll(pattern, expandInAddress))
				.replaceAll(pattern, expand),
			reveal: (value) => value
				.replaceAll(tagMask, '[')
				.replaceAll(spaceMask, ' ')
				.replaceAll(tabMask, '\t'),
		};
	}

	/**
	 * Reads the author line of a server quote the way the web does,
	 * /^(.*?)\[([^\]]*)](?: #(?:chat\d+|\d+:\d+)\/\d+)?\s*$/, but in one pass: the regex goes quadratic
	 * on a long line full of opening brackets.
	 *
	 * @param {string} line
	 * @returns {{name: string, date: string} | null}
	 */
	function parseServerQuoteAuthor(line)
	{
		const head = line.trimEnd().replace(SERVER_QUOTE_CONTEXT_PATTERN, '');
		if (!head.endsWith(']'))
		{
			return null;
		}

		// The date is in the last brackets; the name before them is one line, like the dot of the regex.
		const dateStart = head.indexOf('[', head.lastIndexOf(']', head.length - 2) + 1);
		const isOneLineName = (start) => !/[\n\r\u2028\u2029]/.test(head.slice(0, start));
		if (dateStart === -1 || dateStart === head.length - 1 || !isOneLineName(dateStart))
		{
			return null;
		}

		return {
			name: head.slice(0, dateStart).trim(),
			date: head.slice(dateStart + 1, -1).trim(),
		};
	}

	/**
	 * @param {Array<string>} lines
	 * @returns {Array<string>}
	 */
	function trimEmptyLines(lines)
	{
		let start = 0;
		let end = lines.length;
		while (start < end && lines[start].trim() === '')
		{
			start++;
		}

		while (end > start && lines[end - 1].trim() === '')
		{
			end--;
		}

		return lines.slice(start, end);
	}

	/**
	 * The body of a server quote as lines of an arrow quote: the author line becomes the name in bold and the
	 * date, the markers of quotes typed in the body are dropped, so the body stays one quote.
	 *
	 * @param {Array<string>} body
	 * @returns {Array<string>}
	 */
	function serverQuoteBodyToQuoteLines(body)
	{
		let lines = trimEmptyLines(body.map((line) => line.replace(QUOTE_MARKERS_PATTERN, '')));
		if (lines.length === 0)
		{
			return [];
		}

		const author = parseServerQuoteAuthor(lines[0]);
		if (author && author.name !== '' && author.date !== '')
		{
			lines[0] = `[b]${author.name}[/b] ${author.date}`;
		}
		else if (author)
		{
			lines = trimEmptyLines(lines.slice(1));
			if (lines.length === 0 && author.date !== '')
			{
				lines = [author.date];
			}
		}

		return lines.map((line) => (line.trim() === '' ? BB_QUOTE_LINE_SIGN : `${BB_QUOTE_LINE_SIGN} ${line}`));
	}

	/**
	 * A server quote - a pair of delimiter lines of 54 dashes - becomes lines of an arrow quote in its place, so
	 * the builder quote path draws it like a quote typed in the text. A delimiter line inside code or a quote
	 * line is not a delimiter, and a delimiter without a pair stays text. An empty line keeps the quote apart
	 * from a quote right next to it.
	 *
	 * @param {string} text
	 * @returns {string}
	 */
	function serverQuotesToBuilderQuoteLines(text)
	{
		if (!SERVER_QUOTE_DASH_RUN_PATTERN.test(text))
		{
			return text;
		}

		const lines = text.split(NEW_LINE);
		const findOutsideCodeEnd = createOutsideCodeEndFinder(lines);
		const delimiters = [];
		for (let index = 0; index < lines.length; index++)
		{
			const line = lines[index];
			if (line.startsWith(QUOTE_LINE_SIGN))
			{
				continue;
			}

			if (SERVER_QUOTE_DELIMITER_PATTERN.test(line.trim()))
			{
				delimiters.push(index);

				continue;
			}

			index = Math.max(index, findOutsideCodeEnd(index));
		}

		if (delimiters.length < 2)
		{
			return text;
		}

		const result = [];
		let position = 0;
		for (let pair = 0; pair + 1 < delimiters.length; pair += 2)
		{
			const open = delimiters[pair];
			const close = delimiters[pair + 1];
			result.push(...lines.slice(position, open));

			const quoteLines = serverQuoteBodyToQuoteLines(lines.slice(open + 1, close));
			if (quoteLines.length > 0)
			{
				if (result.length > 0 && result[result.length - 1].trim() !== '')
				{
					result.push('');
				}
				result.push(...quoteLines);
				if (close + 1 < lines.length && lines[close + 1].trim() !== '')
				{
					result.push('');
				}
			}
			position = close + 1;
		}
		result.push(...lines.slice(position));

		return result.join(NEW_LINE);
	}

	function repairMessageTextElements(elements)
	{
		for (const element of elements)
		{
			if (element.type !== MessageText.getType())
			{
				continue;
			}

			try
			{
				const repair = repairVisualStyleBBCode(element.text);
				if (repair.status === 'failed')
				{
					Logger.error('Parser: incoming style repair failed');

					continue;
				}

				element.text = repair.result.newText;
			}
			catch (error)
			{
				Logger.error('Parser: incoming style repair failed');
			}
		}

		return elements;
	}

	const parser = {
		decodeMessageFromText(text, options = {})
		{
			if (!Type.isStringFilled(text))
			{
				return [];
			}

			let tableNonce;
			if (Feature.isMarkdownParserEnabled)
			{
				// Single source of the render mode (P1); no converter rule reads feature flags itself.
				const renderMode = Feature.isMarkdownNativeRendererEnabled ? 'canonical' : 'fallback';
				// Per-render nonce for the canonical table token; the same nonce is shared by the token
				// producer (markdown converter) and its consumer (parserTable.decodeTable below).
				tableNonce = createMarkdownNonce();
				text = markdownConverter.decode(text, { renderMode, tableNonce });
			}
			text = parserDate.decode(text);
			text = parserContext.decode(text);
			if (!Type.isStringFilled(text))
			{
				return [];
			}

			// TODO: support bb code [chat]
			text = text.replaceAll(/\[chat=(imol\|)?(\d+)](.*?)\[\/chat]/gi, (whole, imol, chatId, text) => {
				if (imol)
				{
					return text;
				}

				return whole;
			});

			text = parserCommon.decodeNewLine(text);
			text = parserImage.decodeImageWithSize(text);
			text = parserUrl.prepareImageUrls(text);
			text = parserSmile.decodeSmile(text, options);
			text = parserMention.decode(text);
			text = parserAction.decodePut(text);
			text = parserAction.decodeSend(text);
			text = parserCall.simplifyPch(text);
			text = parserCall.decode(text);
			text = parserQuote.decodeCode(text);
			text = parserQuote.decodeArrowQuote(text);
			// Canonical table tokens -> Table elements. No-op in fallback / without a nonce (self-guarded).
			// Runs before decodeQuote (like decodeCode) so a token inside a quote becomes a placeholder the
			// quote body inlines, instead of being captured as the raw token; and before
			// decodeTextAroundQuotes, so the placeholder outside a quote is picked up as an element.
			text = parserTable.decodeTable(text, tableNonce);
			text = parserQuote.decodeQuote(text, options);
			text = parserImage.decodeIcon(text);
			text = parserQuote.decodeTextAroundQuotes(text);

			const elementList = parsedElements.getOrderedList(text);
			parsedElements.clean();
			repairMessageTextElements(elementList);

			return removeExtraNewLinesAroundBlocks(elementList);
		},

		/**
		 * Split the text of a builder text block into text and the structures the bubble draws as views of
		 * their own: a code block, a quote and a GFM table. A server quote between delimiter lines becomes
		 * quote lines in its place first, then canonical Markdown and the bubble's own steps in the bubble's
		 * order - code, arrow quote, table - and nothing else: a [quote] tag stays in the text, smileys and
		 * mentions are left to the native text path. The caller decides whether builder Markdown is on;
		 * this function reads no flags.
		 *
		 * @param {string} text
		 * @return {Array<{type: 'text', text: string} | {type: 'code', text: string}
		 *   | {type: 'quote-inactive', text: string} | {type: 'gfmTable', header: Array, rows: Array}>}
		 */
		decodeBuilderText(text)
		{
			if (!Type.isStringFilled(text))
			{
				return [];
			}

			try
			{
				const tableNonce = createMarkdownNonce();
				// A builder table takes the width of its widest row so no cell is lost; the bubble keeps the
				// header's width.
				const flattened = flattenCodeInBuilderQuotes(serverQuotesToBuilderQuoteLines(text));
				let decoded = flattened.restore(markdownConverter.decode(flattened.text, {
					renderMode: 'canonical',
					tableNonce,
					padTablesToWidestRow: true,
				}));
				decoded = parserQuote.decodeCode(decoded);
				decoded = parserQuote.decodeArrowQuote(decoded);
				decoded = parserTable.decodeTable(decoded, tableNonce);
				decoded = parserQuote.decodeTextAroundQuotes(decoded);

				return trimTextAroundBuilderBlocks(parsedElements.getOrderedList(decoded))
					.map((element) => {
						if (element.type === Table.getType())
						{
							return { type: BUILDER_TABLE_TYPE, header: element.header, rows: element.rows };
						}

						return { type: element.type, text: flattened.reveal(element.text ?? '') };
					});
			}
			finally
			{
				parsedElements.clean();
			}
		},

		/**
		 * Canonical Markdown for a builder field drawn as one text view (a card description, a folded text
		 * block): a table, a code block and a quote stay as typed, since the view cannot draw them.
		 *
		 * @param {string} text
		 * @return {string}
		 */
		decodeBuilderRichText(text)
		{
			return markdownConverter.decode(text, { renderMode: 'canonical', keepStructures: true });
		},

		/**
		 * Canonical inline Markdown for a short builder field: a list item, a key-value table cell.
		 *
		 * @param {string} text
		 * @return {string}
		 */
		decodeBuilderInlineText(text)
		{
			return markdownConverter.decodeInline(text, { renderMode: 'canonical' });
		},

		decodeTextForAttachBlock(text)
		{
			if (!Type.isStringFilled(text))
			{
				return [];
			}

			let blockText = text;
			blockText = parserCommon.collapseDuplicateBreaks(blockText);
			blockText = parserCommon.decodeNewLine(blockText);
			blockText = parserMention.decode(blockText);
			blockText = parserAction.decodePut(blockText);
			blockText = parserAction.decodeSend(blockText);
			blockText = parserCall.simplifyPch(blockText);
			blockText = parserCall.decode(blockText);

			return blockText;
		},

		/**
		 * @param {MessagesModelState} modelMessage
		 * @param {Array<FilesModelState> | null} [messageFiles]
		 * @return {string|*}
		 */
		simplifyMessage(modelMessage, messageFiles = null)
		{
			const contactPreviewText = this.getContactPreviewText(modelMessage);
			if (contactPreviewText !== null)
			{
				return contactPreviewText;
			}

			if (!messageFiles)
			{
				messageFiles = serviceLocator.get('core').getStore().getters['messagesModel/getMessageFiles'](modelMessage.id);
			}

			if (this.isBlockWithoutText(modelMessage))
			{
				return `[${Loc.getMessage('IMMOBILE_PARSER_EMOJI_TYPE_ATTACH')}]`;
			}

			return this.simplify({
				text: modelMessage.text,
				attach: modelMessage.params && modelMessage.params.ATTACH ? modelMessage.params.ATTACH : false,
				files: messageFiles,
				sticker: Type.isPlainObject(modelMessage.stickerParams),
			});
		},

		simplify(config)
		{
			if (!Type.isPlainObject(config))
			{
				Logger.error('parser.simplify: the first parameter must be a object', config);

				return 'parser.simplify: the first parameter must be a parameter object';
			}

			let {
				text,
			} = config;
			const {
				attach = false,
				files = false,
				replaces = [],
				showIconIfEmptyText = true,
				showPhraseMessageWasDeleted = true,
				showFilePrefix = false,
				sticker = false,
				isReplaceNewLine = true,
			} = config;

			if (!Type.isString(text))
			{
				text = Type.isNumber(text) ? text.toString() : '';
			}

			if (!text || sticker)
			{
				text = parserEmoji.addIconToShortText({ text, attach, files, showFilePrefix, sticker });

				return text.trim();
			}

			text = text.trim();

			if (isReplaceNewLine)
			{
				text = parserCommon.simplifyNewLine(text, '\n');
			}

			if (Feature.isMarkdownParserEnabled)
			{
				text = markdownConverter.simplify(text);
			}
			text = parserSlashCommand.simplify(text);
			text = parserQuote.simplifyArrowQuote(text);
			text = parserQuote.simplifyQuote(text);
			text = parserQuote.simplifyCode(text);
			text = parserAction.simplifyPut(text);
			text = parserAction.simplifySend(text);
			text = parserMention.simplify(text);
			text = parserFont.simplify(text);
			text = parserLines.simplify(text);
			text = parserCall.simplify(text);
			text = parserImage.simplifyLink(text);
			text = parserImage.simplifyIcon(text);
			text = parserImage.simplifyImage(text);
			text = parserUrl.simplify(text);
			text = parserDisk.simplify(text);

			if (isReplaceNewLine)
			{
				text = parserCommon.simplifyNewLine(text);
			}

			text = parserEmoji.addIconToShortText({
				text,
				attach,
				files,
				showFilePrefix,
			});

			text = parserContext.simplify(text);
			text = parserDate.simplify(text);

			if (text.length === 0 && showPhraseMessageWasDeleted)
			{
				text = Loc.getMessage('IMMOBILE_PARSER_MESSAGE_DELETED');
			}

			return text.trim();
		},

		prepareCopy(modelMessage)
		{
			let text = modelMessage.text;
			text = parserContext.simplify(text);
			text = parserUrl.simplify(text);
			text = parserUrl.removeBR(text);

			return text;
		},

		/**
		 * @param {MessagesModelState} modelMessage
		 * @return {*}
		 */
		prepareQuote(modelMessage)
		{
			const contactPreviewText = this.getContactPreviewText(modelMessage, true);
			if (contactPreviewText !== null)
			{
				return contactPreviewText;
			}

			const {
				id,
				params,
				stickerParams,
			} = modelMessage;
			let {
				text,
			} = modelMessage;

			const attach = params.ATTACH || false;
			const files = serviceLocator.get('core').getStore().getters['messagesModel/getMessageFiles'](id);

			if (this.isBlockWithoutText(modelMessage))
			{
				return `[${Loc.getMessage('IMMOBILE_PARSER_EMOJI_TYPE_ATTACH')}]`;
			}
			text = text.trim();

			if (Feature.isMarkdownParserEnabled)
			{
				// Markdown has to be converted BEFORE the body is wrapped into the quote (same order
				// as web im). Otherwise its block constructs are re-parsed inside the assembled quote,
				// where a `---`/`----` line turns the quote header (author/date/context) into a setext
				// heading and decodeQuote loses the author, the date and the link to the message.
				// A Markdown blockquote is left to the block rules on purpose: they turn `>` into the
				// BB-quote sign, which simplifyArrowQuote below replaces with the quote label - the
				// same two steps web im runs, so a quoted quote reads as a quote and not as plain text.
				// The quote body is baked into the message text by the sender, so unlike
				// decodeMessageFromText it cannot adapt to the reader's build. It follows the server
				// rollout flag alone, without the native-capability term: the portal picks one
				// contract for every reader, which is what keeps the quote identical to web im.
				const renderMode = Feature.isMarkdownNativeRendererAvailable ? 'canonical' : 'fallback';
				text = markdownConverter.simplify(text, { renderMode });
			}

			text = parserMention.simplify(text);
			text = parserCall.simplify(text);
			text = parserLines.simplify(text);
			text = parserCommon.simplifyBreakLine(text, '\n');
			text = parserCommon.simplifyNbsp(text);
			text = parserUrl.removeSimpleUrlTag(text);
			text = parserContext.simplify(text);
			text = parserQuote.simplifyCode(text, ' ');
			text = parserQuote.simplifyQuote(text, ' ');
			text = parserQuote.simplifyArrowQuote(text, ' ');
			text = parserEmoji.addIconToShortText({
				text,
				attach,
				files,
				showFilePrefix: false,
				sticker: Type.isPlainObject(stickerParams),
			});
			text = parserQuote.truncateDoubleLineBreak(text);

			return text.trim();
		},

		getContactPreviewText(modelMessage, includeCaption = false)
		{
			if (modelMessage.params?.componentId !== MessageComponent.contact)
			{
				return null;
			}

			const params = modelMessage.params?.COMPONENT_PARAMS ?? {};
			const firstName = Type.isStringFilled(params.firstName) ? params.firstName.trim() : '';
			const lastName = Type.isStringFilled(params.lastName) ? params.lastName.trim() : '';
			const phone = Type.isArrayFilled(params.phones) && Type.isString(params.phones[0])
				? params.phones[0].trim()
				: '';
			const name = [lastName, firstName].filter(Boolean).join(' ');
			const previewText = [name, phone].filter(Boolean).join('\n');
			if (!includeCaption || previewText === '')
			{
				return previewText;
			}

			const cardLine = name === '' ? phone : `${name}, ${phone}`;
			const cardLineSuffix = `\n${cardLine}`;
			const caption = modelMessage.text?.endsWith(cardLineSuffix)
				? modelMessage.text.slice(0, -cardLineSuffix.length)
				: '';

			return [caption, previewText].filter(Boolean).join('\n');
		},

		/**
		 * @param {string} text
		 * @return {string[]}
		 */
		splitByUrlTag(text)
		{
			return parserUrl.splitByUrlTag(text);
		},

		/**
		 * @param {string} part
		 * @return {boolean}
		 */
		isUrlTag(part)
		{
			return parserUrl.isUrlTag(part);
		},

		/**
		 * @param {MessagesModelState} modelMessage
		 * @return {boolean}
		 */
		isBlockWithoutText(modelMessage)
		{
			return Type.isPlainObject(modelMessage.block)
				&& Type.isArrayFilled(modelMessage.block?.elements)
				&& !Type.isStringFilled(modelMessage.text);
		},
	};

	module.exports = {
		parser,
	};
});

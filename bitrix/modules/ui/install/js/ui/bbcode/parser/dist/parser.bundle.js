/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, ui_bbcode_astProcessor, ui_bbcode_model, ui_bbcode_encoder, ui_linkParser) {
	'use strict';

	function getByIndex(array, index) {
		if (!main_core.Type.isArray(array)) {
			throw new TypeError('array is not a array');
		}
		if (!main_core.Type.isInteger(index)) {
			throw new TypeError('index is not a integer');
		}
		const preparedIndex = index;
		return array[preparedIndex];
	}

	class ParserScheme extends ui_bbcode_model.BBCodeScheme {
		getTagScheme(tagName) {
			return new ui_bbcode_model.BBCodeTagScheme({
				name: 'any'
			});
		}
		isAllowedTag(tagName) {
			return true;
		}
		isChildAllowed(parent, child) {
			return true;
		}
	}

	// How the reader links the addresses of a text: the converters that predict its links read the rule from here.

	// The reader leaves the text inside these as it is.
	const UNLINKED_TAGS = new Set(['url', 'img', 'video', 'code', 'icode']);

	// Tag values both conversion directions agree on.
	const CODE_LANGUAGE_REGEX = /^[\w#+.-]{1,32}$/;
	const CELL_SPAN_REGEX = /^[1-9]\d{0,3}$/;
	const IMAGE_SIZE_REGEX = /^[1-9]\d{0,4}$/;
	// The tokenizer strips one such pair of quotes from a tag value.
	const WRAPPING_QUOTES_REGEX = /^["'].*["']$/;

	const TAG_REGEX_GS = /\[(\/)?((?!\d)\w+|\*)(?=]|=|\s)(.*?)]/gs;

	// The start of a named attribute with a value in quotes, as in alt="…" or alt='…'
	const QUOTED_ATTRIBUTE_START_REGEX = /^([^ =]+)=(["'])/;
	const QUOTE_ENTITY = '&#34;';
	const LF = '\n';
	const CR = '\r';
	const CRLF = '\r\n';
	const LINE_SEPARATOR = '\u2028';
	const PARAGRAPH_SEPARATOR = '\u2029';
	const TAB = '\t';

	// The tokenizer keeps the content of these tags as text.
	// Nested tags of the same name are counted, so the content ends at the matching closing tag.
	const NESTING_RAW_TAGS = new Set(['code']);

	// The tokenizer keeps the content of these tags as text too, but they do not nest:
	// the content ends at the nearest closing tag.
	// Without a closing tag further on the opening tag is kept as text,
	// so that it does not take the rest of the document as its content.
	// Each maps to the regular expression of its closing tag, which takes whatever TAG_REGEX_GS takes for one:
	// a space or a value after the name, as in [/icode ], still closes the tag.
	const NON_NESTING_RAW_TAGS = new Map([['icode', /\[\/icode(?=]|=|\s).*?]/gis]]);
	/**
	 * Finds the nearest closing tag of a non-nesting raw tag from an index on. The text is searched only when such a
	 * closing tag is ahead, and the caller goes on after the one found, so each part of the text is searched once and
	 * many unclosed tags are found in linear time.
	 */
	function createClosingTagFinder(bbcode) {
		const lastIndexes = new Map();
		return (name, from) => {
			const closingTagRegex = NON_NESTING_RAW_TAGS.get(name);
			if (!lastIndexes.has(name)) {
				let lastIndex = -1;
				// matchAll starts where the expression stopped last time, and exec below moves it
				closingTagRegex.lastIndex = 0;
				for (const match of bbcode.matchAll(closingTagRegex)) {
					lastIndex = match.index;
				}
				lastIndexes.set(name, lastIndex);
			}
			if (lastIndexes.get(name) < from) {
				return null;
			}
			closingTagRegex.lastIndex = from;
			return closingTagRegex.exec(bbcode);
		};
	}

	/**
	 * Where the tokenizer keeps the text raw, in order. The content of [code] ends at its matching closing tag, nested
	 * [code] counted, or runs to the end of the text. The content of [icode] ends at the nearest closing tag, and an
	 * [icode] without one further on is text itself. A reader that looks for tags in the source by itself skips these
	 * stretches to see the very tags the tokenizer does.
	 */
	function findRawContents(bbcode) {
		const contents = [];
		const findClosingTag = createClosingTagFinder(bbcode);
		let nesting = null;
		let skipUntil = 0;
		for (const match of bbcode.matchAll(TAG_REGEX_GS)) {
			const [fullTag, slash, tagName] = match;
			const index = match.index;
			if (index < skipUntil) {
				continue;
			}
			const isOpeningTag = Boolean(slash) === false;
			const lowerCaseTagName = tagName.toLowerCase();
			if (nesting !== null) {
				if (lowerCaseTagName === nesting.name) {
					nesting.depth += isOpeningTag ? 1 : -1;
					if (nesting.depth === 0) {
						contents.push({
							open: nesting.open,
							start: nesting.start,
							end: index,
							close: index + fullTag.length
						});
						nesting = null;
					}
				}
				continue;
			}
			const start = index + fullTag.length;
			if (isOpeningTag && NESTING_RAW_TAGS.has(lowerCaseTagName)) {
				nesting = {
					name: lowerCaseTagName,
					open: index,
					start,
					depth: 1
				};
			} else if (isOpeningTag && NON_NESTING_RAW_TAGS.has(lowerCaseTagName)) {
				const closingTag = findClosingTag(lowerCaseTagName, start);
				if (closingTag) {
					skipUntil = closingTag.index + closingTag[0].length;
					contents.push({
						open: index,
						start,
						end: closingTag.index,
						close: skipUntil
					});
				}
			}
		}
		if (nesting !== null) {
			contents.push({
				open: nesting.open,
				start: nesting.start,
				end: bbcode.length,
				close: null
			});
		}
		return contents;
	}
	const isLinebreak = symbol => {
		return [LF, CRLF, CR, LINE_SEPARATOR, PARAGRAPH_SEPARATOR].includes(symbol);
	};
	const isTab = symbol => {
		return symbol === TAB;
	};
	class BBCodeTokenizer {
		static trimQuotes(value) {
			const source = String(value);
			if (WRAPPING_QUOTES_REGEX.test(source)) {
				return source.slice(1, -1);
			}
			return value;
		}
		static toLowerCase(value) {
			if (main_core.Type.isStringFilled(value)) {
				return value.toLowerCase();
			}
			return value;
		}
		tokenize(bbcode) {
			const tokens = [];
			const rawContents = findRawContents(bbcode);
			let rawContentIndex = 0;
			let lastIndex = 0;
			bbcode.replaceAll(TAG_REGEX_GS, (fullTag, slash, tagName, attrs, index) => {
				// The match is inside a raw content that is already tokenized.
				if (index < lastIndex) {
					return;
				}
				tokens.push(...this.parseText(bbcode.slice(lastIndex, index)));
				const isOpeningTag = Boolean(slash) === false;
				const lowerCaseTagName = BBCodeTokenizer.toLowerCase(tagName);
				const rawContent = rawContents[rawContentIndex];
				if (rawContent?.open === index) {
					rawContentIndex++;
					tokens.push(this.createOpenTagToken(lowerCaseTagName, attrs), ...this.parseText(bbcode.slice(rawContent.start, rawContent.end)));
					if (rawContent.close === null) {
						lastIndex = bbcode.length;
						return;
					}
					tokens.push({
						type: 'CLOSE_TAG',
						name: lowerCaseTagName
					});
					lastIndex = rawContent.close;
					return;
				}
				if (isOpeningTag && NON_NESTING_RAW_TAGS.has(lowerCaseTagName)) {
					// not closed further on: see NON_NESTING_RAW_TAGS
					tokens.push(...this.parseText(fullTag));
				} else if (isOpeningTag) {
					tokens.push(this.createOpenTagToken(lowerCaseTagName, attrs));
				} else {
					tokens.push({
						type: 'CLOSE_TAG',
						name: lowerCaseTagName
					});
				}
				lastIndex = index + fullTag.length;
			});
			if (lastIndex < bbcode.length) {
				const remainingText = bbcode.slice(lastIndex);
				tokens.push(...this.parseText(remainingText));
			}
			BBCodeTokenizer.markUnclosed(tokens);
			return tokens;
		}

		/** An opening tag, which markUnclosed tells to be closed or not once all the closing tags are known. */
		createOpenTagToken(lowerCaseTagName, attrs) {
			const attributes = this.parseAttributes(attrs);
			return {
				type: 'OPEN_TAG',
				name: lowerCaseTagName,
				value: attributes.value,
				attributes: Object.fromEntries(attributes.attributes),
				unclosed: true
			};
		}

		/**
		 * Marks as unclosed the opening tags without a closing tag of the same name further on.
		 * Only the tokenized closing tags count, not those inside the raw content of a tag.
		 */
		static markUnclosed(tokens) {
			const closedNames = new Set();
			for (let i = tokens.length - 1; i >= 0; i--) {
				const token = tokens[i];
				if (token.type === 'CLOSE_TAG') {
					closedNames.add(token.name);
				} else if (token.type === 'OPEN_TAG') {
					token.unclosed = !closedNames.has(token.name);
				}
			}
		}
		parseText(text) {
			const tokens = [];
			if (main_core.Type.isStringFilled(text)) {
				const regex = /\\r\\n|\\n|\\t|\\.|.|\r\n|[\n\r\u2028\u2029]|\t/g;
				const matches = [...text.matchAll(regex)];
				let textBuffer = '';
				for (const match of matches) {
					const char = match[0];
					if (isLinebreak(char)) {
						if (textBuffer) {
							tokens.push({
								type: 'TEXT',
								content: textBuffer
							});
							textBuffer = '';
						}
						tokens.push({
							type: 'LINEBREAK'
						});
					} else if (isTab(char)) {
						if (textBuffer) {
							tokens.push({
								type: 'TEXT',
								content: textBuffer
							});
							textBuffer = '';
						}
						tokens.push({
							type: 'TAB'
						});
					} else {
						textBuffer += char;
					}
				}
				if (textBuffer) {
					tokens.push({
						type: 'TEXT',
						content: textBuffer
					});
				}
			}
			return tokens;
		}
		parseAttributes(sourceAttributes) {
			const result = {
				value: '',
				attributes: []
			};
			if (main_core.Type.isStringFilled(sourceAttributes)) {
				if (sourceAttributes.startsWith('=')) {
					result.value = BBCodeTokenizer.trimQuotes(sourceAttributes.slice(1));
					return result;
				}
				const trimmedAttributes = sourceAttributes.trim();
				const quotedAttributes = BBCodeTokenizer.parseQuotedAttributes(trimmedAttributes);
				if (quotedAttributes !== null) {
					result.attributes = quotedAttributes;
					return result;
				}
				return trimmedAttributes.split(' ').filter(Boolean).reduce((acc, item) => {
					acc.attributes.push(BBCodeTokenizer.parseAttribute(item));
					return acc;
				}, result);
			}
			return result;
		}
		static parseAttribute(item) {
			const separatorIndex = item.indexOf('=');
			const key = separatorIndex === -1 ? item : item.slice(0, separatorIndex);
			const value = separatorIndex === -1 ? '' : item.slice(separatorIndex + 1);
			return [BBCodeTokenizer.toLowerCase(key), BBCodeTokenizer.trimQuotes(value)];
		}

		/**
		 * Reads the attributes separated by spaces, where a value in quotes, as in alt="a b", runs to the paired quote
		 * and may hold spaces. A value with a quote that is not closed is read up to the next space, as before.
		 * Returns null when there is no quoted value, so that the attributes are read the old way.
		 */
		static parseQuotedAttributes(source) {
			if (!source.includes('="') && !source.includes("='")) {
				return null;
			}
			const attributes = [];
			let index = 0;
			while (index < source.length) {
				if (source[index] === ' ') {
					index++;
					continue;
				}
				const rest = source.slice(index);
				const quotedStart = rest.match(QUOTED_ATTRIBUTE_START_REGEX);
				if (quotedStart) {
					const [start, key, quote] = quotedStart;
					const valueEnd = rest.indexOf(quote, start.length);
					if (valueEnd !== -1) {
						attributes.push([BBCodeTokenizer.toLowerCase(key), rest.slice(start.length, valueEnd).replaceAll(QUOTE_ENTITY, '"')]);
						index += valueEnd + 1;
						continue;
					}
				}
				const spaceIndex = rest.indexOf(' ');
				const item = spaceIndex === -1 ? rest : rest.slice(0, spaceIndex);
				attributes.push(BBCodeTokenizer.parseAttribute(item));
				index += item.length;
			}
			return attributes;
		}
	}

	// Address policy shared by text format converters: one set of schemes, and two levels of banned characters.

	// eslint-disable-next-line no-control-regex
	const UNESCAPABLE_ANYWHERE = /[\u0000-\u001F\u007F-\u009F\\]/u;
	const UNESCAPABLE_IN_A_TAG_VALUE = /["'<>\s]/u;
	// A renderer writes the value into an href as it stands, and a browser decodes the reference there: '/&#47;x' leads
	// to another host. A named reference without the semicolon decodes to nothing an address depends on.
	const CHARACTER_REFERENCE = /&(?:#|[a-z][\da-z]*;)/i;
	// A bracket is allowed as it stands, yet it closes the tag around it and its text entity starts a fragment.
	const ESCAPED_IN_A_TAG_VALUE = /["'<>\s[\]]/gu;
	const SCHEME = /^([a-z][\d+.a-z-]*):/i;
	const MAILTO = /^mailto:([^?]+)(?:\?(\S*))?$/i;
	const SINGLE_RECIPIENT = /^[^,@]+@[^,@]+$/;
	const RECIPIENT_FIELDS = new Set(['to', 'cc', 'bcc']);
	const WEB_AUTHORITY = /^https?:\/\/[^#/?]+/i;
	const ROOT_RELATIVE = /^\/(?!\/)/;
	// A link of these schemes names a host after '//': without one an application reads the rest its own way.
	const HOST_SCHEMES = new Set(['ftp', 'bitrix24']);
	// The one list of link schemes: what the converters link, the parser links and the editor imports and shows.
	const LINK_SCHEMES = new Set(['http', 'https', 'mailto', 'tel', 'sms', ...HOST_SCHEMES, 'skype', 'callto', 'magnet']);
	const HOST_AFTER_SLASHES = /^\/\/[^#/?]/;
	function isWebAddress(value) {
		if (!WEB_AUTHORITY.test(value)) {
			return false;
		}
		try {
			return new URL(value).hostname.length > 0;
		} catch {
			return false;
		}
	}
	function decode(value) {
		try {
			return decodeURIComponent(value);
		} catch {
			return null;
		}
	}

	// The mail client decodes the address and the field names before it reads the recipients out of them.
	function isSingleRecipientMail(value) {
		const [, address, query] = MAILTO.exec(value) ?? [];
		if (main_core.Type.isUndefined(address) || !SINGLE_RECIPIENT.test(decode(address) ?? '')) {
			return false;
		}
		return (query ?? '').split('&').every(field => {
			const name = decode(field.split('=')[0]);
			return !main_core.Type.isNull(name) && !RECIPIENT_FIELDS.has(name.toLowerCase());
		});
	}
	function hasTail(value, scheme) {
		return value.length > scheme.length + 1;
	}

	/**
	 * The scheme of the address, lowercased, when the address starts with one.
	 */
	function getScheme(value) {
		return SCHEME.exec(value)?.[1]?.toLowerCase() ?? null;
	}
	function isLinkScheme(scheme) {
		return LINK_SCHEMES.has(scheme);
	}

	/**
	 * The address starts with a scheme of a link and has something after it, after '//' when the scheme takes one.
	 * A scheme of a host link needs '//' and a host after it.
	 */
	function hasLinkScheme(value) {
		const scheme = getScheme(value);
		if (main_core.Type.isNull(scheme) || !isLinkScheme(scheme)) {
			return false;
		}
		const tail = value.slice(scheme.length + 1);
		if (HOST_SCHEMES.has(scheme)) {
			return HOST_AFTER_SLASHES.test(tail);
		}
		return (tail.startsWith('//') ? tail.slice(2) : tail).length > 0;
	}

	// Neither the import of the editor nor the html formatter keeps a link to an anchor.
	function isAllowedScheme(value, image) {
		const scheme = getScheme(value);
		if (main_core.Type.isNull(scheme)) {
			return ROOT_RELATIVE.test(value);
		}
		if (scheme === 'http' || scheme === 'https') {
			return isWebAddress(value);
		}
		if (image) {
			return (scheme === 'ftp' || scheme === 'blob') && hasTail(value, scheme);
		}

		// With several recipients the mail client may write to an address the reader did not see.
		if (scheme === 'mailto') {
			return isSingleRecipientMail(value);
		}
		return hasLinkScheme(value);
	}

	/**
	 * The address is allowed as the destination of a format that escapes its own punctuation, a Markdown
	 * link among them.
	 */
	function isAllowedDestination(value, image = false) {
		return value.length > 0 && !UNESCAPABLE_ANYWHERE.test(value) && isAllowedScheme(value, image);
	}

	/**
	 * The address is allowed as the value of a tag, where nothing is escaped: a quote, an angle bracket
	 * and a space reach whatever builds an href out of the value as they stand.
	 */
	function isAllowedUrl(value, image = false) {
		return !UNESCAPABLE_IN_A_TAG_VALUE.test(value) && !CHARACTER_REFERENCE.test(value) && isAllowedDestination(value, image);
	}

	/**
	 * Percent-escapes what the value of a tag cannot hold, so an address allowed as a destination becomes one allowed
	 * as a tag value and a browser still reads it as the same address. A control character stays for the policy to refuse:
	 * a browser drops a tab or a line break from an address, and its escape would not.
	 */
	function encodeTagValue(value) {
		return value.replaceAll(ESCAPED_IN_A_TAG_VALUE, character => {
			if (UNESCAPABLE_ANYWHERE.test(character)) {
				return character;
			}
			return character === "'" ? '%27' : encodeURIComponent(character);
		});
	}

	// eslint-disable-next-line no-control-regex
	const ATTRIBUTE_WHITESPACES = /[\u0000-\u0020\u00A0\u1680\u180E\u2000-\u2029\u205F\u3000]/g;
	// A scheme of a link is checked against the list of the url policy, the rest of the schemes here as before.
	const SAFE_URL = /^(?:ftps:|[^a-z]|[+.a-z-]+(?:[^+.:a-z-]|$))/i;
	function sanitizeUrl(url) {
		if (!main_core.Type.isStringFilled(url)) {
			return '';
		}
		const normalizedUrl = url.replaceAll(ATTRIBUTE_WHITESPACES, '');
		const scheme = getScheme(normalizedUrl);
		if (!main_core.Type.isNull(scheme) && isLinkScheme(scheme)) {
			return hasLinkScheme(normalizedUrl) ? normalizedUrl : '';
		}
		return SAFE_URL.test(normalizedUrl) ? normalizedUrl : '';
	}

	function validateUrl(url, allowDomainRelativeUrl = true) {
		if (!main_core.Type.isString(url)) {
			return false;
		}
		if (allowDomainRelativeUrl && url.startsWith('/')) {
			return true;
		}
		return hasLinkScheme(url);
	}

	// No lookbehind: JavaScriptCore before iOS 16.4 fails to parse it in the mobile copy.
	// The end check follows the scheme, so text that does not start with one is rejected without being read.
	const URL_REGEX = /^((https?:\/\/(www\.)?)|(www\.))(?![\S\s]*[%()+.:\]-]$)[\w#%+.:=@~-]{1,256}\.[\d()A-Za-z]{1,6}\b([\w#%&()+./:=?@[\]~-]*)$/;
	const URL_PREFIXES = ['http://', 'https://', 'www.'];

	// JavaScriptCore fails an anchored pattern in time that grows with the text, so the prefix is checked without one.
	function isUrl(value) {
		return URL_PREFIXES.some(prefix => value.startsWith(prefix)) && URL_REGEX.test(value);
	}

	function validateImageUrl(url) {
		return /^(http:|https:|ftp:|blob:|\/)/i.test(url);
	}

	function validateVideoUrl(url) {
		return /^(http:|https:|\/)/i.test(url);
	}

	// Diagnostic codes shared by text format converters: a code names the event, the node name tells what was lost.

	/**
	 * The conversion produced a result, and something of the source did not reach it.
	 */

	/**
	 * A budget was exceeded, and the conversion produced nothing. Both ends of a conversion are bounded:
	 * what it reads (`source-length`, `node-count`, `depth`) and what it writes (`output-nodes`,
	 * `output-length`), so a caller tells "too much came in" from "too much came out".
	 */

	const lossCodes = new Set(['formatting-dropped', 'metadata-dropped', 'structure-simplified', 'literal-fallback', 'unsafe-url']);

	/**
	 * The code stands for a loss inside a result rather than for a refusal to produce one.
	 */
	function isConversionLossCode(code) {
		return lossCodes.has(code);
	}

	// Budget shared by text format converters, named after the unit it counts and the side it bounds.

	const conversionBudget = {
		maxCharactersRead: 100_000,
		// Larger than the read budget: one source node becomes markup plus its text.
		maxCharactersWritten: 500_000,
		maxTreeNodes: 10000,
		maxNestingLevels: 64
	};

	const parserScheme = new ParserScheme();
	const linkParser = new ui_linkParser.LinkParser();

	// The model writes & as &#38; only in front of an entity that would be decoded, as in &#38;#34;
	const AMPERSAND_ENTITY_REGEX = /&#38;(?=(?:#(?:34|38|60|62|91|93)|quot|amp|lt|gt|apos);)/g;
	function getLastListTokenIndex(stack) {
		for (let i = stack.length - 1; i >= 0; i--) {
			if (stack[i].name.toLowerCase() === 'list') {
				return stack[i].tokenIndex;
			}
		}
		return -1;
	}
	function popAndClose(stack, result) {
		const entry = stack.pop();
		if (!entry) {
			return;
		}
		const token = result[entry.tokenIndex];
		if (token?.type === 'OPEN_TAG') {
			token.unclosed = false;
		}
		result.push({
			type: 'CLOSE_TAG',
			name: entry.name,
			autoClosed: true
		});
	}
	function closeUnclosedBeforeBlock(stack, result) {
		while (stack.length > 0) {
			const topOfStack = stack[stack.length - 1];
			const tokenInResult = result[topOfStack.tokenIndex];
			if (tokenInResult?.type === 'OPEN_TAG' && tokenInResult.unclosed === true) {
				if (topOfStack.name === '*' && topOfStack.nearestListTokenIndex !== -1) {
					break;
				}
				popAndClose(stack, result);
			} else {
				break;
			}
		}
	}
	function closePreviousListItem(stack, result, lastListIdx) {
		let prevStarIndex = -1;
		for (let i = stack.length - 1; i >= 0; i--) {
			if (stack[i].name === '*' && stack[i].nearestListTokenIndex === lastListIdx) {
				prevStarIndex = i;
				break;
			}
		}
		if (prevStarIndex !== -1) {
			while (stack.length - 1 >= prevStarIndex) {
				popAndClose(stack, result);
			}
		}
	}
	function appendTokens(parser, result, tokens) {
		const stack = [result];
		const wasOpened = [];
		let level = 0;
		tokens.forEach(token => {
			const parent = stack[level];
			switch (token.type) {
				case 'OPEN_TAG':
					{
						const tagScheme = parser.getScheme().getTagScheme(token.name);
						const isVoidTag = tagScheme && tagScheme.isVoid();
						if (isVoidTag) {
							const voidNode = parserScheme.createElement({
								name: token.name,
								value: parser.getEncoder().decodeAttribute(token.value),
								attributes: parser.decodeAttributes(token.attributes)
							});
							voidNode.setScheme(parser.getScheme());
							// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods -- a BBCode node, not a DOM one
							parent.appendChild(voidNode);
						} else if (token.unclosed) {
							// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods -- a BBCode node, not a DOM one
							parent.appendChild(parserScheme.createText(`[${token.name}]`));
						} else {
							const currentNode = parserScheme.createElement({
								name: token.name,
								value: parser.getEncoder().decodeAttribute(token.value),
								attributes: parser.decodeAttributes(token.attributes)
							});

							// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods -- a BBCode node, not a DOM one
							parent.appendChild(currentNode);
							wasOpened.push(token.name);
							stack.push(currentNode);
							level++;
						}
						break;
					}
				case 'CLOSE_TAG':
					{
						if (wasOpened.includes(token.name)) {
							const openedTagIndex = wasOpened.indexOf(token.name);
							wasOpened.splice(openedTagIndex, 1);
							stack.pop();
							level--;
						} else {
							// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods -- a BBCode node, not a DOM one
							parent.appendChild(parserScheme.createText(`[/${token.name}]`));
						}
						break;
					}
				case 'TEXT':
					{
						// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods -- a BBCode node, not a DOM one
						parent.appendChild(parserScheme.createText({
							content: parser.getEncoder().decodeText(token.content)
						}));
						break;
					}
				case 'LINEBREAK':
					{
						// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods -- a BBCode node, not a DOM one
						parent.appendChild(parserScheme.createNewLine());
						break;
					}
				case 'TAB':
					{
						// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods -- a BBCode node, not a DOM one
						parent.appendChild(parserScheme.createTab());
						break;
					}
			}
		});
	}

	/**
	 * Puts the linked nodes in place of the text nodes they come from, one rebuild of the child list per parent:
	 * replacing the text nodes one by one walks the whole child list of the parent every time, which costs a square
	 * of the number of lines in a text. The nodes are still parser scheme nodes here, which allows every child and
	 * converts none, so a rebuilt list holds the same nodes as a list replaced node by node.
	 */
	function replaceLinkedNodes(linkedNodes) {
		const parents = new Set();
		linkedNodes.forEach((nodes, node) => {
			if (node.hasParent()) {
				parents.add(node.getParent());
			}
		});
		parents.forEach(parent => {
			parent.setChildren(parent.getChildren().flatMap(child => {
				return linkedNodes.get(child) ?? child;
			}));
		});
	}
	class BBCodeParser {
		allowedLinkify = true;
		allowedNormalize = true;
		constructor(options = {}) {
			if (options.scheme) {
				this.setScheme(options.scheme);
			} else {
				this.setScheme(new ui_bbcode_model.DefaultBBCodeScheme());
			}
			if (main_core.Type.isFunction(options.onUnknown)) {
				this.setOnUnknown(options.onUnknown);
			} else {
				this.setOnUnknown(BBCodeParser.defaultOnUnknownHandler);
			}
			if (options.encoder instanceof ui_bbcode_encoder.BBCodeEncoder) {
				this.setEncoder(options.encoder);
			} else {
				this.setEncoder(new ui_bbcode_encoder.BBCodeEncoder());
			}
			if (main_core.Type.isBoolean(options.linkify)) {
				this.setIsAllowedLinkify(options.linkify);
			}
			if (main_core.Type.isBoolean(options.normalize)) {
				this.setIsAllowedNormalize(options.normalize);
			}
		}
		setScheme(scheme) {
			this.scheme = scheme;
		}
		getScheme() {
			return this.scheme;
		}
		setOnUnknown(handler) {
			if (!main_core.Type.isFunction(handler)) {
				throw new TypeError('handler is not a function');
			}
			this.onUnknownHandler = handler;
		}
		getOnUnknownHandler() {
			return this.onUnknownHandler;
		}
		setEncoder(encoder) {
			if (encoder instanceof ui_bbcode_encoder.BBCodeEncoder) {
				this.encoder = encoder;
			} else {
				throw new TypeError('encoder is not BBCodeEncoder instance');
			}
		}
		getEncoder() {
			return this.encoder;
		}
		setIsAllowedLinkify(value) {
			this.allowedLinkify = Boolean(value);
		}
		isAllowedLinkify() {
			return this.allowedLinkify;
		}
		setIsAllowedNormalize(value) {
			this.allowedNormalize = Boolean(value);
		}
		isAllowedNormalize() {
			return this.allowedNormalize;
		}
		canBeLinkified(node) {
			if (node.getName() === '#text') {
				const inNotAllowedNode = [...UNLINKED_TAGS].some(name => {
					return Boolean(ui_bbcode_astProcessor.AstProcessor.findParentNodeByName(node, name));
				});
				return !inNotAllowedNode;
			}
			return false;
		}
		static defaultOnUnknownHandler(node, scheme) {
			if (node.getType() === ui_bbcode_model.BBCodeNode.ELEMENT_NODE) {
				const nodeName = node.getName();
				if (['left', 'center', 'right', 'justify'].includes(nodeName)) {
					const newNode = scheme.createElement({
						name: 'p'
					});
					node.replace(newNode);
					newNode.setChildren(node.getChildren());
				} else if (['background', 'color', 'size'].includes(nodeName)) {
					const newNode = scheme.createElement({
						name: 'b'
					});
					node.replace(newNode);
					newNode.setChildren(node.getChildren());
				} else if (['span', 'font'].includes(nodeName)) {
					const fragment = scheme.createFragment({
						children: node.getChildren()
					});
					node.replace(fragment);
				} else {
					const openingTag = node.getOpeningTag();
					const closingTag = node.getClosingTag();
					node.replace(scheme.createText(openingTag), ...node.getChildren(), scheme.createText(closingTag));
				}
			}
		}
		decodeAttributes(sourceAttributes) {
			if (main_core.Type.isArrayFilled(sourceAttributes)) {
				return sourceAttributes.map(([key, value]) => {
					return [key, this.decodeAttributeValue(value)];
				});
			}
			if (main_core.Type.isPlainObject(sourceAttributes)) {
				return Object.fromEntries(Object.entries(sourceAttributes).map(([key, value]) => {
					return [key, this.decodeAttributeValue(value)];
				}));
			}
			return sourceAttributes;
		}
		decodeAttributeValue(value) {
			// &#38; goes last, so that a literal entity written by the model as &#38;#34; stays &#34;
			return this.getEncoder().decodeAttribute(value).replaceAll('&#34;', '"').replaceAll('&#60;', '<').replaceAll('&#62;', '>').replaceAll(AMPERSAND_ENTITY_REGEX, '&');
		}
		normalizeTokens(tokens) {
			const result = [];
			const stack = [];
			for (const token of tokens) {
				if (token.type === 'OPEN_TAG') {
					const {
						name,
						value = '',
						attributes = {},
						unclosed = false
					} = token;
					const tagScheme = this.getScheme().getTagScheme(name);
					const isVoid = tagScheme && tagScheme.isVoid();
					const isBlock = tagScheme && tagScheme.hasGroup('#block');
					if (isBlock) {
						closeUnclosedBeforeBlock(stack, result);
					}
					let shouldAddToStack = !isVoid;
					if (name === '*') {
						const lastListIdx = getLastListTokenIndex(stack);
						if (lastListIdx === -1) {
							shouldAddToStack = false;
						} else {
							closePreviousListItem(stack, result, lastListIdx);
						}
					}
					result.push({
						type: 'OPEN_TAG',
						name,
						value,
						attributes: {
							...attributes
						},
						unclosed
					});
					if (shouldAddToStack) {
						stack.push({
							name,
							tokenIndex: result.length - 1,
							nearestListTokenIndex: getLastListTokenIndex(stack)
						});
					}
				} else if (token.type === 'CLOSE_TAG') {
					const {
						name
					} = token;
					let matchIdx = -1;
					for (let i = stack.length - 1; i >= 0; i--) {
						if (stack[i].name === name) {
							matchIdx = i;
							break;
						}
					}
					if (matchIdx === -1) {
						result.push({
							type: 'CLOSE_TAG',
							name,
							orphaned: true
						});
					} else {
						while (stack.length - 1 > matchIdx) {
							popAndClose(stack, result);
						}
						stack.pop();
						result.push({
							type: 'CLOSE_TAG',
							name
						});
					}
				} else {
					result.push(token);
				}
			}
			while (stack.length > 0) {
				popAndClose(stack, result);
			}
			return result;
		}
		parse(bbcode) {
			const result = parserScheme.createRoot();
			const tokenizer = new BBCodeTokenizer();
			let tokens = tokenizer.tokenize(bbcode);
			if (this.isAllowedNormalize()) {
				tokens = this.normalizeTokens(tokens);
			}
			appendTokens(this, result, tokens);
			const getFinalLineBreaksIndexes = node => {
				let skip = false;
				return node.getChildren().reduceRight((acc, child, index) => {
					if (!skip && child.getName() === '#linebreak') {
						acc.push(index);
					} else if (!skip && child.getName() !== '#tab') {
						skip = true;
					}
					return acc;
				}, []);
			};
			const linkedNodes = new Map();
			ui_bbcode_model.BBCodeNode.flattenAst(result).forEach(node => {
				if (node.getName() === '*') {
					const finalLinebreaksIndexes = getFinalLineBreaksIndexes(node);
					if (finalLinebreaksIndexes.length === 1) {
						node.setChildren(node.getChildren().slice(0, getByIndex(finalLinebreaksIndexes, 0)));
					}
					if (finalLinebreaksIndexes.length > 1 && (finalLinebreaksIndexes & 2) === 0) {
						node.setChildren(node.getChildren().slice(0, getByIndex(finalLinebreaksIndexes, 0)));
					}
				}
				if (this.isAllowedLinkify() && this.canBeLinkified(node)) {
					const content = node.toString({
						encode: false
					});
					const linkTokens = linkParser.parse(content);
					const nodes = linkTokens.map(token => {
						if (token.type === 'text') {
							return parserScheme.createText(token.value);
						}
						return parserScheme.createElement({
							name: 'url',
							value: token.href,
							children: [parserScheme.createText(token.value)]
						});
					});
					linkedNodes.set(node, nodes);
				}
			});
			replaceLinkedNodes(linkedNodes);
			ui_bbcode_model.BBCodeNode.flattenAst(result).forEach(node => {
				const tagScheme = this.getScheme().getTagScheme(node);
				if (tagScheme) {
					tagScheme.runOnParseHandler(node);
				}
			});
			result.setScheme(this.getScheme(), this.getOnUnknownHandler());
			return result;
		}
	}

	exports.BBCodeParser = BBCodeParser;
	exports.CELL_SPAN_REGEX = CELL_SPAN_REGEX;
	exports.CODE_LANGUAGE_REGEX = CODE_LANGUAGE_REGEX;
	exports.IMAGE_SIZE_REGEX = IMAGE_SIZE_REGEX;
	exports.UNLINKED_TAGS = UNLINKED_TAGS;
	exports.URL_REGEX = URL_REGEX;
	exports.WRAPPING_QUOTES_REGEX = WRAPPING_QUOTES_REGEX;
	exports.conversionBudget = conversionBudget;
	exports.encodeTagValue = encodeTagValue;
	exports.findRawContents = findRawContents;
	exports.isAllowedDestination = isAllowedDestination;
	exports.isAllowedUrl = isAllowedUrl;
	exports.isConversionLossCode = isConversionLossCode;
	exports.isUrl = isUrl;
	exports.sanitizeUrl = sanitizeUrl;
	exports.validateImageUrl = validateImageUrl;
	exports.validateUrl = validateUrl;
	exports.validateVideoUrl = validateVideoUrl;

})(this.BX.UI.BBCode = this.BX.UI.BBCode || {}, BX, BX.UI.BBCode, BX.UI.BBCode, BX.UI.BBCode, BX.UI.LinkParser);
//# sourceMappingURL=parser.bundle.js.map

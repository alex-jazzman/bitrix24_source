/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
this.BX.UI.BBCode = this.BX.UI.BBCode || {};
(function (exports, ui_bbcode_formatter, main_core, ui_bbcode_parser, ui_bbcode_model, ui_linkParser) {
	'use strict';

	class MarkdownFormatError extends Error {
		code;
		diagnostics;
		constructor(result) {
			super(result.status);
			this.name = 'MarkdownFormatError';
			this.code = result.status;
			this.diagnostics = result.diagnostics;
		}
	}

	class FormatFailure extends Error {
		status;
		constructor(status) {
			super(status);
			this.status = status;
		}
	}

	class FormatState {
		limits;
		#diagnostics = new Map();
		lossy = false;
		#sourceLength = 0;
		constructor(limits) {
			this.limits = limits;
		}
		consumeSource(value, node) {
			this.#sourceLength += value.length;
			if (this.#sourceLength > this.limits.maxSourceLength) {
				this.fail('source-length', node);
			}
		}
		add(code, node = null) {
			const previous = this.#diagnostics.get(code);
			if (previous) {
				previous.count++;
				if (node && (main_core.Type.isNull(previous.nodeIndex) || node.index < previous.nodeIndex)) {
					previous.nodeIndex = node.index;
					previous.nodeName = node.name.slice(0, 64);
				}
			} else {
				this.#diagnostics.set(code, {
					code,
					nodeIndex: node?.index ?? null,
					nodeName: node?.name.slice(0, 64) ?? null,
					count: 1
				});
			}
			if (ui_bbcode_parser.isConversionLossCode(code)) {
				this.lossy = true;
			}
		}
		absorb(other, node) {
			this.#sourceLength += other.#sourceLength;
			for (const diagnostic of other.#diagnostics.values()) {
				const previous = this.#diagnostics.get(diagnostic.code);
				if (previous) {
					previous.count += diagnostic.count;
					if (!main_core.Type.isNull(diagnostic.nodeIndex) && (main_core.Type.isNull(previous.nodeIndex) || diagnostic.nodeIndex < previous.nodeIndex)) {
						previous.nodeIndex = diagnostic.nodeIndex;
						previous.nodeName = diagnostic.nodeName;
					}
				} else {
					this.#diagnostics.set(diagnostic.code, {
						...diagnostic
					});
				}
			}
			this.lossy ||= other.lossy;
			if (this.#sourceLength > this.limits.maxSourceLength) {
				this.fail('source-length', node);
			}
		}
		fail(code, node = null) {
			this.add(code, node);
			throw new FormatFailure(code === 'invalid-source' ? 'invalid-source' : 'limit-exceeded');
		}
		diagnostics() {
			return [...this.#diagnostics.values()].sort((left, right) => (left.nodeIndex ?? -1) - (right.nodeIndex ?? -1));
		}
	}

	const styleNames = new Set(['b', 'i', 's', 'u']);
	const styleFlags = {
		b: 1,
		i: 2,
		s: 4,
		u: 8
	};
	const supportedNames = new Set(['#root', '#fragment', '#text', '#linebreak', '#tab', 'b', 'i', 's', 'u', 'url', 'img', 'video', 'icode', 'user', 'project', 'department']);
	const mentionNames = new Set(['user', 'project', 'department']);
	const tableCellNames = new Set(['#text', '#tab', 'b', 'i', 's', 'u', 'url', 'img', 'icode', 'user', 'project', 'department']);

	function normalizeLines(value) {
		return value.replaceAll(/\r\n?/g, '\n');
	}
	const escapedBrackets = {
		label: '[]',
		opening: '[',
		none: ''
	};
	function* escapeText(value, previousText = '', escapePunctuation = true, brackets = 'label') {
		const lineStart = previousText === '' || previousText.endsWith('\n');
		const setext = lineStart && /^=+[\t ]*$/.test(value);
		const heading = lineStart && /^#{1,6}(?=[\t ]|$)/.test(value);
		const ordinalDelimiter = lineStart ? value.match(/^\d+[).](?=[\t ]|$)/)?.[0].length : undefined;
		const unorderedMarker = lineStart && /^[*+-](?=[\t ]|$)/.test(value);
		const dashLine = lineStart && value.includes('-') && /^[\t :-]*$/.test(value);
		const imageMarker = lineStart && value.startsWith('![');
		let offset = 0;
		for (const character of value) {
			offset += character.length;
			switch (character) {
				case '<':
					yield '&lt;';
					break;
				case '>':
					yield '&gt;';
					break;
				case '&':
					yield '&amp;';
					break;
				case '\t':
					yield lineStart && offset === 1 ? '&#9;' : '\t';
					break;
				default:
					yield escapePunctuation && (/[*\\_`{|}~]/.test(character) || escapedBrackets[brackets].includes(character)) || character === '-' && (unorderedMarker || dashLine) || character === '+' && unorderedMarker || character === '!' && offset === 1 && imageMarker || character === '#' && offset === 1 && heading || offset === ordinalDelimiter || character === '=' && setext ? `\\${character}` : character;
			}
		}
	}
	function escapeHeadingText(value) {
		return value.replace(/(?:^|(?<=[\t ]))#+$/, '\\$&');
	}
	function backtickFence(value, length = 1) {
		let longestRun = length - 1;
		for (const [run] of value.matchAll(/`+/g)) {
			longestRun = Math.max(longestRun, run.length);
		}
		return '`'.repeat(longestRun + 1);
	}
	function codeSpan(value) {
		const fence = backtickFence(value);
		const padded = value.startsWith('`') || value.endsWith('`') || value.startsWith(' ') && value.endsWith(' ') && !/^ +$/.test(value);
		const padding = padded ? ' ' : '';
		return `${fence}${padding}${value}${padding}${fence}`;
	}
	function endsWithMark(text) {
		if (!text.endsWith('!')) {
			return false;
		}
		let start = text.length - 1;
		while (start > 0 && text[start - 1] === '\\') {
			start--;
		}
		return (text.length - 1 - start) % 2 === 0;
	}
	function* escapeHtmlText(value) {
		for (const character of value) {
			switch (character) {
				case '&':
					yield '&amp;';
					break;
				case '<':
					yield '&lt;';
					break;
				case '>':
					yield '&gt;';
					break;
				case '\n':
					yield '&#10;';
					break;
				case '\r':
					yield '&#13;';
					break;
				default:
					yield character;
			}
		}
	}
	function* escapeHtmlAttribute(value) {
		for (const part of escapeHtmlText(value)) {
			yield part === '"' ? '&quot;' : part;
		}
	}
	function* escapeDestination(value) {
		for (const character of value) {
			switch (character) {
				case '&':
					yield '&amp;';
					break;
				case ' ':
					yield '&#32;';
					break;
				case '<':
					yield '&lt;';
					break;
				case '>':
					yield '&gt;';
					break;
				default:
					yield /[()|]/.test(character) ? `\\${character}` : character;
			}
		}
	}

	const scheme = new ui_bbcode_model.DefaultBBCodeScheme({
		fileTag: 'none'
	});
	function isBlockName(name) {
		return main_core.Type.isStringFilled(name) && (scheme.getTagScheme(name)?.hasGroup('#block') ?? false);
	}

	function valueText(value, node, state) {
		if (!main_core.Type.isString(value) && !main_core.Type.isNumber(value) && !main_core.Type.isBoolean(value) && !main_core.Type.isNull(value)) {
			state.fail('invalid-source', node);
		}
		const text = main_core.Type.isNull(value) ? '' : String(value);
		state.consumeSource(text, node);
		return text;
	}
	function readFields(source, node, state) {
		const fields = {
			text: '',
			value: '',
			void: false,
			attributes: []
		};
		if (source instanceof ui_bbcode_model.BBCodeTextNode) {
			fields.text = valueText(source.getContent(), node, state);
		}
		if (!(source instanceof ui_bbcode_model.BBCodeElementNode)) {
			return fields;
		}
		fields.value = valueText(source.getValue(), node, state);
		fields.void = source.isVoid();
		const attributes = [];
		for (const key in source.attributes) {
			if (Object.hasOwn(source.attributes, key)) {
				state.consumeSource(key, node);
				attributes.push([key, valueText(source.attributes[key], node, state)]);
			}
		}
		fields.attributes = attributes;
		return fields;
	}
	function leafText(node) {
		if (node.name === '#text') {
			return normalizeLines(node.text);
		}
		if (node.name === '#linebreak') {
			return '\n';
		}
		return node.name === '#tab' ? '\t' : '';
	}
	function trimEdgeLinebreaks(node) {
		let start = 0;
		while (node.children[start]?.name === '#linebreak') {
			start++;
		}
		let end = node.children.length;
		while (end > start && node.children[end - 1]?.name === '#linebreak') {
			end--;
		}
		if (start > 0 || end < node.children.length) {
			node.children.splice(end, node.children.length - end);
			node.children.splice(0, start);
		}
	}
	function snapshot(source, state) {
		const pending = [{
			source,
			parent: null,
			depth: 0
		}];
		const seen = new Set();
		let root = null;
		const nodes = [];
		const content = {
			text: ''
		};
		const textParts = [];
		let textLength = 0;
		while (pending.length > 0) {
			const item = pending.pop();
			if (!(item.source instanceof ui_bbcode_model.BBCodeNode) || seen.has(item.source)) {
				state.fail('invalid-source');
			}
			const node = {
				index: seen.size,
				name: item.source.getName(),
				text: '',
				value: '',
				attributes: [],
				void: false,
				children: [],
				multiline: false,
				containsBlock: false,
				style: item.parent?.style ?? 0,
				content,
				start: textLength,
				end: textLength
			};
			if (seen.size >= state.limits.maxNodes) {
				state.fail('node-count', node);
			}
			if (item.depth > state.limits.maxDepth) {
				state.fail('depth', node);
			}
			node.style |= styleFlags[node.name] ?? 0;
			seen.add(item.source);
			nodes.push(node);
			Object.assign(node, readFields(item.source, node, state));
			const text = leafText(node);
			textParts.push(text);
			textLength += text.length;
			node.end = textLength;
			if (item.parent) {
				item.parent.children.push(node);
			} else {
				root = node;
			}
			const children = item.source.children;
			if (!Array.isArray(children)) {
				state.fail('invalid-source', node);
			}
			if (children.length + seen.size + pending.length > state.limits.maxNodes) {
				state.fail('node-count', node);
			}
			for (let index = children.length - 1; index >= 0; index--) {
				pending.push({
					source: children[index],
					parent: node,
					depth: item.depth + 1
				});
			}
		}
		content.text = textParts.join('');
		for (let index = nodes.length - 1; index >= 0; index--) {
			const node = nodes[index];
			node.end = node.children.at(-1)?.end ?? node.end;
			node.containsBlock = isBlockName(node.name) || node.children.some(child => child.containsBlock);
			node.multiline = node.name === '#linebreak' || /[\n\r]/.test(node.text) || /[\n\r]/.test(node.value) || node.children.some(child => child.multiline);
		}
		for (const node of nodes) {
			if (isBlockName(node.name) && node.name !== 'code') {
				trimEdgeLinebreaks(node);
			}
		}
		return root;
	}

	class Writer {
		#state;
		#parts = [];
		#length = 0;
		constructor(state) {
			this.#state = state;
		}
		append(value) {
			if (this.#length + value.length > this.#state.limits.maxOutputLength) {
				this.#state.fail('output-length');
			}
			this.#length += value.length;
			this.#parts.push(value);
		}
		appendAll(parts) {
			for (const part of parts) {
				this.append(part);
			}
		}
		toString() {
			return this.#parts.join('');
		}
	}

	function fallback(root, state) {
		const writer = new Writer(state);
		const pending = [root];
		while (pending.length > 0) {
			const node = pending.pop();
			if (main_core.Type.isString(node)) {
				writer.append(node);
				continue;
			}
			if (node.name === '#text') {
				writer.append(normalizeLines(node.text));
				continue;
			}
			if (node.name === '#linebreak' || node.name === '#tab') {
				writer.append(node.name === '#tab' ? '\t' : '\n');
				continue;
			}
			if (node.name !== '#root' && node.name !== '#fragment') {
				writer.append('[');
				writer.append(node.name);
				if (node.value !== '') {
					writer.append('=');
					writer.append(normalizeLines(node.value));
				}
				for (const [key, value] of node.attributes) {
					writer.append(' ');
					writer.append(key);
					if (value !== '') {
						writer.append('=');
						writer.append(normalizeLines(value));
					}
				}
				writer.append(']');
				if (!node.void) {
					pending.push(']', node.name, '[/');
				}
			}
			for (let index = node.children.length - 1; index >= 0; index--) {
				pending.push(node.children[index]);
			}
		}
		return writer.toString();
	}

	const uriAutolink = /^[A-Za-z][\d+.A-Za-z-]{1,31}:[^\s&<>\\|]*$/;
	const domainLabel = String.raw`[\dA-Za-z](?:[\dA-Za-z-]{0,61}[\dA-Za-z])?`;
	const emailAutolink = new RegExp(`^[\\w!#$'*+./=?^\`{}~-]+@${domainLabel}(?:\\.${domainLabel})*$`);
	const linkedAddress = /@|www\.|:\/\//i;
	const addressStart = /https?:\/\/|www\./gi;
	const linkParser = new ui_linkParser.LinkParser();
	const selfLinkedScheme = /^(?:ftp|bitrix24|skype|callto|magnet):/i;
	const controlCharacter = /^[\u0000-\u0008\u000E-\u001F\u007F-\u009F]/;
	function join(parts) {
		return [...parts].join('');
	}
	function linkedByParser(value) {
		return /^(?:https?:\/\/|www\.)/i.test(value) || value.includes('@');
	}
	function rawEnd(text, start) {
		const end = text.slice(start).search(/[\s<]/u);
		return end === -1 ? text.length : start + end;
	}
	const followLimit = 64;
	function nearEnd(text, start) {
		const end = rawEnd(text.slice(start, start + followLimit + 1), 0);
		return end > followLimit ? null : start + end;
	}
	function bareAddressEnd(text) {
		let cursor = rawEnd(text, 0);
		let balance = 0;
		for (const character of text.slice(0, cursor)) {
			balance += character === '(' ? 1 : character === ')' ? -1 : 0;
		}
		while (cursor > 0) {
			const last = text[cursor - 1];
			if (/[!"'*,.:?_~]/.test(last)) {
				cursor--;
			} else if (last === ')' && balance < 0) {
				cursor--;
				balance++;
			} else if (last === ';') {
				const entity = /&[\dA-Za-z]+;$/.exec(text.slice(0, cursor))?.[0].length ?? 1;
				cursor -= entity;
			} else {
				break;
			}
		}
		return cursor;
	}
	function startsBareAddress(text, start, before) {
		const prefix = /^(?:https?:\/\/|www\.)/i.exec(text.slice(start, start + 8))?.[0] ?? '';
		const bare = prefix.toLowerCase() === 'www.';
		if (before !== '' && (bare ? !/[\s(*_~]/u.test(before) : /[A-Za-z]/.test(before))) {
			return false;
		}
		const domainStart = bare ? start : start + prefix.length;
		if (!/[\dA-Za-z]/.test(text[domainStart] ?? '')) {
			return false;
		}
		let domainEnd = domainStart;
		while (domainEnd < text.length && /[\w.\\-]/.test(text[domainEnd])) {
			domainEnd++;
		}
		const host = text.slice(domainStart, domainEnd).replace(/\.+$/, '');
		const labels = host.split('.');
		return (!bare || labels.length > 1) && labels.every(label => /^[\w\\-]+$/.test(label)) && !labels.slice(-2).some(label => label.includes('_'));
	}
	const escapedInAutolink = /["'*[\\\]_`{|}~]/;
	function linkMarkup(label, href) {
		const autolink = href === label && uriAutolink.test(label) || href === `mailto:${label}` && emailAutolink.test(label);
		if (autolink && escapedInAutolink.test(label)) {
			return `<${label}>`;
		}
		return `[${join(escapeText(label, ' '))}](${join(escapeDestination(href))})`;
	}
	class LinkableWriter {
		#value;
		#escapePunctuation;
		#brackets;
		#closed;
		#before;
		#result = '';
		#openAddress = null;
		constructor(value, previousText, escapePunctuation, brackets, closed) {
			this.#value = value;
			this.#before = previousText;
			this.#escapePunctuation = escapePunctuation;
			this.#brackets = brackets;
			this.#closed = closed;
		}
		toResult() {
			return {
				text: this.#result,
				openAddress: this.#openAddress
			};
		}
		#escape(text, before = this.#before) {
			return join(escapeText(text, before, this.#escapePunctuation, this.#brackets));
		}
		#append(source, output) {
			this.#result += output;
			const open = this.#openAddress;
			this.#openAddress = main_core.Type.isNull(open) || /[\s<]/u.test(source) ? null : {
				text: open.text + output,
				length: open.length
			};
			this.#before = (this.#before + source).slice(-3);
		}
		#appendBare(source, length, end) {
			this.#append(source, source);
			this.#openAddress = nearEnd(this.#value, end) === this.#value.length ? {
				text: source,
				length
			} : null;
		}
		#endsBare(output, end) {
			const stop = nearEnd(this.#value, end);
			if (main_core.Type.isNull(stop) || this.#closed && stop === this.#value.length) {
				return false;
			}
			const rest = this.#escape(this.#value.slice(end, stop), (this.#before + output).slice(-3));
			return bareAddressEnd(output + rest) === output.length;
		}
		link(token, start) {
			const text = token.value;
			const href = token.href;
			const end = start + text.length;
			if (selfLinkedScheme.test(href) && href !== text || controlCharacter.test(this.#value.slice(end, end + 1)) || !linkedByParser(text)) {
				return false;
			}
			const destination = ui_bbcode_parser.encodeTagValue(href);
			const escaped = this.#escape(text);
			if (!ui_bbcode_parser.isAllowedUrl(destination)) {
				this.#append(text, escaped);
				return true;
			}
			if (token.type === 'email' && !escaped.includes('\\') && destination === href) {
				this.#append(text, text);
				return true;
			}
			if (token.type !== 'email' && escaped === text && destination === href && this.#endsBare(text, end)) {
				this.#appendBare(text, text.length, end);
				return true;
			}
			const markup = linkMarkup(text, destination);
			if (markup.startsWith('[') && endsWithMark(this.#result)) {
				this.#result = `${this.#result.slice(0, -1)}\\!`;
			}
			this.#append(text, markup);
			return true;
		}
		text(text, start) {
			let from = 0;
			for (const match of text.matchAll(addressStart)) {
				const index = match.index;
				const before = index > 0 ? text[index - 1] : this.#before.slice(-1);
				const stop = rawEnd(text, index);
				const runsOn = stop === text.length && (start + stop === this.#value.length ? this.#closed : !/[\s<]/u.test(this.#value[start + stop]));
				if (index < from || !startsBareAddress(text, index, before)) {
					continue;
				}
				if (runsOn) {
					this.#append(text.slice(from, index), this.#escape(text.slice(from, index)));
					const address = text.slice(index, stop);
					const first = address[0];
					const rest = this.#escape(address.slice(1), (this.#before + first).slice(-3));
					this.#append(address, `&#${first.codePointAt(0)};${rest}`);
					from = stop;
					continue;
				}
				const address = text.slice(index, stop);
				const length = bareAddressEnd(address);
				const tail = address.slice(length);
				if (/[&|]/.test(address) || this.#escape(tail, ' ') !== tail) {
					continue;
				}
				this.#append(text.slice(from, index), this.#escape(text.slice(from, index)));
				this.#appendBare(address, length, start + stop);
				from = stop;
			}
			if (from < text.length) {
				this.#append(text.slice(from), this.#escape(text.slice(from)));
			}
		}
	}
	function escapeLinkableText(value, previousText, escapePunctuation, brackets, closed = false) {
		if (!linkedAddress.test(value)) {
			return {
				text: join(escapeText(value, previousText, escapePunctuation, brackets)),
				openAddress: null
			};
		}
		const writer = new LinkableWriter(value, previousText, escapePunctuation, brackets, closed);
		for (const token of linkParser.parse(value)) {
			if (token.type === 'text' || !writer.link(token, token.start)) {
				writer.text(token.value, token.start);
			}
		}
		return writer.toResult();
	}

	const openers = {
		1: '**',
		2: '*',
		4: '~~',
		8: '<ins>'
	};
	const closers = {
		1: '**',
		2: '*',
		4: '~~',
		8: '</ins>'
	};
	const bits = [1, 2, 4, 8];
	const whitespace = /^[\p{Zs}\t\n\r\f]$/u;
	const punctuation = /^[\p{P}\p{S}]$/u;
	const maxPasses = 8;
	function markerText(marker) {
		return (marker.closing ? closers : openers)[marker.bit];
	}
	function delimiterOf(marker) {
		return marker.bit === 8 ? null : markerText(marker)[0];
	}
	function firstCharacter(text) {
		return String.fromCodePoint(text.codePointAt(0));
	}
	function lastCharacter(text) {
		const last = text.codePointAt(text.length - 1);
		const pair = last >= 0xDC00 && last <= 0xDFFF && text.length > 1 ? text.codePointAt(text.length - 2) : last;
		return String.fromCodePoint(pair > 0xFFFF ? pair : last);
	}
	function narrowSpaces(pieceStyles, spaces) {
		const styles = [...pieceStyles];
		let start = 0;
		while (start < styles.length) {
			if (!spaces[start]) {
				start++;
				continue;
			}
			let end = start;
			let style = start > 0 ? styles[start - 1] : 0;
			while (end < styles.length && spaces[end]) {
				style &= styles[end];
				end++;
			}
			style &= end < styles.length ? styles[end] : 0;
			styles.fill(style, start, end);
			start = end;
		}
		return styles;
	}
	function spanEnds(styles) {
		const ends = new Map();
		for (const bit of bits) {
			const end = [];
			for (let index = styles.length - 1; index >= 0; index--) {
				if (styles[index] & bit) {
					end[index] = (styles[index + 1] ?? 0) & bit ? end[index + 1] : index;
				}
			}
			ends.set(bit, end);
		}
		return ends;
	}
	function maskOf(markers) {
		return markers.reduce((mask, {
			bit
		}) => mask | bit, 0);
	}
	function place(pieceStyles, spaces) {
		const styles = narrowSpaces(pieceStyles, spaces);
		const ends = spanEnds(styles);
		const boundaries = [];
		const open = [];
		for (let index = 0; index <= styles.length; index++) {
			const style = styles[index] ?? 0;
			const firstClosed = open.findIndex(bit => !(style & bit));
			const kept = firstClosed === -1 ? open.length : firstClosed;
			const markers = open.slice(kept).reverse().map(bit => ({
				bit,
				closing: true,
				piece: index - 1
			}));
			open.length = kept;
			const closed = maskOf(markers);
			if (closed !== 0) {
				for (let space = index; spaces[space] && space < styles.length; space++) {
					styles[space] &= ~closed;
				}
			}
			const opening = bits.filter(bit => styles[index] & bit && !open.includes(bit)).sort((left, right) => ends.get(right)[index] - ends.get(left)[index]);
			for (const bit of opening) {
				markers.push({
					bit,
					closing: false,
					piece: index
				});
				open.push(bit);
			}
			boundaries.push(markers);
		}
		return {
			boundaries,
			styles
		};
	}
	function takenForCloser(openRuns, length) {
		return openRuns.some(openRun => (openRun.length + length) % 3 !== 0 || openRun.length % 3 === 0 && length % 3 === 0);
	}
	function tokensOf(boundaries, rendered) {
		const tokens = [];
		for (const [index, markers] of boundaries.entries()) {
			for (const marker of markers) {
				tokens.push({
					marker,
					text: markerText(marker)
				});
			}
			if (rendered[index]) {
				tokens.push({
					marker: null,
					text: rendered[index]
				});
			}
		}
		return tokens;
	}
	function handsOver(run, openRuns) {
		if (run.length !== 2 || !run[0].closing || run[1].closing || delimiterOf(run[0]) !== '*') {
			return false;
		}
		const {
			bit
		} = run[0];
		const own = openRuns.find(openRun => openRun.bits & bit);
		return own?.bits === bit && !takenForCloser(openRuns.filter(openRun => openRun !== own), lengthOf(run));
	}
	function lengthOf(markers) {
		return markers.reduce((sum, marker) => sum + markerText(marker).length, 0);
	}
	function rejected(run, before, after, openRuns) {
		const left = !whitespace.test(after) && (!punctuation.test(after) || whitespace.test(before) || punctuation.test(before));
		const right = !whitespace.test(before) && (!punctuation.test(before) || whitespace.test(after) || punctuation.test(after));
		const opening = run.filter(marker => !marker.closing);
		if (opening.length === 0) {
			return right ? [] : run;
		}
		if (opening.length < run.length) {
			return left && right && handsOver(run, openRuns) ? [] : opening;
		}
		const asterisk = delimiterOf(run[0]) === '*';
		return !left || asterisk && right && takenForCloser(openRuns, lengthOf(run)) ? run : [];
	}
	function advance(openRuns, run) {
		const closed = maskOf(run.filter(marker => marker.closing));
		const opened = run.filter(marker => !marker.closing);
		const next = openRuns.map(openRun => ({
			...openRun,
			bits: openRun.bits & ~closed
		})).filter(openRun => openRun.bits !== 0);
		if (opened.length > 0) {
			next.push({
				length: lengthOf(run),
				bits: maskOf(opened)
			});
		}
		return next;
	}
	function runEnd(tokens, start) {
		const delimiter = delimiterOf(tokens[start].marker);
		let end = start + 1;
		while (end < tokens.length && tokens[end].marker && delimiterOf(tokens[end].marker) === delimiter) {
			end++;
		}
		return end;
	}
	function unreadable(boundaries, rendered) {
		const tokens = tokensOf(boundaries, rendered);
		const result = [];
		let openRuns = [];
		let start = 0;
		while (start < tokens.length) {
			const {
				marker
			} = tokens[start];
			if (!marker || main_core.Type.isNull(delimiterOf(marker))) {
				start++;
				continue;
			}
			const end = runEnd(tokens, start);
			const run = tokens.slice(start, end).map(token => token.marker);
			const before = start > 0 ? lastCharacter(tokens[start - 1].text) : '\n';
			const after = end < tokens.length ? firstCharacter(tokens[end].text) : '\n';
			result.push(...rejected(run, before, after, openRuns));
			if (delimiterOf(marker) === '*') {
				openRuns = advance(openRuns, run);
			}
			start = end;
		}
		return result;
	}
	function spanOf$1({
		bit,
		piece
	}, styles) {
		let start = piece;
		while (start > 0 && styles[start - 1] & bit) {
			start--;
		}
		let end = piece;
		while (end < styles.length && styles[end] & bit) {
			end++;
		}
		return [start, end];
	}
	function written(boundaries) {
		return boundaries.map(markers => markers.map(marker => markerText(marker)).join(''));
	}
	function emphasisMarkers(pieceStyles, spaces, rendered, htmlMode, dropped) {
		const mask = htmlMode === 'html' ? 15 : 7;
		const styles = pieceStyles.map(style => style & mask);
		for (let pass = 0; pass <= maxPasses; pass++) {
			const placement = place(styles, spaces);
			const invalid = unreadable(placement.boundaries, rendered);
			if (invalid.length === 0) {
				return written(placement.boundaries);
			}
			for (const marker of invalid) {
				if (placement.styles[marker.piece] & marker.bit) {
					const [start, end] = spanOf$1(marker, placement.styles);
					dropped(start);
					for (let index = start; index < end; index++) {
						placement.styles[index] &= ~marker.bit;
						styles[index] &= ~marker.bit;
					}
				}
			}
		}
		const plain = styles.map((style, index) => {
			if (style & 7) {
				dropped(index);
			}
			return style & 8;
		});
		return written(place(plain, spaces).boundaries);
	}

	function isLiteral(node) {
		return !supportedNames.has(node.name);
	}
	function plainText(node) {
		return node.content.text.slice(node.start, node.end);
	}
	function escaped(value, state, destination = false, escapePunctuation = true) {
		const writer = new Writer(state);
		writer.appendAll(destination ? escapeDestination(value) : escapeText(value, '', escapePunctuation));
		return writer.toString();
	}
	function imageSize(node, mode) {
		if (node.name !== 'img' || mode !== 'html') {
			return [];
		}
		return ['width', 'height'].flatMap(key => {
			const value = node.attributes.find(([name]) => name === key)?.[1] ?? '';
			return ui_bbcode_parser.IMAGE_SIZE_REGEX.test(value) ? [[key, value]] : [];
		});
	}
	function imageElement(destination, size, state) {
		const writer = new Writer(state);
		writer.append('<img src="');
		writer.appendAll(escapeHtmlAttribute(destination));
		writer.append('"');
		for (const [key, value] of size) {
			writer.append(` ${key}="${value}"`);
		}
		writer.append('>');
		return writer.toString();
	}
	function mediaLink(node, label, destination, state, size) {
		const image = node.name === 'img';
		if (size.length > 0) {
			return imageElement(destination, size, state);
		}
		const text = image ? '' : escaped(label, state, false, node.name !== 'video');
		return `${image ? '!' : ''}[${text}](${escaped(destination, state, true)})`;
	}
	function appendText(runs, node, style, link) {
		const text = node.name === '#text' ? normalizeLines(node.text) : node.name === '#tab' ? '\t' : '\n';
		const previous = runs.at(-1);
		if (previous && previous.style === style && !previous.raw && Boolean(previous.link) === link) {
			previous.text += text;
		} else {
			runs.push({
				text,
				style,
				node,
				link
			});
		}
	}
	function codeText(node) {
		return normalizeLines(plainText(node)).replaceAll('\n', ' ');
	}
	function appendCode(runs, node, style, link, mode) {
		const value = codeText(node);
		if (value === '') {
			return;
		}
		const previous = runs.at(-1);
		const marked = mode === 'html' ? -1 : -9;
		if (!main_core.Type.isUndefined(previous?.code) && (previous.style & marked) === (style & marked) && Boolean(previous.link) === link) {
			previous.code += value;
		} else {
			runs.push({
				text: '',
				style,
				node,
				raw: true,
				link,
				code: value
			});
		}
	}
	function spanOf(code, tableCell) {
		if (!tableCell) {
			return codeSpan(code);
		}
		return code.includes('\\|') ? null : codeSpan(code).replaceAll('|', '\\|');
	}
	function joinTouchingCode(pieces, rendered, boundaries, state, tableCell) {
		let first = -1;
		let code = '';
		const join = last => {
			if (first === -1 || last === first) {
				return;
			}
			const span = spanOf(code, tableCell);
			if (span === null) {
				state.add('formatting-dropped', pieces[first].node);
			}
			rendered.splice(first, 1, span ?? escaped(code, state));
			rendered.fill('', first + 1, last + 1);
		};
		for (const [index, piece] of pieces.entries()) {
			const isCode = piece.raw === true && !main_core.Type.isUndefined(piece.code);
			if (isCode && first !== -1 && boundaries[index] === '') {
				code += piece.code;
				continue;
			}
			join(index - 1);
			first = isCode ? index : -1;
			code = piece.code ?? '';
		}
		join(pieces.length - 1);
	}
	function spellCode(runs, state, tableCell) {
		for (const run of runs) {
			if (main_core.Type.isUndefined(run.code)) {
				continue;
			}
			const span = spanOf(run.code, tableCell);
			if (span === null) {
				state.add('formatting-dropped', run.node);
				run.text = run.code;
				run.raw = false;
				run.code = undefined;
			} else {
				run.text = span;
			}
		}
	}
	function collectRuns(nodes, state, initialStyle, mode) {
		const runs = [];
		let literalLength = 0;
		const pending = nodes.map(node => ({
			node,
			style: initialStyle,
			link: false
		})).reverse();
		while (pending.length > 0) {
			const item = pending.pop();
			if ('text' in item) {
				runs.push(item);
				continue;
			}
			const {
				node,
				link
			} = item;
			const style = item.style | node.style;
			if (isLiteral(node) || mentionNames.has(node.name) && node.value !== '' && plainText(node) === '') {
				state.add('literal-fallback', node);
				const text = fallback(node, state);
				literalLength += text.length;
				if (literalLength > state.limits.maxOutputLength) {
					state.fail('output-length', node);
				}
				runs.push({
					text,
					style,
					node
				});
				continue;
			}
			const size = imageSize(node, mode);
			if (node.attributes.length > size.length || node.value !== '' && node.name !== 'url' || mentionNames.has(node.name)) {
				state.add('metadata-dropped', node);
			}
			if (node.name === '#text' || node.name === '#tab' || node.name === '#linebreak') {
				appendText(runs, node, style, link);
				continue;
			}
			if (node.name === 'icode') {
				appendCode(runs, node, style, link, mode);
				continue;
			}
			if (node.name === 'img' || node.name === 'url' || node.name === 'video') {
				const label = plainText(node);
				const address = node.name === 'url' ? node.value || label : label;
				if (node.name === 'video') {
					state.add('structure-simplified', node);
				}
				const destination = ui_bbcode_parser.encodeTagValue(address);
				const allowed = ui_bbcode_parser.isAllowedUrl(destination, node.name === 'img');
				if (!allowed) {
					state.add('unsafe-url', node);
				}
				const split = node.name === 'url' && /\n\n/.test(normalizeLines(label));
				if ((link || split) && node.name === 'url') {
					state.add('structure-simplified', node);
				}
				if (node.name === 'img' || node.name === 'video') {
					const linked = allowed && !(link && node.name === 'video');
					const text = linked ? mediaLink(node, label, destination, state, size) : address;
					runs.push({
						text,
						style,
						node,
						raw: linked,
						link
					});
					continue;
				}
				if (allowed && !link && !split) {
					runs.push({
						text: '[',
						style,
						node,
						raw: true
					});
					pending.push({
						text: `](${escaped(destination, state, true)})`,
						style,
						node,
						raw: true
					});
				} else if (address !== label) {
					pending.push({
						text: ` ${address}`,
						style,
						node,
						link
					});
				}
				const labelLink = link || allowed && !split;
				for (let index = node.children.length - 1; index >= 0; index--) {
					pending.push({
						node: node.children[index],
						style,
						link: labelLink
					});
				}
				continue;
			}
			if (node.name === 'u' && mode !== 'html') {
				state.add('formatting-dropped', node);
			}
			for (let index = node.children.length - 1; index >= 0; index--) {
				pending.push({
					node: node.children[index],
					style: style | (styleFlags[node.name] ?? 0),
					link
				});
			}
		}
		return runs;
	}
	const edgeSpace = /^[\p{Zs}\t\f]$/u;
	function spaceLength(text, from, step) {
		let index = step === 1 ? from : text.length - 1;
		const stop = step === 1 ? text.length : from - 1;
		while (index !== stop && edgeSpace.test(text[index])) {
			index += step;
		}
		return step === 1 ? index - from : text.length - 1 - index;
	}
	function isSpace(piece) {
		return !piece.raw && piece.text !== '' && spaceLength(piece.text, 0, 1) === piece.text.length;
	}
	function splitRuns(runs, state) {
		const pieces = [];
		for (const run of runs) {
			if (run.raw) {
				pieces.push(run);
				continue;
			}
			for (const text of run.text.split(/(\n+)/)) {
				if (text === '') {
					continue;
				}
				if (text.startsWith('\n')) {
					const previous = pieces.at(-1);
					if (previous?.text.startsWith('\n') && !previous.raw) {
						previous.text += text;
					} else {
						pieces.push({
							...run,
							text,
							style: 0
						});
					}
					continue;
				}
				const leading = text.slice(0, spaceLength(text, 0, 1));
				const trailing = text.slice(text.length - spaceLength(text, leading.length, -1));
				if (leading !== '') {
					pieces.push({
						...run,
						text: leading
					});
				}
				const core = text.slice(leading.length, text.length - trailing.length);
				if (core !== '') {
					pieces.push({
						...run,
						text: core
					});
				}
				if (trailing !== '') {
					pieces.push({
						...run,
						text: trailing
					});
				}
			}
		}
		for (let index = 0; index < pieces.length; index++) {
			const piece = pieces[index];
			if (piece.raw) {
				continue;
			}
			if (piece.text.startsWith('\n')) {
				const edge = index === 0 || index === pieces.length - 1;
				if (edge || piece.text.length > 1) {
					state.add('structure-simplified', piece.node);
					piece.text = edge ? '' : '\n\n';
				} else {
					piece.text = '\\\n';
					piece.raw = true;
					piece.style = pieces[index - 1].style & pieces[index + 1].style;
				}
			}
		}
		return pieces;
	}
	function isBlank(piece) {
		return !piece.raw && (piece.text === '' || isSpace(piece));
	}
	function trimEdges(pieces, placement) {
		const kept = [];
		let lineEnd = true;
		for (let index = pieces.length - 1; index >= 0; index--) {
			const piece = pieces[index];
			if (!lineEnd || !isBlank(piece)) {
				kept.push(piece);
				lineEnd = piece.text.endsWith('\n');
			}
		}
		kept.reverse();
		let start = 0;
		if (placement?.trimStart) {
			while (start < kept.length && isBlank(kept[start])) {
				start++;
			}
		}
		return kept.slice(start);
	}
	const lineOpening = /\[(?:[\t Xx]]|[^[\]]{0,999}]:)/y;
	function bracketsOf(pieces) {
		const text = pieces.map(piece => piece.raw ? '\0' : piece.text).join('');
		const lastClose = text.lastIndexOf('](');
		let start = 0;
		let lineStart = true;
		return pieces.map(piece => {
			lineOpening.lastIndex = start;
			const opening = start < lastClose || lineStart && lineOpening.test(text);
			start += piece.raw ? 1 : piece.text.length;
			lineStart = piece.text === '' ? lineStart : piece.text.endsWith('\n');
			return piece.link ? 'label' : opening ? 'opening' : 'none';
		});
	}
	function following(rendered, boundaries, index) {
		let result = '';
		for (let next = index + 1; next <= rendered.length; next++) {
			result += boundaries[next] + (rendered[next] ?? '').slice(0, followLimit + 1);
			const end = result.search(/[\s<]/u);
			if (end !== -1 || result.length > followLimit) {
				return end !== -1 && end <= followLimit ? result.slice(0, end) : null;
			}
		}
		return result;
	}
	function opensImage(rendered, boundaries, index) {
		if (!endsWithMark(rendered[index])) {
			return false;
		}
		let next = index + 1;
		while (next < rendered.length && rendered[next] === '' && boundaries[next] === '') {
			next++;
		}
		return boundaries[next] === '' && (rendered[next] ?? '').startsWith('[');
	}
	function inline(nodes, state, initialStyle = 0, escapePunctuation = true, htmlMode = 'markdown', placement = null) {
		const tableCell = placement?.tableCell === true;
		const runs = collectRuns(nodes, state, initialStyle, htmlMode);
		spellCode(runs, state, tableCell);
		const pieces = trimEdges(splitRuns(runs, state), placement);
		const brackets = bracketsOf(pieces);
		const rendered = [];
		const contexts = [];
		const openAddresses = [];
		let lineStart = true;
		let previousText = '';
		for (const [index, piece] of pieces.entries()) {
			contexts.push(previousText);
			openAddresses.push(null);
			if (piece.raw) {
				rendered.push(piece.text);
			} else if (isSpace(piece) && lineStart) {
				rendered.push(piece.text.replaceAll(' ', '&#32;').replaceAll('\t', '&#9;'));
			} else if (piece.link) {
				rendered.push([...escapeText(piece.text, previousText, escapePunctuation, brackets[index])].join(''));
			} else {
				const {
					text,
					openAddress
				} = escapeLinkableText(piece.text, previousText, escapePunctuation, brackets[index]);
				rendered.push(text);
				openAddresses[index] = openAddress;
			}
			if (piece.text !== '') {
				lineStart = piece.text.endsWith('\n');
				previousText = piece.text.length >= 3 ? piece.text.slice(-3) : (previousText + piece.text).slice(-3);
			}
		}
		const styles = pieces.map(piece => piece.style);
		const spaces = pieces.map(piece => isSpace(piece));
		const dropped = [];
		let boundaries = [];
		let reopened = true;
		while (reopened) {
			dropped.length = 0;
			boundaries = emphasisMarkers(styles, spaces, rendered, htmlMode, index => dropped.push(index));
			reopened = false;
			for (const [index, address] of openAddresses.entries()) {
				const follow = main_core.Type.isNull(address) ? '' : following(rendered, boundaries, index);
				if (!main_core.Type.isNull(address) && (main_core.Type.isNull(follow) || bareAddressEnd(address.text + follow) !== address.length)) {
					rendered[index] = escapeLinkableText(pieces[index].text, contexts[index], escapePunctuation, brackets[index], true).text;
					openAddresses[index] = null;
					reopened = true;
				}
			}
		}
		for (const index of dropped) {
			state.add('formatting-dropped', pieces[index].node);
		}
		joinTouchingCode(pieces, rendered, boundaries, state, tableCell);
		const writer = new Writer(state);
		for (const [index, text] of rendered.entries()) {
			writer.append(boundaries[index]);
			writer.append(opensImage(rendered, boundaries, index) ? `${text.slice(0, -1)}\\!` : text);
		}
		writer.append(boundaries[pieces.length]);
		return writer.toString();
	}

	function tableCellContent(cell) {
		return cell.children.length === 1 && cell.children[0].name === 'p' ? cell.children[0] : cell;
	}
	function isTableRepresentable(table) {
		const columns = table.children[0]?.children.length ?? 0;
		if (columns === 0) {
			return false;
		}
		for (let rowIndex = 0; rowIndex < table.children.length; rowIndex++) {
			const row = table.children[rowIndex];
			if (row.name !== 'tr' || row.children.length !== columns) {
				return false;
			}
			for (const cell of row.children) {
				if (cell.name !== (rowIndex === 0 ? table.children[0].children[0].name : 'td') || cell.name !== 'th' && cell.name !== 'td' || cell.attributes.some(([key]) => key === 'rowspan' || key === 'colspan')) {
					return false;
				}
				const pending = [...tableCellContent(cell).children];
				while (pending.length > 0) {
					const node = pending.pop();
					if (!tableCellNames.has(node.name) || /[\n\r]/.test(node.text) || /[\n\r]/.test(node.value)) {
						return false;
					}
					for (const child of node.children) {
						pending.push(child);
					}
				}
			}
		}
		return true;
	}
	function holdsCodeWithEscapedPipe(table) {
		return table.children.some(row => row.children.some(cell => cellHoldsCodeWithEscapedPipe(cell)));
	}
	function cellHoldsCodeWithEscapedPipe(cell) {
		const pending = [...tableCellContent(cell).children].reverse();
		let endsWithBackslash = false;
		while (pending.length > 0) {
			const node = pending.pop();
			if (node.name === 'icode') {
				const text = (endsWithBackslash ? '\\' : '') + plainText(node);
				if (text.includes('\\|')) {
					return true;
				}
				endsWithBackslash = text.endsWith('\\');
				continue;
			}
			if (node.children.length === 0 && plainText(node) !== '') {
				endsWithBackslash = false;
			}
			for (let index = node.children.length - 1; index >= 0; index--) {
				pending.push(node.children[index]);
			}
		}
		return false;
	}

	function needsMarkdownBoundary(value) {
		return value.includes('\n') || /\\|[*<_`~]|!\[|\[[^\]]*]\(|(?:^|\n)\s*(?:>|[*+-] |\d+[).] )/.test(value) || /(?:^|\n)\s*#{1,6}(?:[\t ]|$)/.test(value) || /(?:^|\n) {0,3}([*_-])(?:[\t ]*\1){2,}[\t ]*(?:\n|$)/.test(value) || / {2}|\t|&#(?:9|32);/.test(value);
	}
	class HtmlSerializer {
		#writer;
		#state;
		#renderMarkdown;
		#jobs = [];
		constructor(state, renderMarkdown) {
			this.#state = state;
			this.#renderMarkdown = renderMarkdown;
			this.#writer = new Writer(state);
		}
		run(root) {
			this.#jobs.push(root);
			while (this.#jobs.length > 0) {
				const job = this.#jobs.pop();
				if (main_core.Type.isString(job)) {
					this.#writer.append(job);
				} else {
					this.#node(job);
				}
			}
			return this.#writer.toString();
		}
		#wrap(node, open, close) {
			this.#writer.append(open);
			this.#jobs.push(close);
			for (let index = node.children.length - 1; index >= 0; index--) {
				this.#jobs.push(node.children[index]);
			}
		}
		#metadata(node, allowValue = false, allowedAttributes = []) {
			if (!allowValue && node.value !== '' || node.attributes.some(([key]) => !allowedAttributes.includes(key))) {
				this.#state.add('metadata-dropped', node);
			}
		}
		#literal(node) {
			this.#state.add('literal-fallback', node);
			for (const part of escapeHtmlText(normalizeLines(fallback(node, this.#state)))) {
				this.#writer.append(part === '&#10;' ? '<br>' : part);
			}
		}
		#node(node) {
			const invalidTable = node.name === 'table' && node.children.some(row => row.name !== 'tr' || row.children.some(cell => cell.name !== 'td' && cell.name !== 'th'));
			if (invalidTable) {
				this.#writer.append('<pre>');
				this.#literal(node);
				this.#writer.append('</pre>');
				return;
			}
			if (node.name === 'table') {
				this.#metadata(node);
				this.#wrap(node, '<table>\n', '</table>');
			} else if (node.name === 'tr') {
				this.#metadata(node);
				this.#wrap(node, '<tr>', '</tr>\n');
			} else {
				this.#cell(node);
			}
		}
		#cell(node) {
			const spans = node.attributes.filter(([key, value]) => ['colspan', 'rowspan'].includes(key) && ui_bbcode_parser.CELL_SPAN_REGEX.test(value));
			this.#metadata(node, false, spans.map(([key]) => key));
			this.#writer.append(`<${node.name}`);
			for (const [key, value] of spans) {
				this.#writer.append(` ${key}="${value}"`);
			}
			this.#writer.append('>');
			const content = this.#renderMarkdown({
				...node,
				name: '#fragment',
				value: '',
				attributes: []
			});
			this.#writer.append(content !== '' && needsMarkdownBoundary(content) ? `\n\n${content}\n\n` : content);
			this.#writer.append(`</${node.name}>`);
		}
	}
	function htmlTable(root, state, renderMarkdown) {
		return new HtmlSerializer(state, renderMarkdown).run(root);
	}

	const headingNames = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
	function blankable(prefix, line) {
		return line === '' ? prefix.trimEnd() : prefix;
	}
	function prefixed(writer, value, first, prefix) {
		const lines = value.split('\n');
		for (const [index, line] of lines.entries()) {
			writer.append(index === 0 ? first : `\n${blankable(prefix, line)}`);
			writer.append(line);
		}
	}
	function fenced(writer, content, first, prefix, info = '') {
		const fence = backtickFence(content, 3);
		writer.append(first);
		writer.append(fence);
		writer.append(info);
		writer.append('\n');
		if (content !== '') {
			for (const line of content.split('\n')) {
				writer.append(blankable(prefix, line));
				writer.append(line);
				writer.append('\n');
			}
		}
		writer.append(prefix);
		writer.append(fence);
	}
	function metadata(node, state, allowValue = false, allowedAttributes = []) {
		if (node.attributes.some(([key]) => !allowedAttributes.includes(key)) || !allowValue && node.value !== '') {
			state.add('metadata-dropped', node);
		}
	}
	function renders(node) {
		if (node.name === '#text') {
			return node.text !== '';
		}
		return node.name === '#linebreak' || node.name === '#tab' || node.void || isLiteral(node) || node.value !== '' || node.attributes.length > 0 || node.children.some(child => renders(child));
	}
	function showsContent(node) {
		if (node.name === '#text') {
			return /[^\p{Zs}\t\f\n\r]/u.test(node.text);
		}
		return node.void || isLiteral(node) || node.children.some(child => showsContent(child));
	}
	function summaryText(value) {
		return value.replaceAll(/[\t\n\f\r ]+/g, ' ').replaceAll(/^ | $/g, '');
	}
	function singleLine(nodes, state) {
		return nodes.map(node => {
			if (node.name === '#linebreak' || node.name === '#text' && /[\n\r]/.test(node.text)) {
				state.add('structure-simplified', node);
				return {
					...node,
					name: '#text',
					text: node.name === '#text' ? node.text.replaceAll(/[\n\r]+/g, ' ') : ' ',
					multiline: false,
					children: []
				};
			}
			return node.children.length > 0 ? {
				...node,
				children: singleLine(node.children, state)
			} : node;
		});
	}
	function titleNode(node) {
		return {
			...node,
			name: 'b',
			value: '',
			attributes: [],
			children: [{
				...node,
				name: '#text',
				text: node.value,
				value: '',
				attributes: [],
				children: []
			}]
		};
	}
	class Serializer {
		#writer;
		#state;
		#htmlMode;
		#jobs = [];
		constructor(state, htmlMode) {
			this.#state = state;
			this.#htmlMode = htmlMode;
			this.#writer = new Writer(state);
		}
		run(root) {
			this.#jobs.push({
				kind: 'sequence',
				nodes: root.name === '#root' || root.name === '#fragment' ? root.children : [root],
				first: '',
				prefix: '',
				escapePunctuation: true
			});
			while (this.#jobs.length > 0) {
				const job = this.#jobs.pop();
				switch (job.kind) {
					case 'text':
						this.#writer.append(job.value);
						break;
					case 'sequence':
						this.#sequence(job);
						break;
					case 'group':
						this.#group(job);
						break;
					default:
						throw new Error('Invalid serialization job');
				}
			}
			return this.#writer.toString();
		}
		#groups(inputNodes) {
			const groups = [];
			let run = [];
			const nodes = inputNodes.filter((node, index) => {
				if (node.name !== '#linebreak') {
					return true;
				}
				const previous = inputNodes[index - 1];
				const next = inputNodes[index + 1];
				return !(index === 0 || index === inputNodes.length - 1 || isBlockName(previous?.name) || isBlockName(next?.name));
			});
			const pending = [...nodes].reverse();
			while (pending.length > 0) {
				const node = pending.pop();
				if (styleNames.has(node.name) && node.containsBlock || node.name === '#fragment' || node.name === '#root') {
					metadata(node, this.#state);
					if (node.name === 'u') {
						this.#state.add('formatting-dropped', node);
					}
					for (let index = node.children.length - 1; index >= 0; index--) {
						pending.push(node.children[index]);
					}
					continue;
				}
				if ((node.name === 'p' || headingNames.has(node.name)) && !node.children.some(child => renders(child)) || ['table', 'list'].includes(node.name) && node.children.length === 0) {
					this.#state.add('structure-simplified', node);
					if (run.length > 0) {
						groups.push(run);
						run = [];
					}
					continue;
				}
				if (isBlockName(node.name) || isLiteral(node) && node.multiline) {
					if (run.length > 0) {
						groups.push(run);
						run = [];
					}
					groups.push([node]);
				} else if (renders(node)) {
					run.push(node);
				}
			}
			if (run.length > 0) {
				groups.push(run);
			}
			return groups;
		}
		#dropLeadingBlanks(groups, escapePunctuation) {
			const blockIndex = groups.findIndex(([node]) => isBlockName(node.name) || isLiteral(node) && node.multiline);
			if (blockIndex <= 0) {
				return;
			}
			const leading = groups.slice(0, blockIndex);
			if (leading.some(nodes => nodes.some(node => showsContent(node)))) {
				return;
			}
			const state = new FormatState(this.#state.limits);
			try {
				for (const nodes of leading) {
					if (inline(nodes, state, 0, escapePunctuation, this.#htmlMode, {
						trimStart: true
					}) !== '') {
						return;
					}
				}
			} catch (error) {
				this.#state.absorb(state, groups[0][0]);
				throw error;
			}
			this.#state.absorb(state, groups[0][0]);
			groups.splice(0, blockIndex);
		}
		#sequence(job) {
			const groups = this.#groups(job.nodes);
			if (job.trimEdges) {
				this.#dropLeadingBlanks(groups, job.escapePunctuation);
			}
			if (groups.length === 0) {
				this.#writer.append(job.first);
			}
			this.#queueGroups(groups, job);
		}
		#queueGroups(groups, job) {
			const next = [];
			let alternate = false;
			for (let index = 0; index < groups.length; index++) {
				const previousName = groups[index - 1]?.[0].name;
				const name = groups[index][0].name;
				alternate = name === 'list' && previousName === 'list' ? !alternate : false;
				if (name === 'quote' && previousName === 'quote') {
					this.#state.add('structure-simplified', groups[index][0]);
				}
				if (index > 0) {
					const previous = groups[index - 1][0].name;
					const current = groups[index][0].name;
					const separator = job.compactNestedList && current === 'list' && previous !== 'list' && groups[index][0].children[0]?.children.some(child => renders(child)) ? '\n' : `\n${job.prefix.trimEnd()}\n`;
					next.push({
						kind: 'text',
						value: separator
					});
				}
				next.push({
					kind: 'group',
					nodes: groups[index],
					first: index === 0 ? job.first : job.prefix,
					prefix: job.prefix,
					alternate,
					escapePunctuation: job.escapePunctuation,
					placement: job.trimEdges ? {
						trimStart: index === 0
					} : null
				});
			}
			for (let index = next.length - 1; index >= 0; index--) {
				this.#jobs.push(next[index]);
			}
		}
		#literal(node, job) {
			this.#state.add('literal-fallback', node);
			fenced(this.#writer, fallback(node, this.#state), job.first, job.prefix);
		}
		#group(job) {
			const node = job.nodes[0];
			if (!isBlockName(node.name)) {
				if (isLiteral(node) && node.multiline) {
					this.#literal(node, job);
				} else {
					const value = inline(job.nodes, this.#state, 0, job.escapePunctuation, this.#htmlMode, job.placement);
					prefixed(this.#writer, value, job.first, job.prefix);
				}
				return;
			}
			if (node.name === 'list' && node.children.some(child => child.name !== '*')) {
				this.#literal(node, job);
				return;
			}
			const html = this.#htmlMode === 'html';
			if (node.name === 'table' && (!isTableRepresentable(node) || html && holdsCodeWithEscapedPipe(node))) {
				if (html) {
					prefixed(this.#writer, htmlTable(node, this.#state, fragment => serialize(fragment, this.#state, this.#htmlMode)), job.first, job.prefix);
				} else {
					this.#literal(node, job);
				}
				return;
			}
			metadata(node, this.#state, ['list', 'spoiler', 'code'].includes(node.name), node.name === 'code' ? ['lang'] : []);
			switch (node.name) {
				case 'hr':
					this.#writer.append(`${job.first}${job.first.endsWith('- ') ? '***' : '---'}`);
					break;
				case 'p':
					this.#jobs.push({
						kind: 'sequence',
						nodes: node.children,
						first: job.first,
						prefix: job.prefix,
						escapePunctuation: job.escapePunctuation
					});
					break;
				case 'quote':
					this.#quote(node, job);
					break;
				case 'spoiler':
					if (this.#htmlMode === 'html') {
						this.#details(node, job);
					} else {
						this.#quote(node, job);
					}
					break;
				case 'code':
					this.#code(node, job);
					break;
				case 'list':
					this.#list(node, job);
					break;
				case 'table':
					this.#table(node, job);
					break;
				case 'h1':
				case 'h2':
				case 'h3':
				case 'h4':
				case 'h5':
				case 'h6':
					this.#heading(node, job);
					break;
				default:
					throw new Error('Unknown block');
			}
		}
		#heading(node, job) {
			const marker = '#'.repeat(Number(node.name.slice(1)));
			const children = singleLine(node.children, this.#state);
			const value = inline(children, this.#state, 0, job.escapePunctuation, this.#htmlMode, {
				trimStart: true
			});
			prefixed(this.#writer, value === '' ? marker : `${marker} ${escapeHeadingText(value)}`, job.first, job.prefix);
		}
		#code(node, job) {
			if (node.style !== 0) {
				this.#state.add('formatting-dropped', node);
			}
			const content = new Writer(this.#state);
			for (const child of node.children) {
				const text = ['#text', '#linebreak', '#tab'].includes(child.name) ? plainText(child) : fallback(child, this.#state);
				content.append(text);
			}
			const attribute = node.attributes.find(([key]) => key === 'lang');
			const declared = attribute ? attribute[1] : node.value;
			const language = ui_bbcode_parser.CODE_LANGUAGE_REGEX.test(declared) ? declared : '';
			if (declared !== language || attribute && node.value !== '') {
				this.#state.add('metadata-dropped', node);
			}
			fenced(this.#writer, content.toString(), job.first, job.prefix, language);
		}
		#details(node, job) {
			this.#writer.append(`${job.first}<details>`);
			const title = summaryText(node.value);
			if (title !== node.value) {
				this.#state.add('formatting-dropped', node);
			}
			if (title !== '') {
				this.#writer.append(`\n${job.prefix}<summary>`);
				this.#writer.appendAll(escapeHtmlText(title));
				this.#writer.append('</summary>');
			}
			this.#jobs.push({
				kind: 'text',
				value: `\n${job.prefix.trimEnd()}\n${job.prefix}</details>`
			});
			if (node.children.length > 0) {
				this.#writer.append(`\n${job.prefix.trimEnd()}\n`);
				this.#jobs.push({
					kind: 'sequence',
					nodes: node.children,
					first: job.prefix,
					prefix: job.prefix,
					escapePunctuation: job.escapePunctuation
				});
			}
		}
		#quote(node, job) {
			const quote = node.name === 'quote';
			const title = node.value;
			const first = job.first + (quote ? '> ' : '');
			const prefix = job.prefix + (quote ? '> ' : '');
			if (!quote) {
				this.#state.add('structure-simplified', node);
			}
			if (title === '' || node.children.length > 0) {
				this.#jobs.push({
					kind: 'sequence',
					nodes: node.children,
					first: title === '' ? first : prefix,
					prefix,
					escapePunctuation: job.escapePunctuation,
					trimEdges: !quote && title === '' && job.placement?.trimStart === true
				});
			}
			if (title !== '') {
				prefixed(this.#writer, inline([titleNode({
					...node,
					value: title
				})], this.#state, 0, job.escapePunctuation, this.#htmlMode), first, prefix);
				if (node.children.length > 0) {
					this.#writer.append(`\n${(job.prefix + (quote ? '>' : '')).trimEnd()}\n`);
				}
			}
		}
		#list(node, job) {
			if (node.value !== '' && node.value !== '1') {
				this.#state.add('metadata-dropped', node);
			}
			const items = [];
			for (const item of node.children) {
				const isStructuralNestedList = item.children.length > 0 && item.children.every(child => child.name === 'list' || child.name === '#linebreak');
				if (isStructuralNestedList && items.length > 0) {
					const previous = items.pop();
					items.push({
						...previous,
						children: [...previous.children, ...item.children]
					});
				} else {
					items.push(item);
				}
			}
			for (let index = items.length - 1; index >= 0; index--) {
				const item = items[index];
				metadata(item, this.#state);
				const marker = node.value === '1' ? `${index + 1}${job.alternate ? ') ' : '. '}` : job.alternate ? '+ ' : '- ';
				const first = (index === 0 ? job.first : job.prefix) + marker;
				this.#jobs.push(item.children.length === 0 ? {
					kind: 'text',
					value: first
				} : {
					kind: 'sequence',
					nodes: item.children,
					first,
					prefix: job.prefix + ' '.repeat(marker.length),
					escapePunctuation: job.escapePunctuation,
					compactNestedList: true,
					trimEdges: true
				});
				if (index > 0) {
					this.#jobs.push({
						kind: 'text',
						value: '\n'
					});
				}
			}
		}
		#table(node, job) {
			const emptyHeader = node.children[0].children[0].name === 'td';
			if (emptyHeader) {
				this.#state.add('structure-simplified', node);
				this.#writer.append(`${job.first}|`);
				for (let column = 0; column < node.children[0].children.length; column++) {
					this.#writer.append('  |');
				}
				this.#tableSeparator(node.children[0].children.length, job.prefix);
			}
			for (let rowIndex = 0; rowIndex < node.children.length; rowIndex++) {
				const row = node.children[rowIndex];
				metadata(row, this.#state);
				this.#writer.append(rowIndex === 0 && !emptyHeader ? job.first : `\n${job.prefix}`);
				this.#writer.append('|');
				for (const cell of row.children) {
					metadata(cell, this.#state);
					const content = tableCellContent(cell);
					if (content !== cell) {
						metadata(content, this.#state);
					}
					this.#writer.append(' ');
					this.#writer.append(inline(content.children, this.#state, 0, true, this.#htmlMode, {
						tableCell: true
					}));
					this.#writer.append(' |');
				}
				if (rowIndex === 0 && !emptyHeader) {
					this.#tableSeparator(row.children.length, job.prefix);
				}
			}
		}
		#tableSeparator(columns, prefix) {
			this.#writer.append(`\n${prefix}|`);
			for (let column = 0; column < columns; column++) {
				this.#writer.append(' --- |');
			}
		}
	}
	function serialize(root, state, htmlMode = 'html') {
		return new Serializer(state, htmlMode).run(root);
	}

	const defaultLimits = {
		maxSourceLength: ui_bbcode_parser.conversionBudget.maxCharactersRead,
		maxNodes: ui_bbcode_parser.conversionBudget.maxTreeNodes,
		maxDepth: ui_bbcode_parser.conversionBudget.maxNestingLevels,
		maxOutputLength: ui_bbcode_parser.conversionBudget.maxCharactersWritten
	};
	const tagPattern = /\[(\/)?((?!\d)\w+|\*)(?=]|=|\s)(.*?)]/gs;
	const alignmentNames = new Set(['left', 'center', 'right', 'justify']);
	const decorationNames = new Set(['background', 'color', 'size', 'font', 'span']);
	function replaceUnknown(node, scheme, state) {
		if (!node.hasParent()) {
			return;
		}
		const name = node.getName();
		if (alignmentNames.has(name)) {
			state.add('structure-simplified');
			const paragraph = scheme.createElement({
				name: 'p'
			});
			node.replace(paragraph);
			paragraph.setChildren(node.getChildren());
		} else if (decorationNames.has(name)) {
			state.add('formatting-dropped');
			node.replace(...node.getChildren());
		} else {
			state.add('literal-fallback');
			ui_bbcode_parser.BBCodeParser.defaultOnUnknownHandler(node, scheme);
		}
	}
	class MarkdownFormatter {
		#options;
		#limits;
		constructor(options = {}) {
			if (!main_core.Type.isPlainObject(options)) {
				throw new TypeError('options must be an object');
			}
			this.#options = {
				normalize: options.normalize === undefined ? true : options.normalize,
				fileTag: options.fileTag === undefined ? 'disk' : options.fileTag,
				lossPolicy: options.lossPolicy === undefined ? 'allow' : options.lossPolicy,
				htmlMode: options.htmlMode === undefined ? 'html' : options.htmlMode
			};
			if (!main_core.Type.isBoolean(this.#options.normalize)) {
				throw new TypeError('normalize must be boolean');
			}
			if (!main_core.Type.isString(this.#options.fileTag) || !main_core.Type.isString(this.#options.lossPolicy)) {
				throw new TypeError('fileTag and lossPolicy must be strings');
			}
			if (!main_core.Type.isString(this.#options.htmlMode)) {
				throw new TypeError('htmlMode must be a string');
			}
			if (options.limits !== undefined && !main_core.Type.isPlainObject(options.limits)) {
				throw new TypeError('limits must be an object');
			}
			if (!['disk', 'file', 'none'].includes(this.#options.fileTag) || !['allow', 'reject'].includes(this.#options.lossPolicy) || !['html', 'markdown'].includes(this.#options.htmlMode)) {
				throw new RangeError('Invalid formatter option');
			}
			this.#limits = {
				...defaultLimits,
				...options.limits
			};
			for (const key of Object.keys(defaultLimits)) {
				const limit = this.#limits[key];
				if (!main_core.Type.isNumber(limit) && !Number.isNaN(limit)) {
					throw new TypeError('resource limits must be numbers');
				}
				if (!Number.isInteger(limit) || limit <= 0 || limit > defaultLimits[key]) {
					throw new RangeError('Invalid resource limit');
				}
			}
		}
		format(options) {
			const result = this.formatWithDiagnostics(options);
			if (result.status !== 'ok') {
				throw new MarkdownFormatError(result);
			}
			return result.markdown;
		}
		#parse(text, state) {
			try {
				return new ui_bbcode_parser.BBCodeParser({
					scheme: new ui_bbcode_model.DefaultBBCodeScheme({
						fileTag: this.#options.fileTag
					}),
					normalize: this.#options.normalize,
					linkify: false,
					onUnknown: (node, scheme) => replaceUnknown(node, scheme, state)
				}).parse(text);
			} catch {
				return state.fail('invalid-source');
			}
		}
		#checkSourceDepth(text, state) {
			const stack = [];
			const scheme = new ui_bbcode_model.DefaultBBCodeScheme({
				fileTag: this.#options.fileTag
			});
			const rawContents = ui_bbcode_parser.findRawContents(text);
			let raw = 0;
			for (const match of text.matchAll(tagPattern)) {
				const index = match.index;
				while (raw < rawContents.length && (rawContents[raw].close ?? text.length) <= index) {
					raw++;
				}
				const content = rawContents[raw];
				if (content !== undefined && content.open <= index) {
					if (content.open === index && stack.length + 1 > this.#limits.maxDepth) {
						state.fail('depth');
					}
					continue;
				}
				const closing = Boolean(match[1]);
				const name = match[2].toLowerCase();
				const attributes = (match[3] ?? '').trimEnd();
				if (closing) {
					const matchIndex = stack.lastIndexOf(name);
					if (matchIndex !== -1) {
						stack.splice(matchIndex);
					}
				} else if (scheme.getTagScheme(name)?.isVoid()) {
					continue;
				} else if (name !== '*' && !attributes.endsWith('/')) {
					stack.push(name);
				}
				if (stack.length > this.#limits.maxDepth) {
					state.fail('depth');
				}
			}
		}
		formatWithDiagnostics(options) {
			if (!main_core.Type.isPlainObject(options) || !(main_core.Type.isString(options.source) || options.source instanceof ui_bbcode_model.BBCodeNode)) {
				throw new TypeError('source must be BBCode text or a BBCodeNode');
			}
			const state = new FormatState(this.#limits);
			try {
				if (main_core.Type.isString(options.source) && options.source.length > this.#limits.maxSourceLength) {
					state.fail('source-length');
				}
				if (main_core.Type.isString(options.source)) {
					this.#checkSourceDepth(options.source, state);
				}
				const source = main_core.Type.isString(options.source) ? this.#parse(options.source, state) : options.source;
				const markdown = serialize(snapshot(source, state), state, this.#options.htmlMode);
				if (state.lossy && this.#options.lossPolicy === 'reject') {
					return {
						status: 'unsupported',
						markdown: null,
						dialect: 'gfm',
						lossy: true,
						diagnostics: state.diagnostics()
					};
				}
				return {
					status: 'ok',
					markdown,
					dialect: 'gfm',
					lossy: state.lossy,
					diagnostics: state.diagnostics()
				};
			} catch (error) {
				if (!(error instanceof FormatFailure)) {
					throw error;
				}
				return {
					status: error.status,
					markdown: null,
					dialect: 'gfm',
					lossy: state.lossy,
					diagnostics: state.diagnostics()
				};
			}
		}
	}

	exports.MarkdownFormatError = MarkdownFormatError;
	exports.MarkdownFormatter = MarkdownFormatter;

})(this.BX.UI.BBCode.Formatter = this.BX.UI.BBCode.Formatter || {}, BX.UI.BBCode, BX, BX.UI.BBCode, BX.UI.BBCode, BX.UI.LinkParser);
//# sourceMappingURL=markdown-formatter.bundle.js.map

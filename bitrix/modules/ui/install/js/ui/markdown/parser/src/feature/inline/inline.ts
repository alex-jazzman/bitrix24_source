import { Type } from 'main.core';
import { type MarkdownInlineNode } from '../../model/document/types';
import { type SourceText } from '../../lib/source/source';
import { type ParseContext } from '../parse/context';
import {
	asciiPunctuation,
	decodeEntities,
	decodeEntity,
	decodeString,
	exceedsLabelLength,
	normalizeReference,
	scanDestination,
	scanTitle,
} from './reference';
import { scanHtml } from './html';
import { contentEnd, FailedDomain, scanEmails, scanUrl, type Autolink } from './autolink';

type Draft = {
	type: MarkdownInlineNode['type'];
	start: number;
	end: number;
	value: string;
	children: Draft[];
	height: number;
	destination: string;
	title: string | null;
	referenceId: string | null;
};
type Token = { node: Draft; previous: Token | null; next: Token | null };
type Delimiter = {
	token: Token;
	marker: string;
	length: number;
	originalLength: number;
	canOpen: boolean;
	canClose: boolean;
	previous: Delimiter | null;
	next: Delimiter | null;
	ordinal: number;
};
type Bracket = {
	token: Token;
	image: boolean;
	after: boolean;
	contentStart: number;
	delimiter: Delimiter | null;
};
type LinkTarget = { destination: string; title: string | null; referenceId: string | null; end: number };

const whitespace = /^[\p{Zs}\t\n\r\f]$/u;
const punctuation = /^[\p{P}\p{S}]$/u;
const special = /[\t\n !&*<[\\\]_`~]/;
const emailLocalPart = /[\w!#$%&'*+./=?^`{|}~-]+/;
const emailDomainLabel = /[\dA-Za-z](?:[\dA-Za-z-]{0,61}[\dA-Za-z])?/;
const entityReference = /&(?:#[Xx][\dA-Fa-f]{1,6}|#\d{1,7}|[A-Za-z][\dA-Za-z]{1,31});/y;
const uriAutolink = /<([A-Za-z][\d+.A-Za-z-]{1,31}:[^ <>]*)>/y;
const emailAutolink = new RegExp(
	`<(${emailLocalPart.source}@${emailDomainLabel.source}(?:\\.${emailDomainLabel.source})*)>`,
	'y',
);

export function parseInline(source: SourceText, context: ParseContext, depth: number): MarkdownInlineNode[]
{
	return new InlineParser(source, context, depth).parse();
}

class InlineParser
{
	#source: SourceText;
	#context: ParseContext;
	#depth: number;
	#text: string;
	#joinSpaces: boolean;
	#head: Token | null = null;
	#tail: Token | null = null;
	#delimiterHead: Delimiter | null = null;
	#delimiterTail: Delimiter | null = null;
	#ordinal = 0;
	#brackets: Bracket[] = [];
	// a link deactivates every bracket still open below it, so counting them from the bottom is enough
	#inactiveBrackets = 0;
	#backticks: Map<number, number> = new Map();
	#failedHtml: Set<string> = new Set();
	#failedDomain: FailedDomain = new FailedDomain();
	#contentEnd: number;

	constructor(source: SourceText, context: ParseContext, depth: number)
	{
		this.#source = source;
		this.#text = source.text;
		this.#joinSpaces = source.continuousWithinLines;
		this.#context = context;
		this.#depth = depth;
		this.#contentEnd = contentEnd(this.#text);
		const runs = new Map<number, number>();
		for (let index = this.#text.length - 1; index >= 0; index--)
		{
			if (this.#text[index] !== '`')
			{
				continue;
			}
			const end = index + 1;
			while (index > 0 && this.#text[index - 1] === '`')
			{
				index--;
			}
			const length = end - index;
			const next = runs.get(length);
			if (next !== undefined)
			{
				this.#backticks.set(index, next);
			}
			// an escape can eat only the first backtick of a run, leaving a shorter run one position later
			const shortened = length > 1 ? runs.get(length - 1) : undefined;
			if (shortened !== undefined)
			{
				this.#backticks.set(index + 1, shortened);
			}
			runs.set(length, index);
		}
	}

	parse(): MarkdownInlineNode[]
	{
		let cursor = 0;
		while (cursor < this.#text.length)
		{
			cursor = this.#readToken(cursor);
		}
		this.#processDelimiters(null);

		return this.#materialize(this.#collect(this.#head, null), this.#depth);
	}

	#readToken(start: number): number
	{
		const character = this.#text[start];
		if (character === '[' || (character === '!' && this.#text[start + 1] === '['))
		{
			return this.#openBracket(start, character === '!');
		}

		switch (character)
		{
			case '\\': return this.#escape(start);
			case '`': return this.#code(start);
			case '*':
			case '_':
			case '~':
			{
				let end = start + 1;
				while (this.#text[end] === character)
				{
					end++;
				}

				if (character !== '~' || end - start <= 2)
				{
					this.#addDelimiter(start, end, character);
				}
				else
				{
					this.#append(this.#draft('text', start, end, this.#text.slice(start, end)));
				}

				return end;
			}
			case ']': return this.#closeBracket(start);
			case '<': return this.#angle(start);
			case '&': return this.#entity(start);
			case '\n':
			case ' ':
			case '\t': return this.#space(start);
			default: return this.#plainText(start);
		}
	}

	#plainText(start: number): number
	{
		const end = this.#textRun(start);
		const link = this.#extendedAutolink(start, end);
		const textEnd = link ? link.start : end;
		if (textEnd > start)
		{
			this.#append(this.#draft('text', start, textEnd, this.#text.slice(start, textEnd)));
		}

		if (!link)
		{
			return end;
		}
		this.#append(this.#autolinkDraft(link));

		return link.end;
	}

	// like the reference, an address is taken whole while tokenizing, before emphasis characters inside it
	// could pair up; within an open bracket it is not looked for at all
	#extendedAutolink(start: number, end: number): Autolink | null
	{
		if (this.#brackets.length > 0)
		{
			return null;
		}

		for (let cursor = start; cursor < end; cursor++)
		{
			if (/[HWhw]/.test(this.#text[cursor]))
			{
				const link = scanUrl(this.#text, cursor, this.#contentEnd, this.#failedDomain);
				if (link)
				{
					return link;
				}
			}
		}

		return null;
	}

	#autolinkDraft(link: Autolink): Draft
	{
		const node = this.#draft('link', link.start, link.end);
		node.destination = decodeEntities(link.destination);
		node.children = [
			this.#draft('text', link.start, link.end, decodeEntities(this.#text.slice(link.start, link.end))),
		];
		node.height = 1;

		return node;
	}

	// a run of spaces and tabs belongs to the surrounding text unless it borders a line break,
	// where #space owns the decision between a hard break, a soft break and dropped trailing whitespace
	#textRun(start: number): number
	{
		let cursor = start + 1;
		while (cursor < this.#text.length)
		{
			const character = this.#text[cursor];
			if (!special.test(character))
			{
				cursor++;
				continue;
			}

			if (!this.#joinSpaces || (character !== ' ' && character !== '\t'))
			{
				break;
			}
			const after = this.#skipIndent(cursor);
			if (after === this.#text.length || this.#text[after] === '\n')
			{
				break;
			}
			cursor = after;
		}

		return cursor;
	}

	#escape(start: number): number
	{
		const next = this.#text[start + 1] ?? '';
		if (next === '\n')
		{
			this.#append(this.#draft('hardBreak', start, start + 2));

			return this.#skipIndent(start + 2);
		}
		const escaped = asciiPunctuation.test(next);
		const end = start + (escaped ? 2 : 1);
		this.#append(this.#draft('text', start, end, escaped ? next : '\\'));

		return end;
	}

	#code(start: number): number
	{
		let cursor = start;
		while (this.#text[cursor] === '`')
		{
			cursor++;
		}
		const closing = this.#backticks.get(start);
		if (closing === undefined)
		{
			this.#append(this.#draft('text', start, cursor, this.#text.slice(start, cursor)));

			return cursor;
		}
		let value = this.#text.slice(cursor, closing).replaceAll('\n', ' ');
		if (value.startsWith(' ') && value.endsWith(' ') && /[^ ]/.test(value))
		{
			value = value.slice(1, -1);
		}
		const end = closing + cursor - start;
		this.#append(this.#draft('inlineCode', start, end, value));

		return end;
	}

	#openBracket(start: number, image: boolean): number
	{
		const previous = this.#brackets.at(-1);
		if (previous)
		{
			previous.after = true;
		}
		const end = start + (image ? 2 : 1);
		const token = this.#append(this.#draft('text', start, end, this.#text.slice(start, end)));
		this.#brackets.push({ token, image, after: false, contentStart: end, delimiter: this.#delimiterTail });

		return end;
	}

	#entity(start: number): number
	{
		entityReference.lastIndex = start;
		const entity = entityReference.exec(this.#text);
		const value = entity ? decodeEntity(entity[0]) : '&';
		const end = start + (entity ? entity[0].length : 1);
		this.#append(this.#draft('text', start, end, value));

		return end;
	}

	#space(start: number): number
	{
		let cursor = this.#skipIndent(start);
		if (this.#text[cursor] === '\n')
		{
			const hard = cursor - start >= 2 && this.#text.slice(cursor - 2, cursor) === '  ';
			this.#append(this.#draft(hard ? 'hardBreak' : 'softBreak', hard ? start : cursor, cursor + 1));
			cursor = this.#skipIndent(cursor + 1);
		}
		else if (cursor < this.#text.length)
		{
			this.#append(this.#draft('text', start, cursor, this.#text.slice(start, cursor)));
		}

		return cursor;
	}

	#draft(type: Draft['type'], start: number, end: number, value = ''): Draft
	{
		return { type, start, end, value, children: [], height: 0, destination: '', title: null, referenceId: null };
	}

	#append(node: Draft): Token
	{
		const token = { node, previous: this.#tail, next: null };
		if (this.#tail)
		{
			this.#tail.next = token;
		}
		else
		{
			this.#head = token;
		}
		this.#tail = token;

		return token;
	}

	#removeToken(token: Token): void
	{
		const { previous, next } = token;
		if (previous)
		{
			previous.next = next;
		}
		else
		{
			this.#head = next;
		}

		if (next)
		{
			next.previous = previous;
		}
		else
		{
			this.#tail = previous;
		}
	}

	#skipIndent(start: number): number
	{
		let cursor = start;
		while (this.#text[cursor] === ' ' || this.#text[cursor] === '\t')
		{
			cursor++;
		}

		return cursor;
	}

	// a dot in a regular expression never matches U+2028 and U+2029, so the code point is read directly
	#codePointBefore(index: number): number
	{
		const last = this.#text.codePointAt(index - 1) ?? 10;
		const pair = last >= 0xDC00 && last <= 0xDFFF ? this.#text.codePointAt(index - 2) : undefined;

		return pair !== undefined && pair > 0xFFFF ? pair : last;
	}

	#addDelimiter(start: number, end: number, marker: string): void
	{
		const before = start === 0 ? '\n' : String.fromCodePoint(this.#codePointBefore(start));
		const after = String.fromCodePoint(this.#text.codePointAt(end) ?? 10);
		const left = !whitespace.test(after)
			&& (!punctuation.test(after) || whitespace.test(before) || punctuation.test(before));
		const right = !whitespace.test(before)
			&& (!punctuation.test(before) || whitespace.test(after) || punctuation.test(after));
		const token = this.#append(this.#draft('text', start, end, this.#text.slice(start, end)));
		const delimiter: Delimiter = {
			token,
			marker,
			length: end - start,
			originalLength: end - start,
			canOpen: left && (marker !== '_' || !right || punctuation.test(before)),
			canClose: right && (marker !== '_' || !left || punctuation.test(after)),
			previous: this.#delimiterTail,
			next: null,
			ordinal: ++this.#ordinal,
		};
		if (this.#delimiterTail)
		{
			this.#delimiterTail.next = delimiter;
		}
		else
		{
			this.#delimiterHead = delimiter;
		}
		this.#delimiterTail = delimiter;
	}

	#removeDelimiter(delimiter: Delimiter): void
	{
		const { previous, next } = delimiter;
		if (previous)
		{
			previous.next = next;
		}
		else
		{
			this.#delimiterHead = next;
		}

		if (next)
		{
			next.previous = previous;
		}
		else
		{
			this.#delimiterTail = previous;
		}
	}

	#processDelimiters(bottom: Delimiter | null): void
	{
		const lowerBounds = new Map<string, number>();
		let closer = bottom ? bottom.next : this.#delimiterHead;
		while (closer)
		{
			if (!closer.canClose)
			{
				closer = closer.next;
				continue;
			}
			const key = `${closer.marker}:${closer.canOpen}:${closer.originalLength % 3}`;
			const lower = lowerBounds.get(key) ?? (bottom?.ordinal ?? 0);
			const opener = this.#findOpener(closer, lower);
			if (!opener)
			{
				lowerBounds.set(key, closer.previous?.ordinal ?? 0);
				const next = closer.next;
				if (!closer.canOpen)
				{
					this.#removeDelimiter(closer);
				}
				closer = next;
				continue;
			}
			closer = this.#wrapDelimiters({ opener, closer });
		}
		let remainder = bottom ? bottom.next : this.#delimiterHead;
		while (remainder)
		{
			const next = remainder.next;
			this.#removeDelimiter(remainder);
			remainder = next;
		}
	}

	#findOpener(closer: Delimiter, lower: number): Delimiter | null
	{
		let opener = closer.previous;
		while (opener && opener.ordinal > lower)
		{
			if (this.#delimitersMatch(opener, closer))
			{
				return opener;
			}
			opener = opener.previous;
		}

		return null;
	}

	#delimitersMatch(opener: Delimiter, closer: Delimiter): boolean
	{
		if (opener.marker !== closer.marker || !opener.canOpen)
		{
			return false;
		}

		if (opener.marker === '~')
		{
			return opener.length === closer.length;
		}
		const oddMatch = (closer.canOpen || opener.canClose)
			&& (opener.originalLength + closer.originalLength) % 3 === 0
			&& (opener.originalLength % 3 !== 0 || closer.originalLength % 3 !== 0);

		return !oddMatch;
	}

	#wrapDelimiters(pair: { opener: Delimiter; closer: Delimiter }): Delimiter | null
	{
		const { opener, closer } = pair;
		const used = opener.length >= 2 && closer.length >= 2 ? 2 : 1;
		const children = this.#collect(opener.token.next, closer.token);
		const type = opener.marker === '~' ? 'strikethrough' : (used === 2 ? 'strong' : 'emphasis');
		const node = this.#draft(type, opener.token.node.end - used, closer.token.node.start + used);
		node.children = children;
		node.height = 1 + children.reduce((height, child) => Math.max(height, child.height), 0);
		this.#context.factory.checkDepth(this.#depth + node.height);
		const wrapper: Token = { node, previous: opener.token, next: closer.token };
		opener.token.next = wrapper;
		closer.token.previous = wrapper;
		let inside = opener.next;
		while (inside && inside !== closer)
		{
			const next = inside.next;
			this.#removeDelimiter(inside);
			inside = next;
		}
		opener.length -= used;
		closer.length -= used;
		opener.token.node.end -= used;
		opener.token.node.value = opener.marker.repeat(opener.length);
		closer.token.node.start += used;
		closer.token.node.value = closer.marker.repeat(closer.length);
		if (opener.length === 0)
		{
			this.#removeToken(opener.token);
			this.#removeDelimiter(opener);
		}

		if (closer.length === 0)
		{
			const next = closer.next;
			this.#removeToken(closer.token);
			this.#removeDelimiter(closer);

			return next;
		}

		return closer;
	}

	#collect(start: Token | null, end: Token | null): Draft[]
	{
		const nodes: Draft[] = [];
		let token = start;
		while (token && token !== end)
		{
			nodes.push(token.node);
			token = token.next;
		}

		return nodes;
	}

	#closeBracket(start: number): number
	{
		const bracket = this.#brackets.pop();
		const deactivated = this.#brackets.length < this.#inactiveBrackets;
		this.#inactiveBrackets = Math.min(this.#inactiveBrackets, this.#brackets.length);
		if (!bracket || (deactivated && !bracket.image))
		{
			this.#append(this.#draft('text', start, start + 1, ']'));

			return start + 1;
		}
		const target = this.#linkTarget(bracket, start);
		if (!target)
		{
			this.#append(this.#draft('text', start, start + 1, ']'));

			return start + 1;
		}
		this.#processDelimiters(bracket.delimiter);
		const children = this.#collect(bracket.token.next, null);
		const node = this.#draft(bracket.image ? 'image' : 'link', bracket.token.node.start, target.end);
		node.children = children;
		node.destination = target.destination;
		node.title = target.title;
		node.referenceId = target.referenceId;
		node.height = 1 + children.reduce((height, child) => Math.max(height, child.height), 0);
		this.#context.factory.checkDepth(this.#depth + node.height);
		bracket.token.node = node;
		bracket.token.next = null;
		this.#tail = bracket.token;
		if (!bracket.image)
		{
			this.#inactiveBrackets = this.#brackets.length;
		}

		return target.end;
	}

	#linkTarget(bracket: Bracket, close: number): LinkTarget | null
	{
		if (this.#text[close + 1] === '(')
		{
			const target = this.#inlineLinkTarget(close + 2);
			if (target)
			{
				return target;
			}
		}
		let label = this.#text.slice(bracket.contentStart, close);
		let end = close + 1;
		let explicit = false;
		if (this.#text[end] === '[')
		{
			const reference = this.#referenceLabel(end);
			if (reference)
			{
				if (reference.value.length > 0)
				{
					label = reference.value;
					explicit = true;
				}
				end = reference.end;
			}
		}

		if ((!explicit && bracket.after) || exceedsLabelLength(label))
		{
			return null;
		}
		const identifier = normalizeReference(label);
		const reference = this.#context.references.get(identifier);

		return reference ? { ...reference, referenceId: identifier, end } : null;
	}

	#inlineLinkTarget(start: number): LinkTarget | null
	{
		let cursor = this.#skipLinkWhitespace(start);
		const destination = this.#text[cursor] === ')'
			? { value: '', end: cursor }
			: scanDestination(this.#text, cursor);
		if (!destination)
		{
			return null;
		}
		cursor = this.#skipLinkWhitespace(destination.end);
		const title = cursor > destination.end ? scanTitle(this.#text, cursor) : null;
		if (title)
		{
			cursor = this.#skipLinkWhitespace(title.end);
		}

		return this.#text[cursor] === ')'
			? { destination: destination.value, title: title?.value ?? null, referenceId: null, end: cursor + 1 }
			: null;
	}

	#referenceLabel(start: number): { value: string; end: number } | null
	{
		let cursor = start + 1;
		let length = 0;
		while (cursor < this.#text.length && length <= 999)
		{
			if (this.#text[cursor] === '[')
			{
				return null;
			}

			if (this.#text[cursor] === ']')
			{
				return { value: this.#text.slice(start + 1, cursor), end: cursor + 1 };
			}
			const escaped = this.#text[cursor] === '\\' && asciiPunctuation.test(this.#text[cursor + 1] ?? '');
			const pair = !escaped && (this.#text.codePointAt(cursor) ?? 0) > 0xFFFF;
			cursor += escaped || pair ? 2 : 1;
			length += escaped ? 2 : 1;
		}

		return null;
	}

	#skipLinkWhitespace(start: number): number
	{
		let cursor = start;
		while (/[\t\n ]/.test(this.#text[cursor] ?? ''))
		{
			cursor++;
		}

		return cursor;
	}

	#angle(start: number): number
	{
		uriAutolink.lastIndex = start;
		emailAutolink.lastIndex = start;
		const candidate = uriAutolink.exec(this.#text);
		const uri = candidate && [...candidate[1]].every((character) => {
			const code = character.codePointAt(0) ?? 0;

			return code > 32 && code !== 127;
		}) ? candidate : null;
		const email = uri ? null : emailAutolink.exec(this.#text);
		const match = uri ?? email;
		if (match)
		{
			const end = start + match[0].length;
			const node = this.#draft('link', start, end);
			const value = decodeEntities(match[1]);
			node.destination = email ? `mailto:${value}` : value;
			node.children = [this.#draft('text', start + 1, end - 1, value)];
			node.height = 1;
			this.#append(node);

			return end;
		}
		const end = scanHtml(this.#text, start, this.#failedHtml);
		if (!Type.isNull(end))
		{
			this.#append(this.#draft('htmlInline', start, end, this.#text.slice(start, end)));

			return end;
		}
		this.#append(this.#draft('text', start, start + 1, '<'));

		return start + 1;
	}

	#emailAutolinks(drafts: Draft[]): Draft[]
	{
		const result: Draft[] = [];
		for (let index = 0; index < drafts.length; index++)
		{
			const first = drafts[index];
			if (first.type !== 'text')
			{
				result.push(first);
				continue;
			}
			let end = first.end;
			let last = index;
			while (last + 1 < drafts.length && drafts[last + 1].type === 'text' && drafts[last + 1].start === end)
			{
				end = drafts[++last].end;
			}
			const links = scanEmails(this.#text, first.start, end);
			if (links.length === 0)
			{
				for (; index <= last; index++)
				{
					result.push(drafts[index]);
				}
				index--;
				continue;
			}

			for (const draft of this.#linkedText(first.start, end, links))
			{
				result.push(draft);
			}
			index = last;
		}

		return result;
	}

	#linkedText(start: number, end: number, links: Autolink[]): Draft[]
	{
		const result: Draft[] = [];
		let cursor = start;
		for (const link of links)
		{
			if (link.start > cursor)
			{
				result.push(this.#draft('text', cursor, link.start, decodeString(this.#text.slice(cursor, link.start))));
			}
			result.push(this.#autolinkDraft(link));
			cursor = link.end;
		}

		if (cursor < end)
		{
			result.push(this.#draft('text', cursor, end, decodeString(this.#text.slice(cursor, end))));
		}

		return result;
	}

	#materialize(inputDrafts: Draft[], depth: number, insideLink = false): MarkdownInlineNode[]
	{
		const drafts = insideLink ? inputDrafts : this.#emailAutolinks(inputDrafts);
		const result: MarkdownInlineNode[] = [];
		for (let index = 0; index < drafts.length; index++)
		{
			const draft = drafts[index];
			this.#context.factory.checkDepth(depth);
			if (draft.type === 'text')
			{
				const fragments = [draft.value];
				let end = draft.end;
				let next = drafts[index + 1];
				while (next?.type === 'text'
					&& this.#source.rangeEnd(draft.start, end) === this.#source.rangeStart(next.start))
				{
					index++;
					fragments.push(next.value);
					end = next.end;
					next = drafts[index + 1];
				}
				result.push(this.#context.factory.create({
					type: 'text',
					range: this.#source.range(draft.start, end),
					value: fragments.join(''),
				}, depth));
				continue;
			}
			const range = this.#source.range(draft.start, draft.end);
			const type = draft.type;
			switch (type)
			{
				case 'inlineCode':
				case 'htmlInline': {
					result.push(this.#context.factory.create({ type, range, value: draft.value }, depth));

					break;
				}
				case 'hardBreak':
				case 'softBreak': {
					result.push(this.#context.factory.create({ type, range }, depth));

					break;
				}

				case 'image': {
					result.push(this.#context.factory.create({
						type: 'image',
						range,
						destination: draft.destination,
						title: draft.title,
						referenceId: draft.referenceId,
						alt: this.#alt(draft.children),
					}, depth));

					break;
				}

				case 'link': {
					const children: MarkdownInlineNode[] = [];
					const node = this.#context.factory.create({
						type: 'link' as const,
						range,
						destination: draft.destination,
						title: draft.title,
						referenceId: draft.referenceId,
						children,
					}, depth);
					children.push(...this.#materialize(draft.children, depth + 1, true));
					result.push(node);

					break;
				}

				default: {
					const children: MarkdownInlineNode[] = [];
					const node = this.#context.factory.create({ type, range, children }, depth);
					children.push(...this.#materialize(draft.children, depth + 1, insideLink));
					result.push(node);
				}
			}
		}

		return result;
	}

	#alt(children: Draft[]): string
	{
		const fragments: string[] = [];
		const stack = [...children].reverse();
		while (stack.length > 0)
		{
			const node = stack.pop();
			if (!node)
			{
				break;
			}

			if (node.type === 'hardBreak' || node.type === 'softBreak')
			{
				fragments.push(' ');
			}
			else if (node.children.length > 0)
			{
				for (let index = node.children.length - 1; index >= 0; index--)
				{
					stack.push(node.children[index]);
				}
			}
			else if (node.type !== 'htmlInline')
			{
				fragments.push(node.value);
			}
		}

		return fragments.join('');
	}
}

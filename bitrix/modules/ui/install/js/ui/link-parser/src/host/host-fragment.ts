import { CharClass } from '../scanner/char-class';
import { type TldRegistry } from './tld-registry';

const MAX_LABEL_LENGTH: number = 63;
export const MAX_DOMAIN_LENGTH: number = 253;
const MAX_LOCAL_PART_LENGTH: number = 64;
// A label never starts or ends with a hyphen, and an underscore around it is Markdown or a code identifier.
const LABEL_EDGE_PATTERN: RegExp = /^[_-]|[_-]$/;
// Soft hyphen, middle dot, ZWNJ, ZWJ and katakana middle dot.
const LABEL_JOINERS: Set<number> = new Set([0xAD, 0xB7, 0x200C, 0x200D, 0x30FB]);
const TRAILING_JOINERS_PATTERN: RegExp = /[_-]+$/;
// A word glued to a top-level domain by a hyphen is cut off when it is not ASCII, as in `company.ru-там`,
// or after the classic gTLDs, as in `booking.com-like`. Other ASCII words are parts of names such as
// `ui.design-tokens` or `ui.markdown.to-bbcode`, where `to` is a country code.
const CLASSIC_TLD_PATTERN: RegExp = /^(?:com|net|org)$/i;
const NON_ASCII_PATTERN: RegExp = /[\u0080-\uFFFF]/;

/**
 * Host-like fragment read from the text: dot-separated labels of a domain or of an email local part.
 */
export class HostFragment
{
	readonly value: string;
	readonly start: number;
	readonly end: number;

	#labels: string[] | null = null;

	constructor(value: string, start: number)
	{
		this.value = value;
		this.start = start;
		this.end = start + value.length;
	}

	get labels(): string[]
	{
		this.#labels ??= this.value === '' ? [] : this.value.split('.');

		return this.#labels;
	}

	get lastLabel(): string
	{
		return this.value.slice(this.value.lastIndexOf('.') + 1);
	}

	get labelOverflow(): boolean
	{
		return this.labels.some((label) => [...label].length > MAX_LABEL_LENGTH);
	}

	/**
	 * End of the fragment before trailing hyphens and underscores. A host never ends with them, so they are
	 * a dash after the link or close Markdown emphasis or a code identifier, as in `_http://127.0.0.1_`.
	 */
	get endBeforeTrailingMarks(): number
	{
		return this.start + this.value.replace(TRAILING_JOINERS_PATTERN, '').length;
	}

	isDomain(tlds: TldRegistry): boolean
	{
		return this.value.includes('.')
			&& this.value.length <= MAX_DOMAIN_LENGTH
			&& tlds.has(this.lastLabel)
			&& !this.labelOverflow
			&& this.labels.every((label) => label !== '' && !LABEL_EDGE_PATTERN.test(label))
			&& ![...this.value].some((char) => CharClass.isSymbol(char.codePointAt(0)));
	}

	/**
	 * The fragment when it is a domain, otherwise its longest domain prefix before a word glued to it:
	 * after a dot, as in `example.com.Там` or `example.com.It`, or after a hyphen or underscore, as in
	 * `booking.com-like` or `ok.ru_`. A lowercase label after a dot does not cut the fragment,
	 * so `api.dev.local` is not a domain.
	 */
	domainPart(tlds: TldRegistry): HostFragment | null
	{
		// An overlong fragment may be cut by the reader, so its prefix is not a domain either.
		// Without a dot neither the fragment nor its prefix is a domain.
		if (this.value.length > MAX_DOMAIN_LENGTH || !this.value.includes('.'))
		{
			return null;
		}

		const { labels } = this;
		if (this.isDomain(tlds) && !endsWithGluedWord(labels))
		{
			return this;
		}

		// The last label of each candidate prefix, from the longest prefix to the shortest one.
		const lastLabels: Array<{ start: number; label: string }> = [];
		let labelStart = 0;
		for (let i = 0; i < labels.length; i++)
		{
			const next = labels[i + 1];
			const isLast = next === undefined;
			if (i > 0 && (isLast ? !endsWithGluedWord(labels) : startsWord(next) && isLowerCase(labels[i])))
			{
				lastLabels.unshift({ start: labelStart, label: labels[i] });
			}

			labelStart += labels[i].length + 1;
		}

		for (const { start, label } of lastLabels)
		{
			// The top-level domain is checked first, so a prefix is built only for a probable domain.
			const domain = cutGluedWord(label)
				.filter((length) => tlds.has(label.slice(0, length)))
				.map((length) => this.#prefix(start + length))
				.find((candidate) => candidate.isDomain(tlds));
			if (domain !== undefined)
			{
				return domain;
			}
		}

		return null;
	}

	isEmailLocalPart(): boolean
	{
		return this.value !== '' && [...this.value].length <= MAX_LOCAL_PART_LENGTH;
	}

	#prefix(length: number): HostFragment
	{
		return new HostFragment(this.value.slice(0, length), this.start);
	}
}

/**
 * A label that starts with an uppercase or non-ASCII letter is a word glued after a dot, not a subdomain.
 */
function startsWord(label: string): boolean
{
	const first = label.codePointAt(0) as number;

	return first >= 0x80 || (first >= 0x41 && first <= 0x5A);
}

function isLowerCase(label: string): boolean
{
	return label === label.toLowerCase();
}

/**
 * A capitalized word after a lowercase label, as `It` in `example.com.It works`, starts a sentence,
 * even when it is a top-level domain itself. All-caps names such as `WWW.EXAMPLE.COM` are kept.
 */
function endsWithGluedWord(labels: string[]): boolean
{
	if (labels.length < 3)
	{
		return false;
	}

	const last = labels[labels.length - 1];
	const isCapitalized = last.length > 1 && startsWord(last) && isLowerCase(last.slice(1));

	return isCapitalized && last !== last.toLowerCase() && isLowerCase(labels[labels.length - 2]);
}

/**
 * Index of the first joiner inside a label in UTF-16 units, or -1. Joiners are BMP characters.
 */
function joinerIndex(label: string): number
{
	for (let i = 1; i < label.length; i++)
	{
		if (LABEL_JOINERS.has(label.codePointAt(i) as number))
		{
			return i;
		}
	}

	return -1;
}

/**
 * Lengths of the last label and of its variants without a word glued to it by a hyphen, an underscore
 * or a joiner.
 */
function cutGluedWord(label: string): number[]
{
	const lengths = [label.length];
	const trimmed = label.replace(TRAILING_JOINERS_PATTERN, '');
	if (trimmed !== label)
	{
		lengths.push(trimmed.length);
	}

	// A middle dot or an invisible joiner inside a label is taken only before more label characters,
	// so after a top-level domain it glues a word, as in `ok.ru·x`.
	const joiner = joinerIndex(label);
	if (joiner > 0)
	{
		lengths.push(joiner);
	}

	const hyphen = label.indexOf('-');
	const isGluedWord = NON_ASCII_PATTERN.test(label.slice(hyphen + 1))
		|| CLASSIC_TLD_PATTERN.test(label.slice(0, hyphen));
	if (hyphen > 0 && isGluedWord)
	{
		lengths.push(hyphen);
	}

	return lengths;
}

import { TLD_LIST } from './tld-list';

const NON_ASCII_PATTERN: RegExp = /[\u0080-\uFFFF]/;

export class TldRegistry
{
	static #default: TldRegistry | null = null;

	#tlds: Set<string>;

	static default(): TldRegistry
	{
		TldRegistry.#default ??= new TldRegistry(TLD_LIST.split(' '));

		return TldRegistry.#default;
	}

	constructor(tlds: string[])
	{
		this.#tlds = new Set(tlds.map((tld) => tld.toLowerCase()));
	}

	/**
	 * An ASCII label matches in any case. A non-ASCII label matches only in lower or upper case,
	 * so words such as `Москва` or `Онлайн` after a dot are not taken for top-level domains.
	 */
	has(label: string): boolean
	{
		const lowerCase = label.toLowerCase();
		if (NON_ASCII_PATTERN.test(label) && label !== lowerCase && label !== label.toUpperCase())
		{
			return false;
		}

		return this.#tlds.has(lowerCase);
	}
}

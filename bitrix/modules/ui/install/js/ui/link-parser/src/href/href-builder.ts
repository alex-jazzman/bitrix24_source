import { type LinkParserOptions } from '../types';

type DefaultProtocol = NonNullable<LinkParserOptions['defaultProtocol']>;

const MAILTO: string = 'mailto:';

export class HrefBuilder
{
	#defaultProtocol: DefaultProtocol;

	constructor(defaultProtocol: DefaultProtocol)
	{
		this.#defaultProtocol = defaultProtocol;
	}

	bare(value: string): string
	{
		return `${this.#defaultProtocol}://${value}`;
	}

	protocolRelative(value: string): string
	{
		return `${this.#defaultProtocol}:${value}`;
	}

	/**
	 * `mailto:` with the address. `%`, `?` and `#` of the local part are encoded, as RFC 6068 requires:
	 * otherwise `test.ru?x@mail.ru` would be sent to `test.ru` with a header `x@mail.ru`.
	 */
	email(value: string): string
	{
		const at = value.indexOf('@');
		const localPart = value.slice(0, at).replaceAll(/[#%?]/g, (char) => encodeURIComponent(char));

		return `${MAILTO}${localPart}${value.slice(at)}`;
	}
}

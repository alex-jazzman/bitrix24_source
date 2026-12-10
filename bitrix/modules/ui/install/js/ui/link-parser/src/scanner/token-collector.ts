import { type LinkParserToken, type LinkToken } from '../types';

export class TokenCollector
{
	#text: string;
	#tokens: LinkParserToken[] = [];
	#position: number = 0;

	constructor(text: string)
	{
		this.#text = text;
	}

	addLink(token: LinkToken): void
	{
		this.#addText(token.start);
		this.#tokens.push(token);
		this.#position = token.end;
	}

	finish(): LinkParserToken[]
	{
		this.#addText(this.#text.length);

		return this.#tokens;
	}

	#addText(end: number): void
	{
		if (end <= this.#position)
		{
			return;
		}

		this.#tokens.push({ type: 'text', value: this.#text.slice(this.#position, end), start: this.#position, end });
		this.#position = end;
	}
}

import { FormatState } from '../format/state';

export class Writer
{
	#state: FormatState;
	#parts: string[] = [];
	#length = 0;

	constructor(state: FormatState)
	{
		this.#state = state;
	}

	append(value: string): void
	{
		if (this.#length + value.length > this.#state.limits.maxOutputLength)
		{
			this.#state.fail('output-length');
		}
		this.#length += value.length;
		this.#parts.push(value);
	}

	appendAll(parts: Iterable<string>): void
	{
		for (const part of parts)
		{
			this.append(part);
		}
	}

	toString(): string
	{
		return this.#parts.join('');
	}
}

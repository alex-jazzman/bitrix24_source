import { Type } from 'main.core';
import { toAsciiLowerCase } from './ascii';

export type TreeIndex = Map<number, [boolean, TreeIndex]>;

export type TokenTreeOptions = {
	ignoreCase?: boolean,
};

export class TokenTree
{
	#index: TreeIndex = new Map();
	#ignoreCase: boolean;

	constructor(options: TokenTreeOptions = {})
	{
		this.#ignoreCase = options.ignoreCase === true;
	}

	getTreeIndex(): TreeIndex
	{
		return this.#index;
	}

	isIgnoreCase(): boolean
	{
		return this.#ignoreCase;
	}

	addToken(token: string): void
	{
		if (!Type.isStringFilled(token))
		{
			return;
		}

		let index = this.#index;
		const codePoints = [...token].map((char) => this.#normalize(char.codePointAt(0) as number));
		for (let i = 0; i < codePoints.length; i++)
		{
			const codePoint = codePoints[i];
			if (i === codePoints.length - 1)
			{
				if (index.has(codePoint))
				{
					(index.get(codePoint) as [boolean, TreeIndex])[0] = true;
				}
				else
				{
					index.set(codePoint, [true, new Map()]);
				}
			}
			else
			{
				if (!index.has(codePoint))
				{
					index.set(codePoint, [false, new Map()]);
				}

				[, index] = index.get(codePoint) as [boolean, TreeIndex];
			}
		}
	}

	#normalize(codePoint: number): number
	{
		return this.#ignoreCase ? toAsciiLowerCase(codePoint) : codePoint;
	}
}

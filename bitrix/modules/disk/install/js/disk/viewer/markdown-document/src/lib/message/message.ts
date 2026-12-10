import { Loc, Type } from 'main.core';

export function getMessage(code: string, replacements: Record<string, string> = {}): string
{
	const message = Loc.getMessage(code, replacements);

	return Type.isStringFilled(message) ? message : '';
}

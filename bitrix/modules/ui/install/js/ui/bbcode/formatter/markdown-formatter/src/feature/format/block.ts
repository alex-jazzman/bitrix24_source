import { Type } from 'main.core';
import { DefaultBBCodeScheme } from 'ui.bbcode.model';

const scheme = new DefaultBBCodeScheme({ fileTag: 'none' } as never);

// A block tag of the scheme: Markdown writes it as a block of its own.
export function isBlockName(name: string | undefined): boolean
{
	return Type.isStringFilled(name) && (scheme.getTagScheme(name)?.hasGroup('#block') ?? false);
}

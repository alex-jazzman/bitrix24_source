import { normalizeExtension } from '../../model/format-policy/format-policy';

/**
 * Splits what was typed or pasted into the field: a comma is the only separator, and what
 * stands between two of them is one extension. Whether it is an extension at all is decided
 * by the server, so nothing but the normalization of the model happens here.
 */
export function parseExtensionList(rawExtensions: string): string[]
{
	return rawExtensions
		.split(',')
		.map((rawExtension) => normalizeExtension(rawExtension))
		.filter((extension) => extension !== '')
	;
}

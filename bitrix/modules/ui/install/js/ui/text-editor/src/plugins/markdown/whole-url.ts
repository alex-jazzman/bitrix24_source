import { isUrl } from 'ui.bbcode.parser';

/**
 * Whether the whole paste is a link and belongs to the link plugin rather than to Markdown.
 */
export function isWholeUrl(source: string): boolean
{
	return isUrl(source);
}

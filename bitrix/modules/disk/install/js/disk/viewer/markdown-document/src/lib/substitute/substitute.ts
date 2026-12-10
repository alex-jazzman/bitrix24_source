import { MERMAID_PLACEHOLDER_PREFIX, MERMAID_PLACEHOLDER_SUFFIX } from '../../const/placeholder';

// Function replacement (not a string) so `$&`, `$$` etc. in the svg/source aren't treated as
// special replacement patterns and reinjected into the html.
export function substitute(html: string, index: number, replacement: string): string
{
	const token = `${MERMAID_PLACEHOLDER_PREFIX}${index}${MERMAID_PLACEHOLDER_SUFFIX}`;

	return html.replaceAll(token, () => replacement);
}

/**
 * The index the web `LAST_SCHEME_START_PATTERN` of `bare-link-matcher.ts` gives to `search`: the start of the
 * part after the last dot or hyphen, or -1 when there is no such delimiter or nothing follows it.
 *
 * The pattern is a lookbehind, which J2V8 and old JavaScriptCore cannot parse, so the mobile build of
 * ui.link-parser inlines this text instead.
 */
export function lastSchemeStart(value)
{
	const delimiter = Math.max(value.lastIndexOf('.'), value.lastIndexOf('-'));
	if (delimiter === -1 || delimiter === value.length - 1)
	{
		return -1;
	}

	return delimiter + 1;
}

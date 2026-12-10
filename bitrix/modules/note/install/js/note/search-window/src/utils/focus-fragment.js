const CONTEXT_BEFORE_MATCH = 50;

/**
 * A fragment of the window may begin up to a whole sentence (220 characters) before its first match, while the
 * preview shows its first three lines - about 120 characters in a 280px column. A longer lead is cut down to the
 * last words before the match, so the match is always on the first or the second line.
 *
 * The fragment is escaped text with <mark> as its only HTML: the lead holds no tags, and cutting it after a space
 * never splits an entity.
 */
export function focusFragment(fragment)
{
	const match = fragment.indexOf('<mark>');
	if (match <= 0)
	{
		return fragment;
	}

	const lead = fragment.slice(0, match);
	if (plainLength(lead) <= CONTEXT_BEFORE_MATCH + 10)
	{
		return fragment;
	}

	let cut = lead.length;
	while (cut > 0 && plainLength(lead.slice(cut)) < CONTEXT_BEFORE_MATCH)
	{
		const space = lead.lastIndexOf(' ', cut - 2);
		if (space < 0)
		{
			break;
		}
		cut = space + 1;
	}

	return cut > 0 && cut < lead.length ? `…${fragment.slice(cut)}` : fragment;
}

function plainLength(html)
{
	return html.replaceAll(/&[#\w]+;/g, '_').length;
}

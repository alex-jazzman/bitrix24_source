// The threshold of the next page: no more than one screen of content is left below the visible
// area. The rule is taken from the messenger (im.v2.lib.utils, isOneScreenRemaining) as an
// approach; the extension itself is not pulled in for a single formula.
//
// The function takes the numbers and not the node: the caller measures, this decides. No delay or
// throttling belongs around it either -- a repeated request is turned away by the store.
//
// Content no taller than the area makes the answer true at a zero scroll. The measurement the list
// makes after an answer rests on that: a column that does not overflow raises no scroll event, and
// the page left in the journal would be asked for by nobody.
export function isNextPageThresholdReached(scrollTop: number, scrollHeight: number, clientHeight: number): boolean
{
	const bottomOfVisibleContent = scrollTop + clientHeight;
	const oneScreenBeforeTheEnd = scrollHeight - clientHeight;

	return bottomOfVisibleContent >= oneScreenBeforeTheEnd;
}

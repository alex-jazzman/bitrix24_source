/**
 * The box that actually clips the list, and the lookahead measured against it.
 *
 * A margin on an observer widens the rectangle of its root and nothing else: the boxes of the
 * scroll containers in between are left as they are. So an observer left on the window gets no
 * lookahead at all whenever the list lives in a scrolling panel - the target is reported the
 * moment it physically enters the panel, however large the margin. Naming the panel as the root
 * is what makes a margin mean anything.
 */
export function findScrollRoot(element: ?HTMLElement): ?HTMLElement
{
	let node = element?.parentElement ?? null;
	while (node && node !== document.body && node !== document.documentElement)
	{
		const overflowY = getComputedStyle(node).overflowY;
		if (overflowY === 'auto' || overflowY === 'scroll')
		{
			return node;
		}

		node = node.parentElement;
	}

	// Nothing scrolls in between - the window clips the list itself, and a margin on it works.
	return null;
}

// One screen ahead of what the reader sees, and no more. Content has to be in place by the time
// its place arrives, so the lead has to cover the round-trip of one request at the pace a wheel
// moves the list; a screen covers it several times over at an ordinary pace and still asks for
// nothing beyond the next screenful. Vertical only: the list does not scroll sideways.
export const ONE_SCREEN_AHEAD = '100% 0px';

// What a reader hears after moving an article from the keyboard: the move itself, or the edge where there is
// nowhere further to go. One wording for a row of the tree and a nested row of the favorites block.
export function documentMoveAnnouncement(result: Object | null, doc: Object, messages: Object): string
{
	if (result === null)
	{
		return messages.keyboardMoveEdge;
	}

	const phrase = {
		up: messages.keyboardMovedUp,
		down: messages.keyboardMovedDown,
		in: messages.keyboardMovedIn,
		out: messages.keyboardMovedOut,
	}[result.direction] ?? '';

	return String(phrase)
		.replace('#TITLE#', String(doc.title ?? ''))
		.replace('#TARGET#', String(result.targetTitle ?? ''))
	;
}

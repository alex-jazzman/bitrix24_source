// The row of the article's header that a phone page draws itself when no native header of the shell takes
// its place (note.app's ShellHeaderRow). It stands fixed at the top of what is seen, where the page header
// would be, so whatever is laid out under the top bar is laid out under it too. Zero when it is not drawn.
export function resolveShellRowBottom(): number
{
	const row = document.querySelector('.note-shell-header-row');
	if (!(row instanceof HTMLElement))
	{
		return 0;
	}

	const rect = row.getBoundingClientRect();

	return rect.height > 0 && rect.bottom > 0 ? rect.bottom : 0;
}

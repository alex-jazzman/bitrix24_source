/**
 * The focus a pointer leaves behind: `Space` in the call window is push-to-talk, and a button still
 * focused after a click takes that key for its own activation instead. A press of a pointer asks for
 * one switch, not for the key of the window, so the button hands the focus back.
 */
export function releasePointerFocus(event, button)
{
	// `Enter` and `Space` synthesise a click with detail 0: that focus came by the keyboard route of
	// the user and is not ours to drop
	if (event.detail === 0)
	{
		return;
	}

	button.blur();
}

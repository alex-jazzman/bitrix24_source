import { Type } from 'main.core';

/**
 * A row opened from the search results takes the keyboard focus with it: the chat behind the row mounts
 * its own message input, and that input autofocuses. The loss of the focus that follows is the doing of
 * the opening and not a move of the user's, so the walk it interrupts is resumed instead of started over
 * -- the cursor keeps the row it stood on, and a user coming back to the field carries on from there.
 *
 * Held per search area: several searches are mounted at once (the left column and the collab drawer over
 * it), and each answers for the field of its own area alone.
 *
 * Kept outside the components on purpose: the block that opens the row and the one that answers for the
 * lost focus are the same component only outside the composite results. There the rows of the chats are
 * opened by the chat search while the blur is answered by the layer above it, so the fact has to outlive
 * either of them.
 */
const areasHoldingCursor: Set<string> = new Set();

/** Called by the block that opened the row, and only while the search stays open behind it. */
export function armCursorHoldOnOpen(searchAreaId: ?string): void
{
	// Fail closed on an unaddressed area, the way the channels of the search do: a hold with no area of its
	// own would answer for every field on the screen.
	if (!Type.isStringFilled(searchAreaId))
	{
		return;
	}

	areasHoldingCursor.add(searchAreaId);
}

/**
 * Whether a row opened by the results themselves is what is taking the focus away.
 *
 * Spends the hold, and every reader spends it: the loss of the focus it was made for, or a keystroke
 * arriving from the field -- one such keystroke is proof that the field still holds the focus, so no
 * opening of ours is waiting to take it away. That is what keeps a row whose chat was already on the
 * screen, and which therefore stole no focus at all, from swallowing the reset of an ordinary blur later.
 */
export function consumeCursorHoldOnOpen(searchAreaId: ?string): boolean
{
	return Type.isStringFilled(searchAreaId) && areasHoldingCursor.delete(searchAreaId);
}

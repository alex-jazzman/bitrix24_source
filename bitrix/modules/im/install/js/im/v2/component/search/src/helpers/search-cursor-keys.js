import { Utils } from 'im.v2.lib.utils';

import { type SearchNavigationController } from '../classes/search-navigation';

export type CursorMove = (cursor: SearchNavigationController) => void;

// Key code -> cursor intent: the controller knows nothing about keys, and this is the whole mapping.
// Split by what the move is counted from: a relative one steps away from the item the cursor stands on,
// an absolute one lands on the same item wherever it stood. Only the first kind needs the user to have
// been shown that item -- see isCursorShownByKey.
const RelativeCursorMoveByKey: { [string]: CursorMove } = Object.freeze({
	ArrowDown: (cursor: SearchNavigationController) => cursor.moveDown(),
	ArrowUp: (cursor: SearchNavigationController) => cursor.moveUp(),
});

const AbsoluteCursorMoveByKey: { [string]: CursorMove } = Object.freeze({
	Home: (cursor: SearchNavigationController) => cursor.moveToStart(),
	End: (cursor: SearchNavigationController) => cursor.moveToEnd(),
});

const CursorMoveByKey: { [string]: CursorMove } = Object.freeze({
	...RelativeCursorMoveByKey,
	...AbsoluteCursorMoveByKey,
});

// Horizontal moves belong to the carousel row alone: in the lists the arrows keep moving the caret
// through the query text. Relative as well: the step is counted from the tile the cursor stands on.
const CarouselCursorMoveByKey: { [string]: CursorMove } = Object.freeze({
	ArrowLeft: (cursor: SearchNavigationController) => cursor.moveLeft(),
	ArrowRight: (cursor: SearchNavigationController) => cursor.moveRight(),
});

/**
 * What the key asks of the cursor, or null while the key belongs to the input.
 *
 * Shared by every list walked with one cursor - the search results of the chat search and the composite
 * results of the layer above it - so that a key means the same thing in all of them. The horizontal moves
 * are asked for by `withCarousel`: only a cursor standing on a tile may take them.
 */
export function findCursorMove(keyboardEvent: KeyboardEvent, withCarousel: boolean = false): ?CursorMove
{
	const availableMoves = withCarousel
		? { ...CursorMoveByKey, ...CarouselCursorMoveByKey }
		: CursorMoveByKey;

	// Only the pure form of a key navigates: Shift+Arrow selects text and Ctrl/Cmd+Home jumps
	// through the document, so combinations with modifiers must reach the input untouched.
	const keyCode = Object.keys(availableMoves).find((code: string) => {
		return Utils.key.isExactCombination(keyboardEvent, code);
	});

	return keyCode === undefined ? null : availableMoves[keyCode];
}

/**
 * Whether this is the key a hidden mark is shown by instead of walked with.
 *
 * A relative move steps away from the item the cursor stands on, and while the mark is hidden the user has
 * never been shown that item: counted from it right away, the first arrow of a search entered with the
 * mouse lit the mark on the item next to the one it was pressed for. So that key shows the mark where the
 * cursor already stands, and the walk starts with the next one. The absolute jumps land on the same item
 * wherever the cursor stood, so they are walked with at once; the arrows the caret keeps are no move here
 * either.
 */
export function isCursorShownByKey(
	keyboardEvent: KeyboardEvent,
	isCursorVisible: boolean,
	withCarousel: boolean = false,
): boolean
{
	if (isCursorVisible || !findCursorMove(keyboardEvent, withCarousel))
	{
		return false;
	}

	return !Object.keys(AbsoluteCursorMoveByKey).some((code: string) => {
		return Utils.key.isExactCombination(keyboardEvent, code);
	});
}

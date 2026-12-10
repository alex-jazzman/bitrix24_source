import { Type } from 'main.core';

const WORD_CHAR = /[\p{L}\p{N}]/u;
// A hyphen or an apostrophe between two word characters is part of the word the browser's
// dictionary checks, so a click on one is a click on the word.
const WORD_JOINER = /['\u02BC\u2011\u2019-]/;

function caretFromPoint(posX, posY)
{
	try
	{
		if (Type.isFunction(document.caretPositionFromPoint))
		{
			const position = document.caretPositionFromPoint(posX, posY);
			if (position?.offsetNode)
			{
				return { node: position.offsetNode, offset: position.offset };
			}
		}

		if (Type.isFunction(document.caretRangeFromPoint))
		{
			const range = document.caretRangeFromPoint(posX, posY);
			if (range?.startContainer)
			{
				return { node: range.startContainer, offset: range.startOffset };
			}
		}
	}
	catch
	{
		// Firefox throws here in circumstances it does not document
	}

	return null;
}

export function isWordCharAt(text, index)
{
	const char = text[index];
	if (Type.isUndefined(char))
	{
		return false;
	}

	if (WORD_CHAR.test(char))
	{
		return true;
	}

	return WORD_JOINER.test(char)
		&& WORD_CHAR.test(text[index - 1] ?? '')
		&& WORD_CHAR.test(text[index + 1] ?? '');
}

function charBoxContains(node, index, posX, posY)
{
	const range = document.createRange();
	range.setStart(node, index);
	range.setEnd(node, index + 1);

	return [...range.getClientRects()].some(
		(box) => box.width > 0
			&& box.height > 0
			&& posX >= box.left && posX <= box.right
			&& posY >= box.top && posY <= box.bottom,
	);
}

/**
 * Whether the point sits on a word. The character box is measured rather than inferred: the caret
 * APIs snap to the nearest text position, so a click on the blank part of a cell reports an offset
 * right after the last letter.
 */
export function isPointOnWord(posX, posY, container)
{
	const caret = caretFromPoint(posX, posY);
	// Nothing to measure: answer "on a word", so the event goes to the browser together with the
	// dictionary suggestions this whole rule exists to protect. Nothing is lost by giving the event
	// up, because the menu has a way in of its own: Mod+Alt+T (see the hotkey descriptor).
	if (!caret)
	{
		return true;
	}

	if (caret.node.nodeType !== Node.TEXT_NODE || !container.contains(caret.node))
	{
		return false;
	}

	const text = caret.node.textContent ?? '';
	const offset = Math.min(caret.offset, text.length);

	return [offset, offset - 1].some(
		(index) => index >= 0
			&& index < text.length
			&& isWordCharAt(text, index)
			&& charBoxContains(caret.node, index, posX, posY),
	);
}

// The keyboard invocation has no point to measure, so adjacency is all there is.
export function isCaretInsideWord(text, offset)
{
	return isWordCharAt(text, offset) || isWordCharAt(text, offset - 1);
}

import { $isTextNode, type LexicalNode, type TextNode } from 'ui.lexical.core';
import { $isAutoLinkNode, type AutoLinkNode } from 'ui.lexical.link';

import { type LinkMatch } from './link-match';
import { type TextReadings } from './link-parser-reading';

const SPACE = /\s/;

/**
 * Lexical keeps an auto-link while the text right next to it begins (or, before it, ends) with a separator, and the
 * separator is wide enough to hold `?`, `:`, `_` and `~`. Typed one character at a time, https://example.com?q=1 or
 * http://localhost:8080 would then stay linked up to the separator: the link is made before the rest is typed and
 * nothing reads the address again. So when plain text is next to an auto-link, with no space between them, the word is
 * read again: the link with the text on either side of it up to a space. A separator counts too: the parser takes a
 * closing bracket into www.example.com/(callto:x) and leaves it out of (https://example.com). Where the parser reads
 * another token in place of the link -- one that begins or ends elsewhere or leads elsewhere -- the link is taken off
 * and lexical links the text anew. Punctuation the parser leaves out of the address (`?`, `!`, `»`, `.`) keeps it.
 */
export function $reconcileLinkWithWord(textNode: TextNode, readings: TextReadings): void
{
	if (!textNode.isSimpleText() || $isAutoLinkNode(textNode.getParent()))
	{
		return;
	}

	const text = textNode.getTextContent();

	const previous = textNode.getPreviousSibling();
	if (isLiveAutoLink(previous) && text.split(SPACE, 1)[0] !== '')
	{
		$reconcile(previous, readings);
	}

	const next = textNode.getNextSibling();
	if (isLiveAutoLink(next) && lastSpaceEnd(text) < text.length)
	{
		$reconcile(next, readings);
	}
}

function isLiveAutoLink(node: LexicalNode | null): node is AutoLinkNode
{
	return $isAutoLinkNode(node) && !node.getIsUnlinked();
}

function lastSpaceEnd(text: string): number
{
	for (let index = text.length - 1; index >= 0; index--)
	{
		if (SPACE.test(text[index]))
		{
			return index + 1;
		}
	}

	return 0;
}

function $reconcile(link: AutoLinkNode, readings: TextReadings): void
{
	const linkText = link.getTextContent();
	const before = wordBefore(link);
	const word = before + linkText + wordAfter(link);

	const start = before.length;
	const end = start + linkText.length;
	// any address of the parser counts here, a refused one too: the link goes, and the run is linked anew, where the
	// address is refused again
	const token = readings.tokens(word).find((match: NonNullable<LinkMatch>): boolean => {
		return match.index < end && match.index + match.length > start;
	});

	// no address of the word over it: the reading of the run the link was made of stands
	if (token === undefined)
	{
		return;
	}

	if (token.index !== start || token.length !== linkText.length || token.url !== link.getURL())
	{
		for (const child of link.getChildren().reverse())
		{
			link.insertAfter(child);
		}

		link.remove();
	}
}

/**
 * The plain text right before the link back to its last space, of the text the link would be read anew with. Taken
 * off, the link joins the text before it of the same format only, and lexical matches the run from there on: an
 * address the word gives with a text of another format before it would not be linked, and the link would be made
 * again of the same run over and over.
 */
function wordBefore(link: AutoLinkNode): string
{
	const first = link.getFirstChild();
	if (!$isTextNode(first))
	{
		return '';
	}

	let word = '';
	let sibling = link.getPreviousSibling();
	while (
		$isTextNode(sibling)
		&& sibling.isSimpleText()
		&& sibling.getFormat() === first.getFormat()
		&& sibling.getStyle() === first.getStyle()
	)
	{
		const text = sibling.getTextContent();
		const start = lastSpaceEnd(text);
		word = text.slice(start) + word;
		if (start > 0)
		{
			break;
		}

		sibling = sibling.getPreviousSibling();
	}

	return word;
}

/** The plain text right after the node up to its first space. */
function wordAfter(node: LexicalNode): string
{
	let word = '';
	let sibling = node.getNextSibling();
	while ($isTextNode(sibling) && sibling.isSimpleText())
	{
		const text = sibling.getTextContent();
		const fragment = text.split(SPACE, 1)[0];
		word += fragment;
		if (fragment.length < text.length)
		{
			break;
		}

		sibling = sibling.getNextSibling();
	}

	return word;
}

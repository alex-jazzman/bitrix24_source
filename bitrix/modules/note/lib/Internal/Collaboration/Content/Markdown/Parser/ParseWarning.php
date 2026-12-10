<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

/**
 * Codes of the warnings of the parser besides the codes of {@see \Bitrix\Note\Internal\Collaboration\Content\Violation}
 * (a place where a block did not fit the schema). They are the `code` of a `Violation` in
 * {@see ParseResult::$warnings}.
 */
final class ParseWarning
{
	/** The text is not valid UTF-8, the broken bytes are replaced. */
	public const INVALID_UTF8 = 'invalid_utf8';
	/** A part of the text is too long or too tangled to be read as markdown and stays a text. */
	public const PARTIALLY_PARSED = 'partially_parsed';
	/** A block does not fit the schema and has no text to keep, it is left out. */
	public const BLOCK_DROPPED = 'block_dropped';
	/** A link to an address that is not allowed lost the link, its text stays. */
	public const LINK_DROPPED = 'link_dropped';
	/** A block refers to a file the user may not put in the document, it is replaced with its text. */
	public const FILE_NOT_ACCESSIBLE = 'file_not_accessible';
	/**
	 * An attachment written with its attributes names no kind of attachment: a line of its own is a paragraph of its
	 * markdown, a line a paragraph takes lazily is left out, as in the editor.
	 */
	public const ASSET_WITHOUT_KIND = 'asset_without_kind';
}

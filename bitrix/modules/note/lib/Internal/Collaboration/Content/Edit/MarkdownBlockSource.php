<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\DocumentGuard;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\MarkdownTooComplexException;

/**
 * Turns the markdown of an edit into the blocks that go into the document, tells what it did not take as it was
 * written and keeps files the user may not use out of the document.
 */
interface MarkdownBlockSource
{
	/**
	 * @param \Closure|null $refuseFiles gets the ids of the files the text refers to by their kind and returns those
	 *        that may not be put in the document ({@see DocumentGuard::__construct()}): a block with such a file is
	 *        replaced with its text
	 * @throws MarkdownTooComplexException
	 */
	public function parse(string $markdown, ?\Closure $refuseFiles = null): ParsedBlocks;
}

<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Writer;

use Bitrix\Note\Internal\Collaboration\Content\Markdown\RenderTooLargeException;

/**
 * The finished texts a render holds at once: the top-level blocks written so far, the children a container has
 * written and not joined yet, the cells of a table and the pieces of a cell. Every one of them goes into the markdown
 * at least once, so what is held at all the levels of nesting together and the text being built are measured against
 * the limit of the markdown, and the memory of a render stays within a few times that limit however deep the nesting.
 *
 * A text may come out shorter than it went in in two places: a cell collapses the whitespace of what it holds, and
 * a quote writes a line of whitespace only as a bare `>`. A render with that much held there is refused all the same,
 * by the memory it takes.
 */
final class RenderBudget
{
	private int $held = 0;

	public function __construct(public readonly int $maxBytes)
	{
	}

	/**
	 * @throws RenderTooLargeException
	 */
	public function hold(int $bytes): void
	{
		$this->held += $bytes;
		RenderTooLargeException::check($this->held, $this->maxBytes);
	}

	/**
	 * @param list<string> $texts texts held with {@see hold()} that are being joined into one
	 */
	public function release(array $texts): void
	{
		foreach ($texts as $text)
		{
			$this->held -= strlen($text);
		}
	}

	/**
	 * @param int $bytes the length of the text being built from released texts
	 * @throws RenderTooLargeException
	 */
	public function check(int $bytes): void
	{
		RenderTooLargeException::check($this->held + $bytes, $this->maxBytes);
	}
}

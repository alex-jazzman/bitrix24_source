<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown;

/**
 * The markdown of a document would be longer than a render may write ({@see Renderer::MAX_BYTES}), or its nesting
 * would make the render copy too much of it. The render stops as soon as it goes over a limit: nested quotes and
 * lists repeat their prefix on every line and a table pads every row to its widest cell, so a small document can
 * stand for a very long text.
 */
final class RenderTooLargeException extends \RuntimeException
{
	public function __construct(private readonly int $limit)
	{
		parent::__construct('The markdown of the document is too large to render (' . $limit . ' bytes)');
	}

	public static function check(int $bytes, int $limit): void
	{
		if ($bytes > $limit)
		{
			throw new self($limit);
		}
	}

	public function getLimit(): int
	{
		return $this->limit;
	}
}

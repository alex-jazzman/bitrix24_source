<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

/**
 * One edit of a request: the text to look for and what to put in its place, line endings unified.
 */
final class TextEdit
{
	public function __construct(
		public readonly string $old,
		public readonly string $new,
		public readonly bool $replaceAll = false,
	)
	{
	}
}

<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Dto\ContentEdit;

/**
 * What an edit did to its markdown to make it a document: the result is not exactly what was written, but the
 * edit is applied.
 */
final class ContentEditWarning
{
	/**
	 * @param int|null $editIndex the edit of the request the warning belongs to, null for a replacement of the whole
	 *        text
	 */
	public function __construct(
		public readonly ?int $editIndex,
		public readonly string $code,
		public readonly ?string $message = null,
	)
	{
	}
}

<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document;

use Bitrix\Note\Internal\Collaboration\Content\Edit\EditWarning;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\RenderResult;

/**
 * The document after an edit by content, before anything is written.
 */
final class ContentEditOutcome
{
	public readonly string $markdown;

	/**
	 * @param string|null $patchBase64 the update of the transaction of the edit, null when the edits gave the same
	 *        document
	 * @param RenderResult $render the markdown of the document after the edit and the final verdict about every
	 *        block of it
	 * @param list<EditWarning> $warnings what was done to the markdown of the edits, in the order of the edits
	 * @param list<array{index: int, count: int, removed: int}> $changedBlocks the top-level blocks the edit put in,
	 *        in the order of the document: the index of the first of them in the document after the edit, how many
	 *        went in and how many old blocks they took the place of
	 */
	public function __construct(
		public readonly ?string $patchBase64,
		public readonly RenderResult $render,
		public readonly array $warnings = [],
		public readonly array $changedBlocks = [],
	)
	{
		$this->markdown = $render->markdown;
	}

	public function isChanged(): bool
	{
		return $this->patchBase64 !== null;
	}
}

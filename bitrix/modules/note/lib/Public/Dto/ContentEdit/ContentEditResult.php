<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Dto\ContentEdit;

use Bitrix\Note\Public\Provider\Dto\OpaqueBlockExcerpt;

/**
 * The document after an edit by content.
 */
final class ContentEditResult
{
	/**
	 * @param bool $changed false when the edits gave the same document and nothing was written
	 * @param string $markdown the text of the document after the edit, the rows of the co-authors written meanwhile
	 *        included
	 * @param list<OpaqueBlockExcerpt> $opaqueBlocks
	 * @param list<ContentEditWarning> $warnings in the order of the edits
	 */
	public function __construct(
		public readonly int $documentId,
		public readonly bool $changed,
		public readonly string $markdown,
		public readonly bool $lossless,
		public readonly array $opaqueBlocks,
		public readonly array $warnings,
	)
	{
	}
}

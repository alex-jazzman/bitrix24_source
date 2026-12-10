<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Provider\Dto;

/**
 * The content of a document as the server renders it from the current state.
 */
final class DocumentContent
{
	/**
	 * @param list<OpaqueBlockExcerpt> $opaqueBlocks
	 */
	public function __construct(
		public readonly int $documentId,
		public readonly string $markdown,
		public readonly bool $lossless,
		public readonly array $opaqueBlocks,
	)
	{
	}
}

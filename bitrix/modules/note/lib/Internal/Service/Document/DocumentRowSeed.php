<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document;

/**
 * Everything a new document row is born with, for {@see DocumentService::insertRow()}.
 */
final class DocumentRowSeed
{
	public function __construct(
		public readonly int $collectionId,
		public readonly ?int $parentId,
		public readonly string $title,
		public readonly string $markdown,
		public readonly string $contentFormat,
		public readonly int $position,
		public readonly bool $derivedStale,
		public readonly int $userId,
		public readonly ?string $emoji = null,
		public readonly bool $titleDefault = false,
	) {
	}
}

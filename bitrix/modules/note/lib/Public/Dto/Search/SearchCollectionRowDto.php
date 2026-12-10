<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Dto\Search;

/**
 * A row of a knowledge base in the search window: a base whose name holds every word of the query.
 */
final class SearchCollectionRowDto implements \JsonSerializable
{
	public function __construct(
		public readonly int $collectionId,
		public readonly string $title,
		public readonly string $titleHtml,
		public readonly string $emoji,
	) {}

	public function jsonSerialize(): array
	{
		return [
			'type' => 'collection',
			'collectionId' => $this->collectionId,
			'title' => $this->title,
			'titleHtml' => $this->titleHtml,
			'emoji' => $this->emoji,
		];
	}
}

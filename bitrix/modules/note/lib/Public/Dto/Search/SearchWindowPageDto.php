<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Dto\Search;

/**
 * A page of the search window: the rows of documents, the matching bases above them and the cursor of the next page.
 */
final class SearchWindowPageDto implements \JsonSerializable
{
	/**
	 * @param list<SearchDocumentRowDto> $items
	 * @param list<SearchCollectionRowDto> $collections
	 * @param array|null $nextCursor null on the last page
	 */
	public function __construct(
		public readonly array $items = [],
		public readonly array $collections = [],
		public readonly ?array $nextCursor = null,
	) {}

	public function jsonSerialize(): array
	{
		return [
			'items' => array_map(static fn(SearchDocumentRowDto $row): array => $row->jsonSerialize(), $this->items),
			'collections' => array_map(
				static fn(SearchCollectionRowDto $row): array => $row->jsonSerialize(),
				$this->collections,
			),
			'nextCursor' => $this->nextCursor,
		];
	}
}

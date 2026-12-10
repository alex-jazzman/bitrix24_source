<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Dto\Search;

use Bitrix\Note\Public\Dto\ContentList\PathSegmentDto;

/**
 * A row of a document in the search window: what the window shows next to it - the path, the authors and the dates.
 */
final class SearchDocumentRowDto implements \JsonSerializable
{
	/**
	 * @param int $collectionId 0 when the user sees the document only by a personal grant
	 * @param PathSegmentDto[] $path
	 * @param string $createdAt ISO 8601, '' without the date
	 * @param string $updatedAt ISO 8601, '' without the date
	 * @param array{authors: list<array>, time: string}|null $lastChange
	 * @param list<array> $fragments
	 * @param array<int, string> $imageUrls file id => the address of its small copy
	 * @param string|null $viewedAt ISO 8601, when the user opened the document; only the recently opened tell it
	 */
	public function __construct(
		public readonly int $documentId,
		public readonly string $title,
		public readonly string $titleHtml,
		public readonly string $emoji,
		public readonly int $collectionId,
		public readonly array $path,
		public readonly string $createdAt,
		public readonly string $updatedAt,
		public readonly ?array $lastChange,
		public readonly array $fragments,
		public readonly string $excerpt,
		public readonly array $imageUrls,
		public readonly ?string $viewedAt = null,
	) {}

	public function jsonSerialize(): array
	{
		$data = [
			'type' => 'document',
			'documentId' => $this->documentId,
			'title' => $this->title,
			'titleHtml' => $this->titleHtml,
			'emoji' => $this->emoji,
			'collectionId' => $this->collectionId,
			'path' => array_map(static fn(PathSegmentDto $segment): array => $segment->jsonSerialize(), $this->path),
			'createdAt' => $this->createdAt,
			'updatedAt' => $this->updatedAt,
			'lastChange' => $this->lastChange,
			'fragments' => $this->fragments,
			'excerpt' => $this->excerpt,
			'imageUrls' => $this->imageUrls,
		];
		if ($this->viewedAt !== null)
		{
			$data['viewedAt'] = $this->viewedAt;
		}

		return $data;
	}
}

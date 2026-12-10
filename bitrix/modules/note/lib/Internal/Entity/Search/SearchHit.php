<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Entity\Search;

use Bitrix\Main\Entity\EntityInterface;

final class SearchHit implements EntityInterface
{
	public function __construct(
		private readonly int $documentId,
		private readonly int $collectionId,
		private readonly string $title,
		private readonly float $score,
		private readonly bool $sharedAccess,
		private readonly bool $titleMatch = false,
	) {}

	public function getId(): int
	{
		return $this->documentId;
	}

	public function getDocumentId(): int
	{
		return $this->documentId;
	}

	public function getCollectionId(): int
	{
		return $this->collectionId;
	}

	public function getTitle(): string
	{
		return $this->title;
	}

	public function getScore(): float
	{
		return $this->score;
	}

	public function isTitleMatch(): bool
	{
		return $this->titleMatch;
	}

	public function isSharedAccess(): bool
	{
		return $this->sharedAccess;
	}
}

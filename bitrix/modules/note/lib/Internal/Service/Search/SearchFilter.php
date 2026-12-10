<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

use Bitrix\Main\Type\DateTime;

final class SearchFilter
{
	public function __construct(
		public readonly bool $titleOnly = false,
		public readonly ?int $createdBy = null,
		public readonly ?int $updatedBy = null,
		public readonly ?DateTime $createdFrom = null,
		public readonly ?DateTime $updatedFrom = null,
	) {}

	public static function none(): self
	{
		return new self();
	}

	public function isEmpty(): bool
	{
		return !$this->titleOnly && $this->createdBy === null && $this->updatedBy === null
			&& $this->createdFrom === null && $this->updatedFrom === null;
	}

	public function fingerprint(): string
	{
		return serialize([
			$this->titleOnly,
			$this->createdBy,
			$this->updatedBy,
			$this->createdFrom?->getTimestamp(),
			$this->updatedFrom?->getTimestamp(),
		]);
	}

	public static function withinToFrom(?string $within): ?DateTime
	{
		$days = match ($within)
		{
			'week' => 7,
			'month' => 30,
			default => null,
		};

		if ($days === null)
		{
			return null;
		}

		// From the start of the hour: the threshold is a part of the key of the cached window, and one taken to
		// the second would make every next page of the same results a new search.
		return DateTime::createFromTimestamp(intdiv(time(), 3600) * 3600 - $days * 86400);
	}
}

<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Provider\Param\Search;

/**
 * Filters of the search window as the client sends them. Anything malformed is dropped rather than refused:
 * a filter the window cannot express is simply not applied.
 */
final class SearchWindowFilter
{
	private const WITHIN = ['week', 'month'];

	public function __construct(
		public readonly ?int $collectionId = null,
		public readonly bool $titleOnly = false,
		public readonly ?int $createdBy = null,
		public readonly ?int $updatedBy = null,
		public readonly ?string $createdWithin = null,
		public readonly ?string $updatedWithin = null,
	) {}

	public static function fromArray(array $raw): self
	{
		return new self(
			collectionId: self::positiveInt($raw['collectionId'] ?? null),
			titleOnly: self::flag($raw['titleOnly'] ?? false),
			createdBy: self::positiveInt($raw['createdBy'] ?? null),
			updatedBy: self::positiveInt($raw['updatedBy'] ?? null),
			createdWithin: self::within($raw['createdWithin'] ?? null),
			updatedWithin: self::within($raw['updatedWithin'] ?? null),
		);
	}

	/**
	 * Whether the people or the date filters narrow the answer; the base and the title-only mode do not count.
	 */
	public function hasPeopleOrDates(): bool
	{
		return $this->createdBy !== null
			|| $this->updatedBy !== null
			|| $this->createdWithin !== null
			|| $this->updatedWithin !== null
		;
	}

	private static function positiveInt(mixed $value): ?int
	{
		if (is_int($value))
		{
			return $value > 0 ? $value : null;
		}

		if (is_string($value) && preg_match('/^\d+$/', $value) === 1)
		{
			$value = (int)$value;

			return $value > 0 ? $value : null;
		}

		return null;
	}

	private static function flag(mixed $value): bool
	{
		return $value === true || $value === 1 || in_array($value, ['1', 'true', 'Y', 'y'], true);
	}

	private static function within(mixed $value): ?string
	{
		return is_string($value) && in_array($value, self::WITHIN, true) ? $value : null;
	}
}

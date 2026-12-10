<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

/**
 * An order of the search results by a date: of the creation or of the last change, newest or oldest first.
 */
enum SearchDateOrder: string
{
	case UpdatedDesc = 'updated_desc';
	case UpdatedAsc = 'updated_asc';
	case CreatedDesc = 'created_desc';
	case CreatedAsc = 'created_asc';

	public function byCreation(): bool
	{
		return $this === self::CreatedAsc || $this === self::CreatedDesc;
	}

	/** @return int SORT_DESC or SORT_ASC */
	public function direction(): int
	{
		return $this === self::UpdatedDesc || $this === self::CreatedDesc ? SORT_DESC : SORT_ASC;
	}
}

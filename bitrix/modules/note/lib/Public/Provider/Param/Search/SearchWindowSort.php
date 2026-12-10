<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Provider\Param\Search;

enum SearchWindowSort: string
{
	case Best = 'best';
	case UpdatedDesc = 'updated_desc';
	case UpdatedAsc = 'updated_asc';
	case CreatedDesc = 'created_desc';
	case CreatedAsc = 'created_asc';

	public static function fromRaw(mixed $raw): self
	{
		return is_string($raw) ? (self::tryFrom($raw) ?? self::Best) : self::Best;
	}
}

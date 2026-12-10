<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit\Exception;

use Bitrix\Note\Internal\Collaboration\Content\Edit\EditErrorCode;

final class MatchNotFoundException extends EditException
{
	public static function create(): self
	{
		return new self(EditErrorCode::MATCH_NOT_FOUND, 'The "old" text was not found in the document.');
	}
}

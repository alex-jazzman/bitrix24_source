<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit\Exception;

use Bitrix\Note\Internal\Collaboration\Content\Edit\EditErrorCode;

final class AmbiguousMatchException extends EditException
{
	public static function create(int $matches): self
	{
		return new self(
			EditErrorCode::MATCH_AMBIGUOUS,
			"The \"old\" text has {$matches} matches, make it longer or set \"replaceAll\".",
			['matches' => $matches],
		);
	}

	public function getMatches(): int
	{
		return (int)($this->getContext()['matches'] ?? 0);
	}
}

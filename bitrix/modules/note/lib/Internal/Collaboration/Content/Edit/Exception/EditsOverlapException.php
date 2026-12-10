<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit\Exception;

use Bitrix\Note\Internal\Collaboration\Content\Edit\EditErrorCode;

final class EditsOverlapException extends EditException
{
	public static function create(int $firstEdit, int $secondEdit): self
	{
		$editIndexes = [min($firstEdit, $secondEdit), max($firstEdit, $secondEdit)];

		return new self(
			EditErrorCode::EDITS_OVERLAP,
			"The matches of edits {$editIndexes[0]} and {$editIndexes[1]} overlap.",
			['editIndexes' => $editIndexes],
		);
	}
}

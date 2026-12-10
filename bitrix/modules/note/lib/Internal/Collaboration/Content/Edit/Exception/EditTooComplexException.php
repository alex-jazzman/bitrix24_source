<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit\Exception;

use Bitrix\Note\Internal\Collaboration\Content\Edit\EditErrorCode;

/**
 * The edits find more places to change than one request may change.
 */
final class EditTooComplexException extends EditException
{
	public const REASON_MATCH_LIMIT = 'MATCH_LIMIT';

	public static function matchLimit(int $limit): self
	{
		return new self(
			EditErrorCode::MARKDOWN_TOO_COMPLEX,
			"The edits match more than {$limit} places of the document.",
			['reason' => self::REASON_MATCH_LIMIT, 'limit' => $limit],
		);
	}
}

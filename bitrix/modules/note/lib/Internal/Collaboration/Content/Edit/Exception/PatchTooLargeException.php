<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit\Exception;

use Bitrix\Note\Internal\Collaboration\Content\Edit\EditErrorCode;

final class PatchTooLargeException extends EditException
{
	public static function create(int $size, int $limit): self
	{
		return new self(
			EditErrorCode::PATCH_TOO_LARGE,
			'The update the edit produces is too large to be delivered to the open editors.',
			['size' => $size, 'limit' => $limit],
		);
	}
}

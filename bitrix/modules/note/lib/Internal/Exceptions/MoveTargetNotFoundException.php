<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Exceptions;

use Bitrix\Main\SystemException;

/**
 * The new parent of a move has no row anymore or lives in another knowledge base. A system exception
 * with the same text as before, so callers that only know the generic move failure keep seeing it.
 */
final class MoveTargetNotFoundException extends SystemException
{
	public function __construct()
	{
		parent::__construct('Parent document does not belong to the target collection.');
	}
}

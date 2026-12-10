<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Exceptions;

/**
 * The new parent of a move is archived, as opposed to the moved document itself. It stays an archived
 * refusal for the callers that only know that one, while the move dialog can tell that the target is gone.
 */
final class MoveTargetArchivedException extends DocumentArchivedException
{
}

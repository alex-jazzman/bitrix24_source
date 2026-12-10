<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt;

/**
 * The bytes are not a valid update (truncated, out of range, an unknown tag, a broken reference).
 */
final class MalformedUpdateException extends CrdtException
{
}

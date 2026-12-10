<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt;

/**
 * Ordering the concurrent insertions of the updates takes more work than any honest document needs.
 */
final class ExcessiveConflictException extends CrdtException
{
}

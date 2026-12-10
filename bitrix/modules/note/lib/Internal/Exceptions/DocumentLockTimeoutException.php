<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Exceptions;

/**
 * The compaction lock of the document did not come free in time: somebody is writing it right now.
 */
final class DocumentLockTimeoutException extends \RuntimeException
{
}

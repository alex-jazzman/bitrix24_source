<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Exceptions;

/**
 * The stored snapshot or a journal row is not a valid Yjs update. A damaged document is a server
 * fault, not a refusal the caller can act on.
 */
final class DocumentContentUnreadableException extends \RuntimeException
{
}

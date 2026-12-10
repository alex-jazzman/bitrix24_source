<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt;

/**
 * Base class of every failure of the CRDT engine. After any exception a document must be thrown away.
 */
class CrdtException extends \RuntimeException
{
}

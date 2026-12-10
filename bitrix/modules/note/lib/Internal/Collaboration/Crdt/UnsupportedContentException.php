<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt;

/**
 * A well-formed update that carries something the engine does not support (a subdocument).
 */
final class UnsupportedContentException extends CrdtException
{
}
